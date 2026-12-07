import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obtenerEstadoOperativo } from "@/lib/operativa-service";

export async function GET() {
  try {
    const [estado, staff, procedures] = await Promise.all([
      obtenerEstadoOperativo(prisma),
      prisma.staffMember.findMany({ orderBy: [{ lastName: "asc" }, { firstName: "asc" }] }),
      prisma.procedure.findMany({ orderBy: { name: "asc" } }),
    ]);
    return NextResponse.json({ ok: true, data: { ...estado, staff, procedures } });
  } catch (error) {
    console.error("GET /api/operativa error:", error);
    return NextResponse.json({ ok: false, error: "Error al cargar el estado operativo." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = String(body?.action ?? body?.accion ?? "").toUpperCase();
    if (action === "CREAR_STAFF" || action === "STAFF") {
      const firstName = String(body?.firstName ?? body?.nombre ?? "").trim();
      const lastName = String(body?.lastName ?? body?.apellidos ?? "").trim();
      const role = String(body?.role ?? body?.rol ?? "DOCTOR").trim();
      if (!firstName || !lastName) return NextResponse.json({ ok: false, error: "Nombre y apellidos obligatorios." }, { status: 400 });
      const created = await prisma.staffMember.create({ data: { firstName, lastName, role, isActive: body?.isActive !== false, email: body?.email ? String(body.email).trim() : null, phone: body?.phone ? String(body.phone).trim() : null } });
      return NextResponse.json({ ok: true, data: created }, { status: 201 });
    }
    return NextResponse.json({ ok: false, error: "Acción operativa no reconocida." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/operativa error:", error);
    return NextResponse.json({ ok: false, error: "Error al procesar la acción operativa." }, { status: 500 });
  }
}