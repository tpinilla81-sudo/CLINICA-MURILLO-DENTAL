import { NextRequest, NextResponse } from "next/server";
import { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { listarCitasAgenda, crearCitaEnAgenda } from "@/lib/citas-service";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fecha = searchParams.get("fecha") || undefined;
    const doctorId = searchParams.get("doctorId") || undefined;
    const patientId = searchParams.get("patientId") || searchParams.get("pacienteId") || undefined;
    const estadoParam = searchParams.get("estado") || searchParams.get("status") || undefined;
    const estado = estadoParam && estadoParam !== "ALL" && Object.values(AppointmentStatus).includes(estadoParam as AppointmentStatus) ? (estadoParam as AppointmentStatus) : undefined;
    const citas = await listarCitasAgenda(prisma, { fecha, doctorId, patientId, estado });
    return NextResponse.json({ ok: true, citas });
  } catch (error) {
    console.error("GET /api/citas error:", error);
    return NextResponse.json({ ok: false, error: "Error al cargar las citas de la agenda." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const patientId = String(body?.patientId ?? body?.pacienteId ?? "").trim();
    const fechaHoraInicio = body?.fechaHoraInicio ?? body?.startAt;
    const motivo = String(body?.motivo ?? body?.reason ?? "").trim();
    if (!patientId || !fechaHoraInicio || !motivo) return NextResponse.json({ ok: false, error: "Faltan campos obligatorios: pacienteId/patientId, fechaHoraInicio y motivo." }, { status: 400 });
    const resultado = await crearCitaEnAgenda(prisma, { patientId, doctorId: body?.doctorId ?? null, fechaHoraInicio, duracionMinutos: Number(body?.duracionMinutos ?? body?.duration ?? 30), motivo, notasRecepcion: body?.notasRecepcion ?? body?.notes, allDay: Boolean(body?.allDay) });
    if (!resultado.ok) return NextResponse.json({ ok: false, error: resultado.error }, { status: 409 });
    return NextResponse.json({ ok: true, cita: resultado.cita }, { status: 201 });
  } catch (error) {
    console.error("POST /api/citas error:", error);
    return NextResponse.json({ ok: false, error: "Error al crear la cita." }, { status: 500 });
  }
}