import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita, EstadoRecordatorio, EstadoSesionConsentimiento, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  CierreRango,
  DependenciasReglas,
  construirEnlaceWaMe,
  debeCrearRecordatorioWhatsapp,
  finDelDia,
  inicioDelDia,
  plantillaRecordatorioCita,
  validarDisponibilidadCita,
} from '@/lib/reglasNegocio';

/**
 * Agenda (Pilar 01). La versión anterior guardaba las citas en un array EN
 * MEMORIA del proceso (se perdían al reiniciar) y su PATCH no verificaba
 * sesión. Ahora: PostgreSQL + reglas de negocio + autorización real.
 */

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function fechaLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function horaLocal(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function recortar(valor: unknown, max = 300): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

function dependenciasReglas(): DependenciasReglas {
  return {
    leerCierres: async (clinicaId) => {
      const cierres = await prisma.cierreEmpresa.findMany({
        where: clinicaId
          ? { OR: [{ clinicaId: null }, { clinicaId }] }
          : {},
        orderBy: { fechaInicio: 'asc' },
      });
      return cierres.map(
        (c): CierreRango => ({
          id: c.id,
          titulo: c.titulo,
          fechaInicio: c.fechaInicio,
          fechaFin: c.fechaFin,
          bloqueaAgenda: c.bloqueaAgenda,
          pausaWhatsapp: c.pausaWhatsapp,
          clinicaId: c.clinicaId,
        })
      );
    },
    leerAusenciasDoctor: async (doctorId) =>
      prisma.ausenciaPersonal.findMany({
        where: { usuarioId: doctorId, estado: 'APROBADA' },
        select: { id: true, usuarioId: true, tipo: true, fechaInicio: true, fechaFin: true, estado: true },
      }),
    leerCitasDeSillon: (sillonId, desde, hasta, excluirCitaId) =>
      prisma.cita.findMany({
        where: {
          sillonId,
          id: excluirCitaId ? { not: excluirCitaId } : undefined,
          estado: { notIn: [EstadoCita.CANCELADA, EstadoCita.NO_PRESENTADO] },
          fechaHoraInicio: { gte: desde, lte: hasta },
        },
        select: { fechaHoraInicio: true, duracionMinutos: true },
      }),
    leerCitasDeDoctor: (doctorId, desde, hasta, excluirCitaId) =>
      prisma.cita.findMany({
        where: {
          doctorId,
          id: excluirCitaId ? { not: excluirCitaId } : undefined,
          estado: { notIn: [EstadoCita.CANCELADA, EstadoCita.NO_PRESENTADO] },
          fechaHoraInicio: { gte: desde, lte: hasta },
        },
        select: { fechaHoraInicio: true, duracionMinutos: true },
      }),
  };
}

const incluirCita = Prisma.validator<Prisma.CitaInclude>()({
  paciente: {
    select: {
      id: true,
      nombre: true,
      apellidos: true,
      telefonoMovil: true,
      aceptaWhatsapp: true,
      alergias: true,
      numHistoria: true,
    },
  },
  doctor: { select: { id: true, nombre: true, apellidos: true } },
  sillon: { select: { id: true, nombre: true } },
  recordatoriosWa: {
    select: { id: true, estado: true, tipoEnvio: true, mensajeEnviado: true },
    orderBy: { programadoPara: 'desc' },
  },
  // Tanda de consentimientos viva lanzada desde la agenda para esta visita
  // (para pintar el chip con el código en la tarjeta de la cita).
  consentimientos: {
    where: {
      estado: { in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO] },
    },
    select: { codigo: true },
  },
});

type CitaConRelaciones = Prisma.CitaGetPayload<{ include: typeof incluirCita }>;

