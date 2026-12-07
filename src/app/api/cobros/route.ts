import { NextRequest, NextResponse } from "next/server";
import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { crearFactura } from "@/lib/finanzas-service";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get("patientId") || searchParams.get("pacienteId") || undefined;
    const statusParam = searchParams.get("paymentStatus") || searchParams.get("estado");
    const where: Record<string, unknown> = {};
    if (patientId) where.patientId = patientId;
    if (statusParam && statusParam !== "ALL" && Object.values(PaymentStatus).includes(statusParam as PaymentStatus)) where.paymentStatus = statusParam as PaymentStatus;
    const invoices = await prisma.invoice.findMany({ where, include: { patient: { select: { id: true, firstName: true, lastName: true, phone: true, dni: true } }, budget: { select: { id: true, status: true, grandTotal: true } }, items: { include: { procedure: true } } }, orderBy: { date: "desc" } });
    return NextResponse.json({ ok: true, data: invoices });
  } catch (error) {
    console.error("GET /api/cobros error:", error);
    return NextResponse.json({ ok: false, error: "Error al obtener las facturas y cobros." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const patientId = String(body?.patientId ?? body?.pacienteId ?? "").trim();
    const budgetId = body?.budgetId && String(body.budgetId).trim() !== "" ? String(body.budgetId).trim() : null;
    const number = String(body?.number ?? body?.numeroFactura ?? `FAC-${Date.now()}`).trim();
    const discount = Number(body?.discount ?? body?.descuento ?? 0);
    const methodRaw = String(body?.paymentMethod ?? body?.medioPago ?? body?.metodoPago ?? "").toUpperCase();
    const paymentMethod: PaymentMethod | undefined = Object.values(PaymentMethod).includes(methodRaw as PaymentMethod) ? (methodRaw as PaymentMethod) : undefined;
    const statusRaw = String(body?.paymentStatus ?? body?.estadoCobro ?? body?.estado ?? "").toUpperCase();
    const paymentStatus: PaymentStatus = Object.values(PaymentStatus).includes(statusRaw as PaymentStatus) ? (statusRaw as PaymentStatus) : PaymentStatus.PAID;
    const paidAt = body?.paidAt ?? (paymentStatus === PaymentStatus.PAID ? new Date().toISOString() : null);
    const rawItems = Array.isArray(body?.items) ? body.items : Array.isArray(body?.lineas) ? body.lineas : [];
    if (!patientId) return NextResponse.json({ ok: false, error: "El paciente es obligatorio para registrar el cobro." }, { status: 400 });
    const patient = await prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } });
    if (!patient) return NextResponse.json({ ok: false, error: "El paciente indicado no existe." }, { status: 404 });
    let items = rawItems.map((item: Record<string, unknown>) => ({ procedureId: item?.procedureId && String(item.procedureId).trim() !== "" ? String(item.procedureId).trim() : null, description: String(item?.description ?? item?.descripcion ?? item?.concepto ?? "").trim(), quantity: Number(item?.quantity ?? item?.cantidad ?? 1), unitPrice: Number(item?.unitPrice ?? item?.precioUnitario ?? item?.importe ?? 0), toothNumber: item?.toothNumber !== undefined && item?.toothNumber !== null && item?.toothNumber !== "" ? Number(item.toothNumber) : null })).filter((item: { description: string; quantity: number; unitPrice: number }) => item.description.length > 0 && Number.isFinite(item.quantity) && item.quantity > 0 && Number.isFinite(item.unitPrice) && item.unitPrice >= 0);
    if (items.length === 0 && budgetId) { const budget = await prisma.budget.findUnique({ where: { id: budgetId }, include: { items: true } }); if (budget && budget.items.length > 0) items = budget.items.map((bItem: { procedureId: string | null; description?: string | null; quantity?: number | null; unitPrice?: unknown; procedurePrice?: unknown; toothNumber: number | null }) => ({ procedureId: bItem.procedureId, description: String(bItem.description ?? "Tratamiento"), quantity: Number(bItem.quantity ?? 1), unitPrice: Number(bItem.unitPrice ?? bItem.procedurePrice ?? 0), toothNumber: bItem.toothNumber })); }
    if (items.length === 0) { const amount = Number(body?.amount ?? body?.importe ?? body?.total ?? 0); if (Number.isFinite(amount) && amount > 0) items = [{ procedureId: null, description: String(body?.description ?? body?.concepto ?? "Cobro clínico").trim(), quantity: 1, unitPrice: amount, toothNumber: null }]; }
    if (items.length === 0) return NextResponse.json({ ok: false, error: "Debe indicar líneas o un importe válido para el cobro." }, { status: 400 });
    const created = await crearFactura(prisma, { patientId, budgetId, number, discount: Number.isFinite(discount) && discount >= 0 ? discount : 0, paymentMethod, paymentStatus, paidAt, items });
    return NextResponse.json({ ok: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/cobros error:", error);
    return NextResponse.json({ ok: false, error: "Error al registrar el cobro." }, { status: 500 });
  }
}