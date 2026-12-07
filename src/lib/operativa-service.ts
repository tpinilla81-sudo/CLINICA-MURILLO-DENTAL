import { PrismaClient, AppointmentStatus } from "@prisma/client";

export async function obtenerEstadoOperativo(prisma: PrismaClient) {
  const [staff, procedures, recentAppointments, budgets, invoices] =
    await Promise.all([
      prisma.staffMember.findMany({
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      prisma.procedure.findMany({
        orderBy: [{ code: "asc" }, { name: "asc" }],
      }),
      prisma.appointment.findMany({
        include: {
          patient: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          doctor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: { startAt: "desc" },
        take: 25,
      }),
      prisma.budget.findMany({
        orderBy: { date: "desc" },
        take: 20,
      }),
      prisma.invoice.findMany({
        orderBy: { date: "desc" },
        take: 20,
      }),
    ]);

  const activeStaff = staff.filter((member) => member.isActive);
  const scheduledAppointments = recentAppointments.filter(
    (app) => app.status === AppointmentStatus.SCHEDULED
  );

  return {
    staff,
    activeStaff,
    procedures,
    recentAppointments,
    scheduledCount: scheduledAppointments.length,
    budgets,
    invoices,
  };
}

export async function crearPersonalClinica(
  prisma: PrismaClient,
  input: {
    firstName: string;
    lastName: string;
    role?: string | null;
    phone?: string | null;
    email?: string | null;
    isActive?: boolean;
  }
) {
  return prisma.staffMember.create({
    data: {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      role: input.role?.trim() || "DOCTOR",
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      isActive: input.isActive ?? true,
    },
  });
}

export async function registrarProcedimientoCatalogo(
  prisma: PrismaClient,
  input: {
    code?: string | null;
    name: string;
    defaultPrice: number;
    category?: string | null;
  }
) {
  return prisma.procedure.create({
    data: {
      name: input.name.trim(), price: Number(input.defaultPrice ?? 0), updatedAt: new Date(),
      
      category: input.category?.trim() || null,
    },
  });
}