function citaARespuesta(
  cita: CitaConRelaciones,
  clinicaNombre: string,
  whatsappPausado: boolean
) {
  const ultimoRecordatorio = cita.recordatoriosWa[0];
  const mensaje =
    ultimoRecordatorio?.mensajeEnviado ||
    plantillaRecordatorioCita({
      nombrePaciente: cita.paciente.nombre,
      fechaHoraInicio: cita.fechaHoraInicio,
      clinicaNombre,
    });
  const enlaceWhatsapp =
    whatsappPausado || !cita.paciente.aceptaWhatsapp
      ? null
      : construirEnlaceWaMe(cita.paciente.telefonoMovil, mensaje);

  return {
    id: cita.id,
    clinicaId: cita.clinicaId,
    fechaHoraInicio: cita.fechaHoraInicio.toISOString(),
    fecha: fechaLocal(cita.fechaHoraInicio),
    hora: horaLocal(cita.fechaHoraInicio),
    duracionMinutos: cita.duracionMinutos,
    motivo: cita.motivo,
    estado: cita.estado,
    esRevisionTetoque: cita.esRevisionTetoque,
    notasRecepcion: cita.notasRecepcion,
    paciente: {
      id: cita.paciente.id,
      nombre: cita.paciente.nombre,
      apellidos: cita.paciente.apellidos,
      telefonoMovil: cita.paciente.telefonoMovil,
      aceptaWhatsapp: cita.paciente.aceptaWhatsapp,
      alergias: cita.paciente.alergias || undefined,
      numHistoria: cita.paciente.numHistoria || undefined,
    },
    doctor: cita.doctor
      ? {
          id: cita.doctor.id,
          nombre: `${cita.doctor.nombre} ${cita.doctor.apellidos}`.trim(),
        }
      : null,
    sillon: cita.sillon ? { id: cita.sillon.id, nombre: cita.sillon.nombre } : null,
    recordatoriosWa: cita.recordatoriosWa.map((r) => ({
      id: r.id,
      estado: r.estado,
      tipoEnvio: r.tipoEnvio,
    })),
    enlaceWhatsapp,
    tandaConsentimientos: cita.consentimientos[0]?.codigo || null,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const clinicaQuery = (searchParams.get('clinicaId') || '').trim();
  const fecha = (searchParams.get('fecha') || '').trim();
  const desde = (searchParams.get('desde') || '').trim();
  const hasta = (searchParams.get('hasta') || '').trim();
  const estado = (searchParams.get('estado') || '').trim();
  const sillonId = (searchParams.get('sillonId') || '').trim();
  const doctorId = (searchParams.get('doctorId') || '').trim();

  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'agenda',
    clinicaIdSolicitada: clinicaQuery || null,
  });
  if (!auth.ok) return auth.respuesta;

  try {
    const clinicaId = clinicaQuery || auth.clinicaIdEfectiva;

    let rangoDesde: Date;
    let rangoHasta: Date;
    if (fecha) {
      rangoDesde = inicioDelDia(new Date(`${fecha}T00:00:00`));
      rangoHasta = finDelDia(new Date(`${fecha}T00:00:00`));
    } else if (desde && hasta) {
      rangoDesde = inicioDelDia(new Date(`${desde}T00:00:00`));
      rangoHasta = finDelDia(new Date(`${hasta}T00:00:00`));
    } else {
      rangoDesde = inicioDelDia(new Date());
      rangoHasta = finDelDia(new Date());
    }

    const citas = await prisma.cita.findMany({
      where: {
        ...(clinicaId ? { clinicaId } : {}),
        fechaHoraInicio: { gte: rangoDesde, lte: rangoHasta },
        ...(estado && estado !== 'ALL' ? { estado: estado as EstadoCita } : {}),
        ...(sillonId && sillonId !== 'ALL' ? { sillonId } : {}),
        ...(doctorId && doctorId !== 'ALL' ? { doctorId } : {}),
      },
      include: incluirCita,
      orderBy: { fechaHoraInicio: 'asc' },
    });

    const cierres = await dependenciasReglas().leerCierres(clinicaId || null);
    const clinica = clinicaId
      ? await prisma.clinica.findUnique({ where: { id: clinicaId }, select: { nombre: true } })
      : null;

    return NextResponse.json({
      ok: true,
      clinicaId,
      citas: citas.map((c) =>
        citaARespuesta(
          c,
          clinica?.nombre || 'la clínica',
          cierres.some(
            (ci) =>
              ci.pausaWhatsapp &&
              c.fechaHoraInicio >= ci.fechaInicio &&
              c.fechaHoraInicio <= finDelDia(ci.fechaFin)
          )
        )
      ),
    });
  } catch (error) {
    console.error('GET /api/citas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar la agenda.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const clinicaSolicitada = recortar(body.clinicaId, 60) || null;

    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'agenda',
      clinicaIdSolicitada: clinicaSolicitada,
    });
    if (!auth.ok) return auth.respuesta;

    const pacienteId = recortar(body.pacienteId, 60);
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Selecciona un paciente para la cita.' },
        { status: 400 }
      );
    }

    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, clinicaId: true, nombre: true, aceptaWhatsapp: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente indicado no existe.' },
        { status: 404 }
      );
    }

    const clinicaId = clinicaSolicitada || paciente.clinicaId || auth.clinicaIdEfectiva;
    if (!clinicaId) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo determinar la clínica de la cita.' },
        { status: 400 }
      );
    }

    const fechaHoraRaw =
      recortar(body.fechaHoraInicio, 40) ||
      (recortar(body.fecha, 12) && recortar(body.hora, 6)
        ? `${recortar(body.fecha, 12)}T${recortar(body.hora, 6)}:00`
        : '');
    const fechaHoraInicio = new Date(fechaHoraRaw);
    if (!fechaHoraRaw || Number.isNaN(fechaHoraInicio.getTime())) {
      return NextResponse.json(
        { ok: false, error: 'La fecha u hora de la cita no es válida.' },
        { status: 400 }
      );
    }

    const duracionRaw = Number(body.duracionMinutos ?? body.duracionMin ?? 30);
    const duracionMinutos =
      Number.isFinite(duracionRaw) && duracionRaw > 0 ? Math.floor(duracionRaw) : 30;

    const motivo = recortar(body.motivo ?? body.tratamiento, 160) || 'Consulta';
    const notasRecepcion = recortar(body.notasRecepcion) || null;
    const doctorId = recortar(body.doctorId ?? body.profesionalId, 60) || null;
    const sillonId = recortar(body.sillonId ?? body.gabinete, 60) || null;
    const esRevisionTetoque = body.esRevisionTetoque === true;

    if (doctorId) {
      const doctor = await prisma.usuario.findUnique({
        where: { id: doctorId },
        select: { activo: true, nombre: true, apellidos: true },
      });
      if (!doctor || !doctor.activo) {
        return NextResponse.json(
          { ok: false, error: 'El profesional seleccionado no existe o no está activo.' },
          { status: 400 }
        );
      }
    }
    if (sillonId) {
      const sillon = await prisma.sillon.findUnique({
        where: { id: sillonId },
        select: { activo: true },
      });
      if (!sillon || !sillon.activo) {
        return NextResponse.json(
          { ok: false, error: 'El sillón/gabinete indicado no existe o no está activo.' },
          { status: 400 }
        );
      }
    }

    // Festivo (nacional o local de la clínica): se permite crear la cita, pero
    // solo tras confirmación expresa — la agenda pregunta y el usuario acepta.
    const aceptaFestivo = body.aceptaFestivo === true;
    if (!aceptaFestivo) {
      const diaCita = inicioDelDia(fechaHoraInicio);
      const diaSiguiente = new Date(diaCita.getTime() + 24 * 60 * 60 * 1000);
      const festivo = await prisma.festivo.findFirst({
        where: {
          fecha: { gte: diaCita, lt: diaSiguiente },
          OR: [{ clinicaId: null }, { clinicaId }],
        },
        include: { clinica: { select: { nombre: true } } },
      });
      if (festivo) {
        const descripcion =
          festivo.tipo === 'NACIONAL'
            ? 'festivo nacional'
            : `festivo local de ${festivo.clinica?.nombre || 'la clínica'}`;
        return NextResponse.json(
          {
            ok: false,
            requiereConfirmacion: 'FESTIVO',
            error:
              `El ${fechaLocal(fechaHoraInicio)} es ${descripcion}` +
              `${festivo.nombre ? ` «${festivo.nombre}»` : ''}. ` +
              'Confirma si quieres crear la cita de todos modos.',
          },
          { status: 409 }
        );
      }
    }

    // Reglas de negocio (cierres, ausencias aprobadas, solapes). Las
    // ausencias aprobadas del profesional se salvan con aceptaAusenciaDoctor
    // (confirmación expresa del usuario en la agenda).
    const validacion = await validarDisponibilidadCita(dependenciasReglas(), {
      fechaHoraInicio,
      duracionMinutos,
      clinicaId,
      doctorId,
      sillonId,
      aceptaAusenciaDoctor: body.aceptaAusenciaDoctor === true,
    });
    if (!validacion.permitida) {
      return NextResponse.json(
        {
          ok: false,
          error: validacion.motivoBloqueo,
          ...(validacion.requiereConfirmacion
            ? { requiereConfirmacion: validacion.requiereConfirmacion }
            : {}),
        },
        { status: 409 }
      );
    }

    const cita = await prisma.cita.create({
      data: {
        pacienteId,
        clinicaId,
        doctorId,
        sillonId,
        fechaHoraInicio,
        duracionMinutos,
        motivo,
        estado: EstadoCita.PROGRAMADA,
        esRevisionTetoque,
        notasRecepcion,
      },
    });

    // Regla 3: recordatorio WhatsApp según aceptaWhatsapp y pausa por cierre.
    const cierres = await dependenciasReglas().leerCierres(clinicaId);
    const clinica = await prisma.clinica.findUnique({
      where: { id: clinicaId },
      select: { nombre: true },
    });
    const decision = debeCrearRecordatorioWhatsapp({
      aceptaWhatsappPaciente: paciente.aceptaWhatsapp,
      fechaCita: fechaHoraInicio,
      clinicaId,
      cierres,
    });

    if (decision.crear) {
      const programadoPara = new Date(fechaHoraInicio.getTime() - 24 * 60 * 60 * 1000);
      await prisma.recordatorioWhatsApp.create({
        data: {
          citaId: cita.id,
          tipoEnvio: 'RECORDATORIO_24H',
          mensajeEnviado: plantillaRecordatorioCita({
            nombrePaciente: paciente.nombre,
            fechaHoraInicio,
            clinicaNombre: clinica?.nombre || 'la clínica',
          }),
          programadoPara,
          estado: EstadoRecordatorio.PENDIENTE,
        },
      });
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CITA_CREADA',
      entidad: 'Cita',
      entidadId: cita.id,
      detalle: `Cita para ${paciente.nombre} el ${fechaLocal(fechaHoraInicio)} ${horaLocal(fechaHoraInicio)} (${motivo})${
        decision.crear ? '' : ` · Sin recordatorio: ${decision.motivo}`
      }${aceptaFestivo ? ' · Creada en día festivo (confirmada)' : ''}${
        body.aceptaAusenciaDoctor === true ? ' · Profesional en ausencia (confirmada)' : ''
      }`,
    });

    const citaConRecordatorio = await prisma.cita.findUnique({
      where: { id: cita.id },
      include: incluirCita,
    });

    if (!citaConRecordatorio) {
      return NextResponse.json(
        { ok: false, error: 'Error al recargar la cita creada.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        clinicaId,
        recordatorioCreado: decision.crear,
        motivoRecordatorio: decision.crear ? undefined : decision.motivo,
        cita: citaARespuesta(
          citaConRecordatorio,
          clinica?.nombre || 'la clínica',
          cierres.some(
            (ci) =>
              ci.pausaWhatsapp &&
              fechaHoraInicio >= ci.fechaInicio &&
              fechaHoraInicio <= finDelDia(ci.fechaFin)
          )
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/citas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al crear la cita.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 60);
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador de la cita.' },
        { status: 400 }
      );
    }

    const auth = await autorizarPeticionApi(req, { seccionRequerida: 'agenda' });
    if (!auth.ok) return auth.respuesta;

    const citaActual = await prisma.cita.findUnique({
      where: { id },
      select: { id: true, clinicaId: true, estado: true, lineaPresupuestoId: true },
    });
    if (!citaActual) {
      return NextResponse.json(
        { ok: false, error: 'La cita indicada no existe.' },
        { status: 404 }
      );
    }
    if (
      auth.sesion.rol !== 'GESTOR' &&
      citaActual.clinicaId &&
      !auth.sesion.clinicasPermitidas.includes(citaActual.clinicaId)
    ) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre la clínica de esta cita.' },
        { status: 403 }
      );
    }

    const datos: { estado?: EstadoCita; notasRecepcion?: string | null } = {};
    if (typeof body.estado === 'string' && body.estado.trim()) {
      const nuevoEstado = body.estado.trim() as EstadoCita;
      if (!Object.values(EstadoCita).includes(nuevoEstado)) {
        return NextResponse.json(
          { ok: false, error: `Estado de cita no válido: ${nuevoEstado}` },
          { status: 400 }
        );
      }
      datos.estado = nuevoEstado;
    }
    if (typeof body.notasRecepcion === 'string') {
      datos.notasRecepcion = body.notasRecepcion.trim() || null;
    }
    if (Object.keys(datos).length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Nada que actualizar.' },
        { status: 400 }
      );
    }

    const actualizada = await prisma.cita.update({
      where: { id },
      data: datos,
      include: incluirCita,
    });

    // Flujo Agenda → Facturación: al completar una cita traspasada de un
    // presupuesto, su línea queda marcada como realizada.
    if (datos.estado === 'COMPLETADA' && citaActual.lineaPresupuestoId) {
      await prisma.lineaPresupuesto.updateMany({
        where: { id: citaActual.lineaPresupuestoId },
        data: { realizado: true },
      });
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CITA_ESTADO',
      entidad: 'Cita',
      entidadId: id,
      detalle: `Estado: ${citaActual.estado} → ${actualizada.estado}.`,
    });

    const clinica = actualizada.clinicaId
      ? await prisma.clinica.findUnique({
          where: { id: actualizada.clinicaId },
          select: { nombre: true },
        })
      : null;

    return NextResponse.json({
      ok: true,
      cita: citaARespuesta(actualizada, clinica?.nombre || 'la clínica', false),
    });
  } catch (error) {
    console.error('PATCH /api/citas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar la cita.' },
      { status: 500 }
    );
  }
}
