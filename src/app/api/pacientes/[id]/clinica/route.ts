import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerFichaClinicaPaciente, registrarPiezaAusente, registrarProcedimientoClinico } from "@/lib/clinica-service";

interface RouteContext { params: Promise<{ id: string }>; }

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const patientId = String(id ?? "").trim();
    if (!patientId) return NextResponse.json({ ok: false, error: "ID de paciente no válido." }, { status: 400 });
    const ficha = await obtenerFichaClinicaPaciente(prisma, patientId);
    if (!ficha) return NextResponse.json({ ok: false, error: "Paciente no encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true, data: ficha });
  } catch (error) {
    console.error("GET /api/pacientes/[id]/clinica error:", error);
    return NextResponse.json({ ok: false, error: "Error al cargar la ficha clínica." }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const patientId = String(id ?? "").trim();
    const body = await request.json();
    if (!patientId) return NextResponse.json({ ok: false, error: "ID de paciente no válido." }, { status: 400 });
    const tipo = String(body?.type ?? body?.tipo ?? "PROCEDIMIENTO").toUpperCase();
    if (tipo === "PIEZA_AUSENTE" || tipo === "AUSENCIA") {
      const pieza = await registrarPiezaAusente(prisma, { patientId, toothNumber: Number(body?.toothNumber ?? body?.piezaDental ?? 0), notes: String(body?.notes ?? body?.reason ?? body?.motivo ?? "") || undefined });
      return NextResponse.json({ ok: true, data: pieza }, { status: 201 });
    }
    const proc = await registrarProcedimientoClinico(prisma, { patientId, procedureId: body?.procedureId ?? null, toothNumber: body?.toothNumber ? Number(body.toothNumber) : null, notes: body?.notes ?? body?.notas ?? null });
    return NextResponse.json({ ok: true, data: proc }, { status: 201 });
  } catch (error) {
    console.error("POST /api/pacientes/[id]/clinica error:", error);
    return NextResponse.json({ ok: false, error: "Error al guardar el registro clínico." }, { status: 500 });
  }
}