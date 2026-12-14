import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita, EstadoPresupuesto } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * TRASPASO Presupuesto → Agenda planificada (flujo del cliente:
 * [Cliente/Paciente] → [Presupuesto] → [Traspasado/Orden] → [AGENDA PLANIFICADA]
 * → [Facturación]).
 *
 * Cada línea pendiente de un presupuesto ACEPTADO genera una cita PROGRAMADA
 * vinculada a su línea ("orden"). El calendario de festivos (nacional +
 * local/provincial de la clínica) se respeta al elegir el día por defecto.
 * Al completar la cita, la línea queda marcada como realizada.
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

/** Primer día laborable (L-V) sin festivo nacional/local de la clínica ni
 *  ausencia aprobada del profesional que va a atender. */
async function siguienteDiaPlanificable(
  desde: Date,
  clinicaId: string | null,
  doctorId: string | null
): Promise<Date> {
  const hasta = new Date(desde.getTime() + 21 * 24 * 60 * 60 * 1000);
  const festivos = await prisma.festivo.findMany({
    where: {
      fecha: { gte: desde, lte: hasta },
      OR: [{ clinicaId: null }, ...(clinicaId ? [{ clinicaId }] : [])],
    },
    select: { fecha: true },
  });
  const diasFestivos = new Set(festivos.map((f) => f.fecha.toISOString().slice(0, 10)));

  // Ausencias aprobadas del profesional (vacaciones, baja...): sus días tampoco
  // son planificables para las citas que se le asignan.
  const ausencias = doctorId
    ? await prisma.ausenciaPersonal.findMany({
        where: {
          usuarioId: doctorId,
          estado: 'APROBADA',
          fechaFin: { gte: desde },
          fechaInicio: { lte: hasta },
        },
        select: { fechaInicio: true, fechaFin: true },
      })
    : [];

  const enRangoAusencia = (iso: string): boolean =>
    ausencias.some((a) => {
      const t = new Date(`${iso}T00:00:00.000Z`).getTime();
      const ini = new Date(
        `${a.fechaInicio.toISOString().slice(0, 10)}T00:00:00.000Z`
      ).getTime();
      const fin = new Date(
        `${a.fechaFin.toISOString().slice(0, 10)}T00:00:00.000Z`
      ).getTime();
      return t >= ini && t <= fin;
    });

  const dia = new Date(desde);
  for (let intento = 0; intento < 30; intento++) {
    const iso = dia.toISOString().slice(0, 10);
    const esFinDeSemana = dia.getUTCDay() === 0 || dia.getUTCDay() === 6;
    if (!esFinDeSemana && !diasFestivos.has(iso) && !enRangoAusencia(iso)) return dia;
    dia.setUTCDate(dia.getUTCDate() + 1);
  }
  return desde;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'presupuestos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await context.params;
    const presupuestoId = String(id || '').trim();
    if (!presupuestoId) {
      return NextResponse.json(
        { ok: false, error: 'Identificador de presupuesto no válido.' },
        { status: 400 }
      );
    }

    const presupuesto = await prisma.presupuesto.findUnique({
      where: { id: presupuestoId },
      include: {
        lineas: { orderBy: [{ fase: 'asc' }, { concepto: 'asc' }] },
        paciente: { select: { id: true, clinicaId: true, nombre: true, apellidos: true } },
      },
    });
    if (!presupuesto) {
      return NextResponse.json(
        { ok: false, error: 'Presupuesto no encontrado.' },
        { status: 404 }
      );
    }
    if (presupuesto.estado !== 'ACEPTADO' && presupuesto.estado !== 'EN_CURSO') {
      return NextResponse.json(
        {
          ok: false,
          error: `Solo se traspasan presupuestos ACEPTADOS (estado actual: ${presupuesto.estado}).`,
        },
        { status: 409 }
      );
    }

    const lineasPendientes = presupuesto.lineas.filter((l) => !l.traspasadoAt);
    if (lineasPendientes.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Este presupuesto ya está totalmente traspasado a la agenda.' },
        { status: 409 }
      );
    }

    // ---- Parámetros de planificación ----
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    let clinicaId = recortar(body.clinicaId, 60) || presupuesto.paciente.clinicaId || '';
    if (!clinicaId && auth.sesion.rol !== 'GESTOR') {
      clinicaId = auth.sesion.clinicasPermitidas[0] || '';
    }
    if (!clinicaId) {
      return NextResponse.json(
        { ok: false, error: 'Indica la clínica donde se planificarán las citas.' },
        { status: 400 }
      );
    }
    const clinica = await prisma.clinica.findUnique({
      where: { id: clinicaId },
      select: { id: true, nombre: true, activa: true },
    });
    if (!clinica || !clinica.activa) {
      return NextResponse.json(
        { ok: false, error: 'La clínica indicada no existe o no está activa.' },
        { status: 400 }
      );
    }
    if (
      auth.sesion.rol !== 'GESTOR' &&
      !auth.sesion.clinicasPermitidas.includes(clinicaId)
    ) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos para planificar citas en esa clínica.' },
        { status: 403 }
      );
    }

    const doctorId = recortar(body.doctorId, 60) || null;
    if (doctorId) {
      const doctor = await prisma.usuario.findUnique({
        where: { id: doctorId },
        select: { id: true, activo: true },
      });
      if (!doctor || !doctor.activo) {
        return NextResponse.json(
          { ok: false, error: 'El profesional indicado no existe o no está activo.' },
          { status: 400 }
        );
      }
    }

    // Fecha/hora de arranque: mañana a primera hora por defecto, respetando
    // festivos nacionales y locales de la clínica (Calendario → Agenda).
    const duracionMinutos = Math.min(240, Math.max(15, Math.floor(Number(body.duracionMinutos ?? 45)) || 45));
    const separacionMinutos = Math.min(240, Math.max(0, Math.floor(Number(body.separacionMinutos ?? 15)) || 0));
    const horaInicio = recortar(body.horaInicio, 5) || '10:00';
    const [hh, mm] = horaInicio.split(':').map((n) => Number(n) || 0);

    let fechaBase: Date;
    const fechaInicioRaw = recortar(body.fechaInicio, 10);
    if (fechaInicioRaw) {
      fechaBase = new Date(`${fechaInicioRaw}T00:00:00.000Z`);
      if (Number.isNaN(fechaBase.getTime())) {
        return NextResponse.json(
          { ok: false, error: 'La fecha de inicio no es válida (formato YYYY-MM-DD).' },
          { status: 400 }
        );
      }
    } else {
      const manana = new Date();
      manana.setUTCHours(0, 0, 0, 0);
      manana.setUTCDate(manana.getUTCDate() + 1);
      fechaBase = await siguienteDiaPlanificable(manana, clinicaId, doctorId);
    }
    fechaBase.setUTCHours(Math.min(23, Math.max(0, hh)), Math.min(59, Math.max(0, mm)), 0, 0);

    // ---- Creación de citas + marca de traspaso ----
    const ahora = new Date();
    const citasCreadas: { id: string; fechaHoraInicio: Date; motivo: string; fase: number }[] = [];

    await prisma.$transaction(async (tx) => {
      for (const linea of lineasPendientes) {
        const motivo = `${presupuesto.codigo} · ${linea.concepto}${linea.piezaDental ? ` (pieza ${linea.piezaDental})` : ''} · Fase ${linea.fase}`;
        const cita = await tx.cita.create({
          data: {
            pacienteId: presupuesto.pacienteId,
            doctorId,
            clinicaId,
            fechaHoraInicio: fechaBase,
            duracionMinutos,
            motivo,
            estado: EstadoCita.PROGRAMADA,
            presupuestoId: presupuesto.id,
            lineaPresupuestoId: linea.id,
          },
          select: { id: true, fechaHoraInicio: true, motivo: true },
        });
        citasCreadas.push({ id: cita.id, fechaHoraInicio: cita.fechaHoraInicio, motivo: cita.motivo, fase: linea.fase });
        fechaBase = new Date(fechaBase.getTime() + (duracionMinutos + separacionMinutos) * 60000);

        await tx.lineaPresupuesto.update({
          where: { id: linea.id },
          data: { traspasadoAt: ahora },
        });
      }

      if (presupuesto.estado === EstadoPresupuesto.ACEPTADO) {
        await tx.presupuesto.update({
          where: { id: presupuesto.id },
          data: { estado: EstadoPresupuesto.EN_CURSO },
        });
      }
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PRESUPUESTO_TRASPASADO',
      entidad: 'Presupuesto',
      entidadId: presupuesto.id,
      detalle: `${presupuesto.codigo}: ${citasCreadas.length} cita(s) planificada(s) en ${clinica.nombre}.`,
    });

    return NextResponse.json({
      ok: true,
      presupuestoId: presupuesto.id,
      nuevoEstado: EstadoPresupuesto.EN_CURSO,
      clinicaId,
      citas: citasCreadas,
    });
  } catch (error) {
    console.error('POST /api/presupuestos/[id]/traspasar error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo traspasar el presupuesto a la agenda.' },
      { status: 500 }
    );
  }
}
