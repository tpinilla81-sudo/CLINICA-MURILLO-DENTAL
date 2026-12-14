import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';
import {
  CADUCIDAD_SESION_MS,
  PatientSnapshot,
  calcularEdad,
  comoJson,
  esMenorDeEdad,
  fechaEsDeISO,
  fechaNacimientoISO,
  formatoFechaHoraEs,
  generarCodigoSesion,
  generarTokenSesion,
  normalizarDefinicionCampos,
  normalizarValoresCampos,
  recortar,
  rolFirmanteValido,
  DefinicionCampo,
} from '@/lib/consentimientos';

/**
 * Sesiones de firma de consentimientos (la «tanda» que recepción envía a la
 * tablet desde la ficha del paciente).
 *
 * - GET ?pacienteId= → estado para la ficha: sesión ACTIVA (con su cola y
 *        token/código para abrir la tablet) + historial de consentimientos
 *        FIRMADOS del paciente. Caduca en cliente las sesiones vivas con más
 *        de 24 h (estado EXPIRADA) para que la tablet nunca firme tandas
 *        caducadas.
 * - POST { pacienteId, clinicaId?, citaId?, doctorId?, fechaVisita?, tutorNombre?,
 *          tutorDni?, direccion?, poblacion?, items: [{ plantillaId, camposClinicos? }] }
 *        → crea la sesión con estado PENDIENTE y la cola ordenada. La sesión
 *        activa anterior del mismo paciente se anula automáticamente (una
 *        sola tanda viva por paciente). Los datos nuevos de dirección/población
 *        o tutor que escriba recepción se guardan en la ficha del paciente y
 *        quedan congelados en el snapshot JSONB de la sesión (lo que el
 *        paciente vio al firmar).
 */

const MAX_ITEMS_SESION = 10;

function calcularEdadSnapshot(p: {
  nombre: string;
  apellidos: string;
  dniNie: string | null;
  fechaNacimiento: Date | null;
  direccion: string | null;
  poblacion: string | null;
  telefonoMovil: string;
  email: string | null;
  numHistoria: string | null;
  tutorNombre: string | null;
  tutorDni: string | null;
}): { snapshot: Omit<PatientSnapshot, 'firmanteRol' | 'firmanteNombre'>; edad: number | null } {
  const fechaNacimiento = fechaNacimientoISO(p.fechaNacimiento || null);
  const edad = calcularEdad(p.fechaNacimiento, new Date());
  return {
    snapshot: {
      nombre: p.nombre,
      apellidos: p.apellidos,
      dniNie: p.dniNie || '',
      fechaNacimiento,
      edad,
      direccion: p.direccion || '',
      poblacion: p.poblacion || '',
      telefono: p.telefonoMovil || '',
      email: p.email || '',
      numHistoria: p.numHistoria || '',
      tutorNombre: p.tutorNombre || '',
      tutorDni: p.tutorDni || '',
    },
    edad,
  };
}

