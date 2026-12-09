import { NextRequest, NextResponse } from 'next/server';
import { MedioPago } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Cobros (Pilar 04) — modelo en español (Cobro/MedioPago).
 * La versión anterior creaba "facturas" del modelo inglés (Invoice/InvoiceItem)
 * que no existen en la base de datos real. El registro rápido de la página de
 * presupuestos envía exactamente: {pacienteId, presupuestoId, importe, medioPago, esAnticipo}.
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'presupuestos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const pacienteId = (searchParams.get('pacienteId') || '').trim();
    const presupuestoId = (searchParams.get('presupuestoId') || '').trim();

    const cobros = await prisma.cobro.findMany({
      where: {
        ...(pacienteId ? { pacienteId } : {}),
        ...(presupuestoId ? { presupuestoId } : {}),
      },
      include: {
        paciente: { select: { id: true, nombre: true, apellidos: true, numHistoria: true } },
        presupuesto: { select: { id: true, codigo: true, estado: true } },
        registradoPor: { select: { id: true, nombre: true, apellidos: true } },
      },
      orderBy: { fechaCobro: 'desc' },
      take: 300,
    });

    return NextResponse.json({
      ok: true,
      cobros: cobros.map((c) => ({
        id: c.id,
        paciente: c.paciente,
        presupuesto: c.presupuesto,
        registradoPor: c.registradoPor
          ? `${c.registradoPor.nombre} ${c.registradoPor.apellidos}`.trim()
          : null,
        importe: Number(c.importe),
        medioPago: c.medioPago,
        esAnticipo: c.esAnticipo,
        fechaCobro: c.fechaCobro.toISOString(),
        notas: c.notas,
      })),
    });
  } catch (error) {
    console.error('GET /api/cobros error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al obtener los cobros.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'presupuestos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const pacienteId = recortar(body.pacienteId, 60);
    const presupuestoId = recortar(body.presupuestoId, 60) || null;
    const importe = Number(body.importe ?? body.total ?? 0);
    const medioPagoRaw = recortar(body.medioPago ?? body.metodoPago, 20).toUpperCase();
    const medioPago = Object.values(MedioPago).includes(medioPagoRaw as MedioPago)
      ? (medioPagoRaw as MedioPago)
      : MedioPago.TARJETA;
    const esAnticipo = body.esAnticipo === true;

    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'El paciente es obligatorio para registrar el cobro.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(importe) || importe <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Indica un importe válido para el cobro.' },
        { status: 400 }
      );
    }

    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, clinicaId: true, nombre: true, apellidos: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente indicado no existe.' },
        { status: 404 }
      );
    }
    if (
      auth.sesion.rol !== 'GESTOR' &&
      paciente.clinicaId &&
      !auth.sesion.clinicasPermitidas.includes(paciente.clinicaId)
    ) {
      return NextResponse.json(
        { ok: false, error: 'El paciente pertenece a una clínica sin permisos para ti.' },
        { status: 403 }
      );
    }

    let presupuesto = null;
    if (presupuestoId) {
      presupuesto = await prisma.presupuesto.findUnique({
        where: { id: presupuestoId },
        select: { id: true, codigo: true, pacienteId: true },
      });
      if (!presupuesto) {
        return NextResponse.json(
          { ok: false, error: 'El presupuesto indicado no existe.' },
          { status: 404 }
        );
      }
      if (presupuesto.pacienteId !== pacienteId) {
        return NextResponse.json(
          { ok: false, error: 'El presupuesto no pertenece al paciente indicado.' },
          { status: 400 }
        );
      }
    }

    const creado = await prisma.cobro.create({
      data: {
        pacienteId,
        presupuestoId: presupuesto?.id ?? null,
        registradoPorId: auth.sesion.usuarioId,
        importe,
        medioPago,
        esAnticipo,
        notas: recortar(body.notas) || null,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'COBRO_REGISTRADO',
      entidad: 'Cobro',
      entidadId: creado.id,
      detalle: `Cobro de ${importe.toFixed(2)} € (${medioPago}) de ${paciente.nombre} ${paciente.apellidos}${presupuesto ? ` en ${presupuesto.codigo}` : ''}.`,
    });

    return NextResponse.json({ ok: true, cobro: { id: creado.id } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/cobros error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al registrar el cobro.' },
      { status: 500 }
    );
  }
}
