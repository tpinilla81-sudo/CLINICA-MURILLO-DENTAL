import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { comoJson } from '@/lib/consentimientos';
import { leerIdentidadEmpresa } from '@/lib/consentimientosBdServidor';
import {
  MAX_ARCHIVO_CONSENTIMIENTO_BYTES,
  normalizarClinicas,
  validarConsentimiento,
  normalizarTratamientos,
  recortar,
  type CambioIdentidad,
} from '@/lib/consentimientosBd';
import { detectarTipoArchivo } from '@/lib/consentimientosBdArchivo';

/**
 * BD DE CONSENTIMIENTOS DE LA EMPRESA (sección aislada «Consentimientos»).
 *
 * La BD es COMÚN: todas las clínicas pertenecen a la misma empresa, así que
 * cada documento se adapta UNA vez con la identidad de la empresa y se
 * marca con un TICK por clínica en cuáles sirve (`clinicas`).
 *
 * - GET → todas las versiones de la BD (sin los bytes del original), el
 *   catálogo de tratamientos activos, las clínicas de la empresa (para los
 *   tics) y la identidad de la empresa. Requiere la sección
 *   «consentimientos»; un PROFESIONAL solo ve las versiones que sirven en
 *   alguna de sus clínicas permitidas (los tics filtran).
 * - POST → guarda un consentimiento ADAPTADO (versión 1): archivo original
 *   (PDF/imagen/DOCX), texto extraído, texto adaptado con la identidad de
 *   la empresa, los cambios aplicados (trazabilidad), los tratamientos
 *   enlazados y los tics de clínicas (si no se envían: todas, que es lo
 *   habitual al ser la misma empresa). Si ya existe un documento con ese
 *   nombre → 409 (usa «Nueva versión»).
 */