async function generarTokenYCodigoUnicos() {
  for (let intento = 0; intento < 5; intento++) {
    const token = generarTokenSesion();
    const codigo = generarCodigoSesion();
    const choca = await prisma.sesionConsentimiento.count({
      where: { OR: [{ token }, { codigo }] },
    });
    if (choca === 0) return { token, codigo };
  }
  throw new Error('No se pudo generar un código de sesión único.');
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const pacienteId = req.nextUrl.searchParams.get('pacienteId')?.trim() || '';
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Falta el paciente de la consulta.' },
        { status: 400 }
      );
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    // Caducidad perezosa: tandas abiertas con más de 24 h.
    await prisma.sesionConsentimiento.updateMany({
      where: {
        pacienteId,
        estado: { in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO] },
        createdAt: { lt: new Date(Date.now() - CADUCIDAD_SESION_MS) },
      },
      data: { estado: EstadoSesionConsentimiento.EXPIRADA },
    });

    const [sesionActiva, historial] = await Promise.all([
      prisma.sesionConsentimiento.findFirst({
        where: {
          pacienteId,
          estado: { in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO] },
        },
        orderBy: { createdAt: 'desc' },
        include: {
          items: {
            orderBy: { orden: 'asc' },
            select: {
              id: true,
              orden: true,
              plantillaNombre: true,
              plantillaVersion: true,
              estado: true,
              firmadoAt: true,
            },
          },
        },
      }),
      prisma.sesionConsentimientoItem.findMany({
        where: { pacienteId, estado: 'FIRMADO' },
        orderBy: { firmadoAt: 'desc' },
        take: 200,
        select: {
          id: true,
          plantillaNombre: true,
          plantillaVersion: true,
          firmadoAt: true,
          firmanteRol: true,
          firmanteNombre: true,
          pdfHash: true,
          pdfNombre: true,
          camposClinicos: true,
          sesion: { select: { codigo: true } },
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      sesionActiva: sesionActiva
        ? {
            id: sesionActiva.id,
            token: sesionActiva.token,
            codigo: sesionActiva.codigo,
            estado: sesionActiva.estado,
            citaId: sesionActiva.citaId,
            createdAt: sesionActiva.createdAt,
            items: sesionActiva.items,
          }
        : null,
      historial,
    });
  } catch (error) {
    console.error('GET /api/consentimientos/sesiones error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo consultar el estado de las firmas.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const pacienteId = recortar(body.pacienteId, 60);
    const clinicaId = recortar(body.clinicaId, 60) || null;
    const citaIdBody = recortar(body.citaId, 60) || null;
    const tutorNombre = recortar(body.tutorNombre, 120);
    const tutorDni = recortar(body.tutorDni, 30);
    const direccion = recortar(body.direccion, 200);
    const poblacion = recortar(body.poblacion, 120);
    const firmanteRolBody = recortar(body.firmanteRol, 30);
    const itemsBrutos = Array.isArray(body.items) ? body.items : [];

    if (!pacienteId) {
      return NextResponse.json({ ok: false, error: 'Falta el paciente.' }, { status: 400 });
    }
    if (itemsBrutos.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Marca al menos un consentimiento para enviar a la tablet.' },
        { status: 400 }
      );
    }
    if (itemsBrutos.length > MAX_ITEMS_SESION) {
      return NextResponse.json(
        { ok: false, error: `No se pueden enviar más de ${MAX_ITEMS_SESION} consentimientos en una tanda.` },
        { status: 400 }
      );
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    // 1) Plantillas: deben existir y estar activas.
    const idsPlantillas = itemsBrutos
      .map((it) => recortar((it as Record<string, unknown>).plantillaId, 60))
      .filter(Boolean);
    const plantillas = await prisma.plantillaConsentimiento.findMany({
      where: { id: { in: idsPlantillas }, activo: true },
      select: {
        id: true,
        nombre: true,
        version: true,
        definicionCampos: true,
      },
    });
    const porId = new Map(plantillas.map((p) => [p.id, p]));

    if (porId.size !== new Set(idsPlantillas).size) {
      return NextResponse.json(
        { ok: false, error: 'Alguna de las plantillas marcadas ya no existe o está desactivada.' },
        { status: 409 }
      );
    }

    // 2) Campos clínicos de recepción contra la definición de cada plantilla.
    const cola: {
      plantillaId: string;
      plantillaNombre: string;
      plantillaVersion: number;
      camposClinicos: Record<string, string>;
      definicion: DefinicionCampo[];
    }[] = [];

    for (const item of itemsBrutos) {
      const o = item as Record<string, unknown>;
      const plantillaId = recortar(o.plantillaId, 60);
      const plantilla = porId.get(plantillaId);
      if (!plantilla) continue;

      const def = normalizarDefinicionCampos(plantilla.definicionCampos);
      if (!def.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: `La plantilla «${plantilla.nombre}» tiene una definición de campos errónea: ${def.error}`,
          },
          { status: 409 }
        );
      }
      const valores = normalizarValoresCampos(def.campos, o.camposClinicos);
      if (!valores.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: `«${plantilla.nombre}»: ${valores.error}`,
          },
          { status: 400 }
        );
      }
      cola.push({
        plantillaId: plantilla.id,
        plantillaNombre: plantilla.nombre,
        plantillaVersion: plantilla.version,
        camposClinicos: valores.valores,
        definicion: def.campos,
      });
    }

    // 3) Paciente: datos frescos + datos que recepción corrija ahora mismo.
    const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId } });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente indicado no existe.' },
        { status: 404 }
      );
    }

    const datosPaciente: Record<string, string | null> = {};
    if (direccion) datosPaciente.direccion = direccion;
    if (poblacion) datosPaciente.poblacion = poblacion;
    if (tutorNombre) datosPaciente.tutorNombre = tutorNombre;
    if (tutorDni) datosPaciente.tutorDni = tutorDni;
    if (Object.keys(datosPaciente).length > 0) {
      await prisma.paciente.update({ where: { id: pacienteId }, data: datosPaciente });
    }

    const fresco = {
      ...paciente,
      direccion: direccion || paciente.direccion,
      poblacion: poblacion || paciente.poblacion,
      tutorNombre: tutorNombre || paciente.tutorNombre,
      tutorDni: tutorDni || paciente.tutorDni,
    };
    const { snapshot, edad } = calcularEdadSnapshot(fresco);

    // 3b) Contexto de la visita (opcional): si la tanda nace de la AGENDA se
    // congela la cita con su doctor y su día; si nace DESDE LA FICHA (sin
    // cita), el doctor puede indicarlo recepción (doctorId) o ser el propio
    // creador de la tanda si es odontólogo, y la visita es HOY (la tanda se
    // firma en la tablet en ese momento). Con ambos caminos el PDF llega a
    // la tablet con TODO ya relleno (el paciente solo lee y firma) y queda
    // en la constancia del consolidado.
    let citaVinculada: { id: string; fechaHoraInicio: Date; motivo: string } | null = null;
    let doctorNombre = '';
    let fechaVisita = '';
    const doctorIdBody = recortar(body.doctorId, 60);
    const fechaVisitaBody = recortar(body.fechaVisita, 30);
    if (citaIdBody) {
      const visita = await prisma.cita.findUnique({
        where: { id: citaIdBody },
        select: {
          id: true,
          fechaHoraInicio: true,
          motivo: true,
          pacienteId: true,
          doctor: { select: { nombre: true, apellidos: true } },
        },
      });
      if (!visita || visita.pacienteId !== pacienteId) {
        return NextResponse.json(
          { ok: false, error: 'La cita indicada no existe o no pertenece al paciente.' },
          { status: 409 }
        );
      }
      citaVinculada = { id: visita.id, fechaHoraInicio: visita.fechaHoraInicio, motivo: visita.motivo };
      doctorNombre = recortar(
        [visita.doctor?.nombre, visita.doctor?.apellidos].filter(Boolean).join(' '),
        120
      );
      // dd/mm/yyyy en local (sin UTC): la visita es del mismo país que la clínica.
      fechaVisita = fechaEsDeISO(fechaNacimientoISO(visita.fechaHoraInicio));
    } else if (doctorIdBody) {
      // doctor elegido por recepción en el modal (perfil profesional)
      const doctor = await prisma.usuario.findUnique({
        where: { id: doctorIdBody },
        select: { nombre: true, apellidos: true, rol: true, activo: true },
      });
      if (!doctor || !doctor.activo || doctor.rol === 'GERENCIA' || doctor.rol === 'ADMIN') {
        return NextResponse.json(
          { ok: false, error: 'El profesional indicado no existe o no puede figurar como doctor.' },
          { status: 409 }
        );
      }
      doctorNombre = recortar([doctor.nombre, doctor.apellidos].filter(Boolean).join(' '), 120);
    } else {
      // sin cita y sin elección: si quien prepara la tanda es el odontólogo,
      // el profesional que atiende es él mismo
      const creador = await prisma.usuario.findUnique({
        where: { id: auth.sesion.usuarioId },
        select: { nombre: true, apellidos: true, rol: true },
      });
      if (creador && creador.rol === 'ODONTOLOGO') {
        doctorNombre = recortar([creador.nombre, creador.apellidos].filter(Boolean).join(' '), 120);
      }
    }
    if (!citaIdBody) {
      // dd/mm/yyyy (local): la fecha indicada por recepción o HOY (la tanda se
      // firma en la tablet ahora: es la fecha de la visita en este flujo).
      fechaVisita = /^\d{4}-\d{2}-\d{2}$/.test(fechaVisitaBody)
        ? fechaEsDeISO(fechaVisitaBody)
        : fechaEsDeISO(fechaNacimientoISO(new Date()));
    }

    // 4) ¿Quién firma? Recepción elige; los menores firman SIEMPRE el tutor.
    let rol: 'PACIENTE' | 'TUTOR_LEGAL' = 'PACIENTE';
    if (rolFirmanteValido(firmanteRolBody)) rol = firmanteRolBody;
    if (esMenorDeEdad(edad)) rol = 'TUTOR_LEGAL';

    if (rol === 'TUTOR_LEGAL' && !snapshot.tutorNombre) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Indica el nombre del tutor o representante legal antes de enviar a la tablet.',
        },
        { status: 400 }
      );
    }

    const patientData: PatientSnapshot = {
      ...snapshot,
      ...(doctorNombre ? { doctorNombre } : {}),
      ...(fechaVisita ? { fechaVisita } : {}),
      firmanteRol: rol,
      firmanteNombre:
        rol === 'TUTOR_LEGAL'
          ? snapshot.tutorNombre || `${snapshot.nombre} ${snapshot.apellidos}`.trim()
          : `${snapshot.nombre} ${snapshot.apellidos}`.trim(),
    };

    // 5) Transacción: anular la tanda viva anterior + crear sesión + cola.
    const { token, codigo } = await generarTokenYCodigoUnicos();
    const creada = await prisma.$transaction(async (tx) => {
      await tx.sesionConsentimiento.updateMany({
        where: {
          pacienteId,
          estado: { in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO] },
        },
        data: { estado: EstadoSesionConsentimiento.ANULADA },
      });

      const sesion = await tx.sesionConsentimiento.create({
        data: {
          token,
          codigo,
          pacienteId,
          clinicaId,
          citaId: citaIdBody,
          estado: EstadoSesionConsentimiento.PENDIENTE,
          patientData: comoJson(patientData),
          creadorId: auth.sesion.usuarioId,
        },
      });

      let orden = 1;
      for (const c of cola) {
        await tx.sesionConsentimientoItem.create({
          data: {
            sesionId: sesion.id,
            plantillaId: c.plantillaId,
            plantillaNombre: c.plantillaNombre,
            plantillaVersion: c.plantillaVersion,
            pacienteId,
            orden: orden++,
            estado: 'PENDIENTE',
            camposClinicos: comoJson(c.camposClinicos),
            patientData: comoJson(patientData),
          },
        });
      }

      return sesion;
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_SESION_CREADA',
      entidad: 'SesionConsentimiento',
      entidadId: creada.id,
      detalle:
        `Tanda de ${cola.length} consentimiento(s) (${cola.map((c) => c.plantillaNombre).join(' + ')}) ` +
        `enviada a la tablet para ${paciente.nombre} ${paciente.apellidos}` +
        (citaVinculada
          ? ` desde la AGENDA (visita del ${formatoFechaHoraEs(citaVinculada.fechaHoraInicio)}: ${citaVinculada.motivo})`
          : '') +
        (doctorNombre ? ` · Profesional: ${doctorNombre}` : '') +
        `. Código ${creada.codigo}.`,
    });

    return NextResponse.json(
      {
        ok: true,
        sesion: {
          id: creada.id,
          token: creada.token,
          codigo: creada.codigo,
          estado: creada.estado,
          // El enlace lleva también la clínica: la primera vez que la tablet
          // se abre con él, queda configurada para el modo recepción (sondeo).
          url: `/tablet-firma?t=${creada.token}${clinicaId ? `&clinica=${encodeURIComponent(clinicaId)}` : ''}`,
          firmanteRol: patientData.firmanteRol,
          firmanteNombre: patientData.firmanteNombre,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/consentimientos/sesiones error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo preparar la sesión de firma.' },
      { status: 500 }
    );
  }
}
