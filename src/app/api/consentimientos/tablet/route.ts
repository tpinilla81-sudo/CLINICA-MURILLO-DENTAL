import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  DefinicionCampo,
  HuecoMapeo,
  MAX_FIRMA_PNG_BYTES,
  PatientSnapshot,
  comoJson,
  formatoFechaHoraEs,
  nombreArchivoConsentimiento,
  normalizarDefinicionCampos,
  recortar,
  sesionViva,
} from '@/lib/consentimientos';
import {
  calcularHashSha256,
  generarPdfConsolidado,
} from '@/lib/consentimientosPdf';

/**
 * API DE LA TABLET DE FIRMA (pública: se autentica por el token/código
 * aleatorio de la sesión, que caduca a las 24 h — el middleware la deja
 * pasar y AQUÍ se valida el token de verdad contra la base de datos).
 *
 * - GET ?token=XXXX | ?codigo=XXXX-XXXX → estado de la sesión para el kiosco:
 *        paciente (datos ya cargados desde la ficha, nadie teclea nada en la
 *        tablet), cola de documentos con su avance y el documento ACTUAL
 *        (pendiente) con sus páginas y campos clínicos ya rellenados.
 *        Las sesiones abiertas con más de 24 h se marcan EXPIRADA.
 *
 * - POST { token, itemId, firmaPngBase64 } → registra la firma manuscrita
 *        del documento actual: genera el PDF CONSOLIDADO final (plantilla +
 *        página de constancia con datos, campos clínicos, firma, fecha/hora
 *        y código de verificación), lo guarda en BYTEA con su SHA-256 y
 *        avanza la cola; al terminar todo, la sesión pasa a COMPLETADA.
 */

function normalizarCodigo(bruto: string): string {
  const limpio = bruto.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (limpio.length === 8 && !bruto.includes('-')) {
    return `${limpio.slice(0, 4)}-${limpio.slice(4)}`;
  }
  return bruto.trim().toUpperCase();
}

