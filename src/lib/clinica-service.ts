import { PrismaClient } from "@prisma/client";

export interface RegistrarPiezaAusenteInput {
  patientId: string;
  toothNumber: number;
  notes?: string;
}

export interface RegistrarProcedimientoClinicoInput {
  patientId: string;
  procedureId: string;
  appointmentId?: string | null;
  toothNumber?: number | null;
  notes?: string;
}

export async function obtenerFichaClinicaPaciente(
  prisma: PrismaClient,
  patientId: string
) {
  return prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      missingTeeth: {
        orderBy: { toothNumber: "asc" },
      },
      procedureItems: {
        include: {
          procedure: true,
          appointment: {
            select: {
              id: true,
              startAt: true,
              status: true,
              quickNote: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      appointments: {
        include: {
          doctor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: { startAt: "desc" },
        take: 20,
      },
      budgets: {
        include: {
          items: {
            include: {
              procedure: true,
            },
          },
        },
        orderBy: { date: "desc" },
      },
      invoices: {
        orderBy: { date: "desc" },
      },
    },
  });
}

export async function registrarPiezaAusente(
  prisma: PrismaClient,
  input: RegistrarPiezaAusenteInput
) {
  return prisma.missingTooth.upsert({
    where: {
      patientId_toothNumber: {
        patientId: input.patientId,
        toothNumber: Number(input.toothNumber),
      },
    },
    create: {
      patientId: input.patientId,
      toothNumber: Number(input.toothNumber),
      notes: input.notes?.trim() || null,
    },
    update: {
      notes: input.notes?.trim() || null,
    },
  });
}

export async function registrarProcedimientoClinico(
  prisma: PrismaClient,
  input: RegistrarProcedimientoClinicoInput
) {
  return prisma.procedureItem.create({
    data: {
      patientId: input.patientId,
      procedureId: input.procedureId,
      appointmentId: input.appointmentId || null,
      toothNumber: input.toothNumber ?? null,
      notes: input.notes?.trim() || null,
    },
    include: {
      procedure: true,
    },
  });
}