const SELECT_DOCUMENTO = {
  id: true,
  nombre: true,
  descripcion: true,
  version: true,
  estado: true,
  archivoNombre: true,
  archivoTipo: true,
  textoOriginal: true,
  textoAdaptado: true,
  cambiosIdentidad: true,
  tratamientos: true,
  clinicas: true,
  adaptadoPorId: true,
  adaptadoAt: true,
  vinculoPreparado: true,
  createdAt: true,
  updatedAt: true,
  adaptadoPor: { select: { id: true, nombre: true, apellidos: true } },
} as const;

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'consentimientos',
  });
  if (!auth.ok) return auth.respuesta;

  try {
    const [documentos, tratamientos, clinicas, identidad] = await Promise.all([
      prisma.consentimientoClinico.findMany({
        select: SELECT_DOCUMENTO,
        orderBy: [{ nombre: 'asc' }, { version: 'desc' }],
      }),
      prisma.prestacionCatalogo.findMany({
        where: { activo: true },
        select: { id: true, codigo: true, nombre: true, categoria: true },
        orderBy: [{ categoria: 'asc' }, { nombre: 'asc' }],
      }),
      prisma.clinica.findMany({
        select: { id: true, codigo: true, nombre: true, ciudad: true },
        orderBy: { nombre: 'asc' },
      }),
      leerIdentidadEmpresa(prisma),
    ]);

    // Un PROFESIONAL solo ve las versiones que SIRVEN en alguna de sus
    // clínicas permitidas (los tics filtran); el GESTOR ve toda la BD.
    const visibles =
      auth.sesion.rol === 'GESTOR'
        ? documentos
        : documentos.filter((d) => {
            const tics = Array.isArray(d.clinicas) ? d.clinicas : [];
            return tics.some(
              (c) =>
                c && typeof c === 'object' && 'id' in c &&
                auth.sesion.clinicasPermitidas.includes((c as { id: string }).id)
            );
          });

    return NextResponse.json({
      ok: true,
      identidad,
      documentos: visibles,
      tratamientos,
      clinicas,
    });
  } catch (error) {
    console.error('GET /api/consentimientos/bd error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar la BD de consentimientos.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'consentimientos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    const valida = validarConsentimiento({
      nombre: body.nombre,
      descripcion: body.descripcion,
      textoOriginal: body.textoOriginal,
      textoAdaptado: body.textoAdaptado,
    });
    if (!valida.ok) {
      return NextResponse.json({ ok: false, error: valida.error }, { status: 400 });
    }

    const estado = body.estado === 'VIGENTE' ? 'VIGENTE' : 'BORRADOR';

    // --- Archivo original obligatorio (se guarda tal cual, para auditoría).
    const archivoBase64 = typeof body.archivoBase64 === 'string' ? body.archivoBase64 : '';
    const archivoNombre = recortar(body.archivoNombre, 160) || 'documento';
    if (!archivoBase64) {
      return NextResponse.json(
        { ok: false, error: 'Falta el archivo original del consentimiento.' },
        { status: 400 }
      );
    }
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(Buffer.from(archivoBase64, 'base64'));
    } catch {
      return NextResponse.json(
        { ok: false, error: 'El archivo subido no se pudo decodificar.' },
        { status: 400 }
      );
    }
    if (bytes.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'El archivo subido está vacío.' },
        { status: 400 }
      );
    }
    if (bytes.length > MAX_ARCHIVO_CONSENTIMIENTO_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'El archivo supera los 5 MB permitidos.' },
        { status: 400 }
      );
    }
    const tipo = detectarTipoArchivo(bytes, archivoNombre);
    if (!tipo.ok) {
      return NextResponse.json({ ok: false, error: tipo.error }, { status: 400 });
    }

    // --- Cambios de identidad aplicados (trazabilidad del conversor).
    let cambios: CambioIdentidad[] = [];
    if (Array.isArray(body.cambios)) {
      cambios = (body.cambios as Record<string, unknown>[])
        .map((c) => ({
          campo:
            typeof c.campo === 'string' && c.campo ? (c.campo as CambioIdentidad['campo']) : 'personalizado',
          original: recortar(c.original, 160),
          reemplazo: recortar(c.reemplazo, 160),
          ocurrencias: Math.max(0, Math.round(Number(c.ocurrencias) || 0)),
        }))
        .filter((c) => c.original && c.reemplazo);
    }

    // --- Tratamientos enlazados (selector de enlace por tratamiento).
    const catalogo = await prisma.prestacionCatalogo.findMany({
      where: { activo: true },
      select: { id: true, codigo: true, nombre: true },
    });
    const tratamientosNorm = normalizarTratamientos(body.tratamientosIds, catalogo);
    if (!tratamientosNorm.ok) {
      return NextResponse.json({ ok: false, error: tratamientosNorm.error }, { status: 400 });
    }

    // --- TICKS por clínica (en cuáles sirve). Si no se envían, TODAS: la BD
    // es de la empresa y lo habitual es que un consentimiento sirva en todas.
    const clinicasEmpresa = await prisma.clinica.findMany({
      select: { id: true, codigo: true, nombre: true },
      orderBy: { nombre: 'asc' },
    });
    let clinicasNorm;
    if ('clinicasIds' in body) {
      clinicasNorm = normalizarClinicas(body.clinicasIds, clinicasEmpresa);
    } else {
      clinicasNorm = { ok: true, clinicas: clinicasEmpresa };
    }
    if (!clinicasNorm.ok) {
      return NextResponse.json({ ok: false, error: clinicasNorm.error }, { status: 400 });
    }

    // --- Nombre único en la BD de la empresa: la misma cadena no se duplica.
    const existente = await prisma.consentimientoClinico.findFirst({
      where: { nombre: valida.nombre },
      select: { id: true, version: true },
    });
    if (existente) {
      return NextResponse.json(
        {
          ok: false,
          error: `Ya existe «${valida.nombre}» en la BD de la empresa (versión ${existente.version}). Abre el documento y usa «Nueva versión».`,
        },
        { status: 409 }
      );
    }

    const creado = await prisma.consentimientoClinico.create({
      data: {
        nombre: valida.nombre,
        descripcion: valida.descripcion || null,
        version: 1,
        estado,
        archivoNombre,
        archivoTipo: tipo.archivo.mime,
        archivoData: Buffer.from(bytes),
        textoOriginal: valida.textoOriginal || null,
        textoAdaptado: valida.textoAdaptado,
        cambiosIdentidad: cambios.length ? comoJson(cambios) : undefined,
        tratamientos: tratamientosNorm.tratamientos.length
          ? comoJson(tratamientosNorm.tratamientos)
          : undefined,
        clinicas: clinicasNorm.clinicas.length
          ? comoJson(clinicasNorm.clinicas)
          : comoJson([]),
        adaptadoPorId: auth.sesion.usuarioId,
        adaptadoAt: new Date(),
      },
      select: SELECT_DOCUMENTO,
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_CREADO',
      entidad: 'ConsentimientoClinico',
      entidadId: creado.id,
      detalle: `«${valida.nombre}» adaptado a la identidad de la empresa (${tipo.archivo.tipo.toUpperCase()}, ${cambios.length} cambios de identidad${
        tratamientosNorm.tratamientos.length
          ? `, enlazado a ${tratamientosNorm.tratamientos.length} tratamiento(s)`
          : ''
      }) y guardado como ${estado}; sirve en ${clinicasNorm.clinicas.length} clínica(s).`,
    });

    return NextResponse.json({ ok: true, documento: creado }, { status: 201 });
  } catch (error) {
    console.error('POST /api/consentimientos/bd error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar el consentimiento adaptado.' },
      { status: 500 }
    );
  }
}
