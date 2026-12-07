import { PrismaClient, AppointmentStatus } from "@prisma/client";

export interface ValidarDisponibilidadCitaInput {
  fechaHoraInicio: Date | string;
  duracionMinutos: number;
  doctorId?: string | null;
  excluirCitaId?: string | null;
}

export interface ResultadoDisponibilidad {
  permitida: boolean;
  motivoBloqueo?: string;
}

export async function validarDisponibilidadCita(
  prisma: PrismaClient,
  input: ValidarDisponibilidadCitaInput
): Promise<ResultadoDisponibilidad> {
  const inicio = new Date(input.fechaHoraInicio);
  if (Number.isNaN(inicio.getTime())) {
    return {
      permitida: false,
      motivoBloqueo: "La fecha u hora de la cita no es válida.",
    };
  }

  const duracion = input.duracionMinutos > 0 ? input.duracionMinutos : 30;
  const fin = new Date(inicio.getTime() + duracion * 60 * 1000);

  if (input.doctorId) {
    const doctor = await prisma.staffMember.findUnique({
      where: { id: input.doctorId },
      select: { id: true, isActive: true, firstName: true, lastName: true },
    });

    if (!doctor) {
      return {
        permitida: false,
        motivoBloqueo: "El profesional seleccionado no existe.",
      };
    }

    if (!doctor.isActive) {
      return {
        permitida: false,
        motivoBloqueo: `El profesional ${doctor.firstName} ${doctor.lastName} no está activo.`,
      };
    }
  }

  // Buscamos citas cercanas en el mismo día para detectar solapamientos
  const inicioDia = new Date(inicio);
  inicioDia.setUTCHours(0, 0, 0, 0);
  const finDia = new Date(inicio);
  finDia.setUTCHours(23, 59, 59, 999);

  const citasMismoDia = await prisma.appointment.findMany({
    where: {
      ...(input.doctorId ? { doctorId: input.doctorId } : {}),
      ...(input.excluirCitaId ? { id: { not: input.excluirCitaId } } : {}),
      status: {
        notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
      },
      startAt: {
        gte: inicioDia,
        lte: finDia,
      },
    },
    select: {
      id: true,
      startAt: true,
      durationMin: true,
    },
  });

  const haySolapamiento = citasMismoDia.some((cita) => {
    const citaInicio = new Date(cita.startAt).getTime();
    const citaFin = citaInicio + (cita.durationMin || 30) * 60 * 1000;
    return inicio.getTime() < citaFin && fin.getTime() > citaInicio;
  });

  if (haySolapamiento) {
    return {
      permitida: false,
      motivoBloqueo: "Ya existe otra cita en ese tramo horario.",
    };
  }

  return { permitida: true };
}

export async function estaWhatsappPausadoPorCierre(
  _prisma: PrismaClient,
  _fecha: Date | string
): Promise<boolean> {
  return false;
}