async function buscarSesion(token: string, codigo: string) {
  if (token) {
    return prisma.sesionConsentimiento.findUnique({ where: { token } });
  }
  if (codigo) {
    return prisma.sesionConsentimiento.findUnique({ where: { codigo } });
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const token = recortar(req.nextUrl.searchParams.get('token'), 64);
    const codigo = normalizarCodigo(recortar(req.nextUrl.searchParams.get('codigo'), 12));

    const sesion = await buscarSesion(token, codigo);
    if (!sesion) {
      return NextResponse.json(
        { ok: false, error: 'No hay ninguna sesión de firma con ese código.' },
        { status: 404 }
      );
    }

    // Caducidad perezosa a las 24 h.
    if (
      (sesion.estado === EstadoSesionConsentimiento.PENDIENTE ||
        sesion.estado === EstadoSesionConsentimiento.EN_CURSO) &&
      !sesionViva(sesion.estado, sesion.createdAt, new Date())
    ) {
      await prisma.sesionConsentimiento.update({
        where: { id: sesion.id },
        data: { estado: EstadoSesionConsentimiento.EXPIRADA },
      });
      sesion.estado = EstadoSesionConsentimiento.EXPIRADA;
    }

    const items = await prisma.sesionConsentimientoItem.findMany({
      where: { sesionId: sesion.id },
      orderBy: { orden: 'asc' },
      select: {
        id: true,
        orden: true,
        plantillaNombre: true,
        plantillaVersion: true,
        estado: true,
        firmadoAt: true,
        camposClinicos: true,
        plantilla: { select: { pdfPaginas: true, definicionCampos: true } },
      },
    });

    const actual = items.find((i) => i.estado === 'PENDIENTE') || null;
    let actualDetalle: {
      itemId: string;
      plantillaNombre: string;
      plantillaVersion: number;
      pdfPaginas: number;
      definicionCampos: DefinicionCampo[];
      camposClinicos: Record<string, string>;
    } | null = null;

    if (actual) {
      const def = normalizarDefinicionCampos(actual.plantilla.definicionCampos);
      actualDetalle = {
        itemId: actual.id,
        plantillaNombre: actual.plantillaNombre,
        plantillaVersion: actual.plantillaVersion,
        pdfPaginas: actual.plantilla.pdfPaginas || 1,
        definicionCampos: def.ok ? def.campos : [],
        camposClinicos: (actual.camposClinicos as Record<string, string>) || {},
      };
    }

    const pd = sesion.patientData as unknown as PatientSnapshot;

    return NextResponse.json({
      ok: true,
      sesion: {
        id: sesion.id,
        token: sesion.token,
        codigo: sesion.codigo,
        estado: sesion.estado,
        firmanteRol: pd?.firmanteRol || 'PACIENTE',
        firmanteNombre: pd?.firmanteNombre || '',
        paciente: {
          nombre: pd?.nombre || '',
          apellidos: pd?.apellidos || '',
          dniNie: pd?.dniNie || '',
          fechaNacimiento: pd?.fechaNacimiento || '',
          edad: pd?.edad ?? null,
          direccion: pd?.direccion || '',
          poblacion: pd?.poblacion || '',
          tutorNombre: pd?.tutorNombre || '',
          tutorDni: pd?.tutorDni || '',
        },
        total: items.length,
        firmados: items.filter((i) => i.estado === 'FIRMADO').length,
        items: items.map((i) => ({
          id: i.id,
          orden: i.orden,
          plantillaNombre: i.plantillaNombre,
          estado: i.estado,
          firmadoAt: i.firmadoAt,
        })),
        actual: actualDetalle,
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/tablet error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo consultar la sesión de firma.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const token = recortar(body.token, 64);
    const itemId = recortar(body.itemId, 60);
    const firmaB64 = typeof body.firmaPngBase64 === 'string' ? body.firmaPngBase64 : '';

    if (!token || !itemId || !firmaB64) {
      return NextResponse.json(
        { ok: false, error: 'Faltan la sesión, el documento o la firma.' },
        { status: 400 }
      );
    }

    const firmaPng = new Uint8Array(Buffer.from(firmaB64, 'base64'));
    if (firmaPng.length < 200) {
      return NextResponse.json(
        { ok: false, error: 'La firma está vacía. Dibuja la firma y guarda de nuevo.' },
        { status: 400 }
      );
    }
    if (firmaPng.length > MAX_FIRMA_PNG_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'La imagen de la firma es demasiado grande.' },
        { status: 400 }
      );
    }

    const sesion = await prisma.sesionConsentimiento.findUnique({ where: { token } });
    if (!sesion) {
      return NextResponse.json(
        { ok: false, error: 'La sesión de firma ya no existe.' },
        { status: 404 }
      );
    }
    if (!sesionViva(sesion.estado, sesion.createdAt, new Date())) {
      if (
        sesion.estado === EstadoSesionConsentimiento.PENDIENTE ||
        sesion.estado === EstadoSesionConsentimiento.EN_CURSO
      ) {
        await prisma.sesionConsentimiento.update({
          where: { id: sesion.id },
          data: { estado: EstadoSesionConsentimiento.EXPIRADA },
        });
      }
      return NextResponse.json(
        { ok: false, error: 'La sesión de firma ha caducado (24 h). Pide a recepción que la envíe de nuevo.' },
        { status: 410 }
      );
    }

    const item = await prisma.sesionConsentimientoItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        sesionId: true,
        orden: true,
        plantillaNombre: true,
        plantillaVersion: true,
        estado: true,
        camposClinicos: true,
        plantilla: {
          select: { id: true, pdfData: true, definicionCampos: true, mapeoHuecos: true },
        },
      },
    });
    if (!item || item.sesionId !== sesion.id) {
      return NextResponse.json(
        { ok: false, error: 'Ese documento no pertenece a esta sesión.' },
        { status: 404 }
      );
    }
    if (item.estado !== 'PENDIENTE') {
      return NextResponse.json(
        { ok: false, error: 'Ese documento ya está firmado.' },
        { status: 409 }
      );
    }
    if (!item.plantilla.pdfData) {
      return NextResponse.json(
        { ok: false, error: 'El PDF base de esta plantilla no está disponible.' },
        { status: 409 }
      );
    }

    const pd = sesion.patientData as unknown as PatientSnapshot;
    const def = normalizarDefinicionCampos(item.plantilla.definicionCampos);
    const firmadoAt = new Date();

    // PDF consolidado: plantilla (con los HUECOS rellenos si están
    // marcados) + constancia con datos, campos y firma.
    const pdfBytes = await generarPdfConsolidado({
      plantillaPdf: new Uint8Array(item.plantilla.pdfData),
      plantillaNombre: item.plantillaNombre,
      plantillaVersion: item.plantillaVersion,
      patientData: pd,
      definicionCampos: def.ok ? def.campos : [],
      camposClinicos: (item.camposClinicos as Record<string, string>) || {},
      firmaPng,
      firmadoAt,
      codigoVerificacion: `${sesion.codigo}-${item.orden}`,
      mapeoHuecos: (item.plantilla.mapeoHuecos as unknown as HuecoMapeo[] | null) || undefined,
    });

    const pdfHash = calcularHashSha256(pdfBytes);
    const pdfNombre = nombreArchivoConsentimiento(
      item.plantillaNombre,
      { nombre: pd?.nombre || '', apellidos: pd?.apellidos || '' },
      firmadoAt
    );

    const { pendientes, sesionEstado } = await prisma.$transaction(async (tx) => {
      await tx.sesionConsentimientoItem.update({
        where: { id: item.id },
        data: {
          estado: 'FIRMADO',
          firmadoAt,
          firmanteRol: pd?.firmanteRol || 'PACIENTE',
          firmanteNombre: pd?.firmanteNombre || null,
          firmaPng: Buffer.from(firmaPng),
          pdfData: Buffer.from(pdfBytes),
          pdfHash,
          pdfNombre,
          patientData: comoJson(sesion.patientData),
        },
      });

      const pendientes = await tx.sesionConsentimientoItem.count({
        where: { sesionId: sesion.id, estado: 'PENDIENTE' },
      });

      const sesionEstado =
        pendientes === 0
          ? EstadoSesionConsentimiento.COMPLETADA
          : EstadoSesionConsentimiento.EN_CURSO;

      await tx.sesionConsentimiento.update({
        where: { id: sesion.id },
        data: {
          estado: sesionEstado,
          ...(pendientes === 0 ? { completadaAt: new Date() } : {}),
        },
      });

      return { pendientes, sesionEstado };
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: null,
      accion: 'CONSENT_FIRMADO',
      entidad: 'ConsentimientoFirmado',
      entidadId: item.id,
      detalle:
        `«${item.plantillaNombre}» firmado en tablet por ${pd?.firmanteNombre || 'el paciente'} ` +
        `(${pd?.nombre || ''} ${pd?.apellidos || ''}) el ${formatoFechaHoraEs(firmadoAt)}. ` +
        `Verificación ${sesion.codigo}-${item.orden}. SHA-256 ${pdfHash.slice(0, 16)}…`,
    });

    const siguiente = await prisma.sesionConsentimientoItem.findFirst({
      where: { sesionId: sesion.id, estado: 'PENDIENTE' },
      orderBy: { orden: 'asc' },
      select: { id: true },
    });

    return NextResponse.json({
      ok: true,
      item: { id: item.id, estado: 'FIRMADO', firmadoAt: firmadoAt.toISOString() },
      sesion: {
        estado: sesionEstado,
        completada: pendientes === 0,
        pendientes,
        siguienteItemId: siguiente?.id || null,
      },
    });
  } catch (error) {
    console.error('POST /api/consentimientos/tablet error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar la firma. Vuelve a intentarlo.' },
      { status: 500 }
    );
  }
}
