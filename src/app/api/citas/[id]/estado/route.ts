import { NextRequest, NextResponse } from "next/server";
import { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { actualizarEstadoCita } from "@/lib/citas-service";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const nuevoEstado = String(body?.estado ?? body?.status ?? "").toUpperCase() as AppointmentStatus;
    if (!nuevoEstado || !Object.values(AppointmentStatus).includes(nuevoEstado)) return NextResponse.json({ ok: false, error: "Estado de cita no válido." }, { status: 400 });
    const cita = await actualizarEstadoCita(prisma, id, nuevoEstado);
    return NextResponse.json({ ok: true, cita });
  } catch (error) {
    console.error("PATCH /api/citas/[id]/estado error:", error);
    return NextResponse.json({ ok: false, error: "Error al actualizar el estado de la cita." }, { status: 500 });
  }
}