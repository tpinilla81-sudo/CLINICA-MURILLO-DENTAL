import { PrismaClient, AppointmentStatus } from "@prisma/client";

export interface FiltroAgendaInput {
  fecha?: string;
  doctorId?: string;
  estado?: AppointmentStatus | "ALL";
  patientId?: string;
}

export interface CrearCitaInput {
  patientId: string;
  doctorId?: string | null;
  fechaHoraInicio: string | Date;
  duracionMinutos?: number;
  motivo?: string;
  notasRecepcion?: string;
  allDay?: boolean;
}

export async function listarCitasAgenda(
  prisma: PrismaClient,
  filtros: FiltroAgendaInput = {}
) {
  const where: Record<string, unknown> = {};

  if (filtros.fecha) {
    const inicioDia = new Date(`${filtros.fecha}T00:00:00.000Z`);
    const finDia = new Date(`${filtros.fecha}T23:59:59.999Z`);
    where.startAt = {
      gte: inicioDia,
      lte: finDia,
    };
  }

  if (filtros.doctorId && filtros.doctorId !== "ALL") {
    where.doctorId = filtros.doctorId;
  }

  if (filtros.patientId) {
    where.patientId = filtros.patientId;
  }

  if (filtros.estado && filtros.estado !== "ALL") {
    where.status = filtros.estado;
  }

  return prisma.appointment.findMany({
    where,
    include: {
      patient: {
        select: {
          id: true,
          legacyOid: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          allergies: true,
          insurance: true,
        },
      },
      doctor: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
        },
      },
    },
    orderBy: { startAt: "asc" },
  });
}

export async function crearCitaEnAgenda(
  prisma: PrismaClient,
  input: CrearCitaInput
) {
  const fechaInicio = new Date(input.fechaHoraInicio);
  if (Number.isNaN(fechaInicio.getTime())) {
    return {
      ok: false as const,
      error: "Fecha u hora de inicio no válida.",
    };
  }

  const duracion =
    input.duracionMinutos && input.duracionMinutos > 0
      ? input.duracionMinutos
      : 30;

  const appointment = await prisma.appointment.create({
    data: {
      patientId: input.patientId,
      doctorId: input.doctorId || null,
      startAt: fechaInicio,
      durationMin: duracion,
      allDay: Boolean(input.allDay),
      status: AppointmentStatus.SCHEDULED,
      quickNote: input.motivo?.trim() || null,
      comment: input.notasRecepcion?.trim() || null,
    },
    include: {
      patient: true,
      doctor: true,
    },
  });

  return {
    ok: true as const,
    cita: appointment,
    appointment,
  };
}

export async function actualizarEstadoCita(
  prisma: PrismaClient,
  citaId: string,
  nuevoEstado: AppointmentStatus
) {
  return prisma.appointment.update({
    where: { id: citaId },
    data: { status: nuevoEstado },
    include: {
      patient: true,
      doctor: true,
    },
  });
}