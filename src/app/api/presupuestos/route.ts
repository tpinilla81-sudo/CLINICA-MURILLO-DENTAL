import { NextRequest, NextResponse } from 'next/server';
import { EstadoPresupuesto, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Presupuestos (Pilar 03) — modelo en español (Presupuesto/LineaPresupuesto).
 * La versión anterior consultaba los modelos en inglés (Budget/BudgetItem)
 * incompatibles con la base de datos real y devolvía { data } cuando la página
 * esperaba { presupuestos }: la tabla salía siempre vacía.
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

async function generarCodigoPresupuesto(): Promise<string> {
  const anio = new Date().getFullYear();
  const total = await prisma.presupuesto.count({
    where: { codigo: { startsWith: `PRES-${anio}-` } },
  });
  for (let intento = 0; intento < 50; intento++) {
    const candidato = `PRES-${anio}-${String(total + 1 + intento).padStart(4, '0')}`;
    const existe = await prisma.presupuesto.findUnique({
      where: { codigo: candidato },
      select: { id: true },
    });
    if (!existe) return candidato;
  }
  return `PRES-${anio}-${Date.now()}`;
}

interface LineaInput {
  fase: number;
  concepto: string;
  piezaDental: number | null;
  cantidad: number;
  precioUnitario: number;
}

function normalizarLineas(raw: unknown): LineaInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const l = item as Record<string, unknown>;
      return {
        fase: Math.max(1, Math.floor(Number(l.fase ?? 1)) || 1),
        concepto: recortar(l.concepto ?? l.descripcion, 160),
        piezaDental:
          l.piezaDental === null || l.piezaDental === undefined || l.piezaDental === ''
            ? null
            : Number(l.piezaDental),
        cantidad: Math.max(1, Math.floor(Number(l.cantidad ?? 1)) || 1),
        precioUnitario: Number(l.precioUnitario ?? 0),
      };
    })
    .filter(
      (l) =>
        l.concepto.length > 0 &&
        Number.isFinite(l.precioUnitario) &&
        l.precioUnitario >= 0 &&
        (l.piezaDental === null || (Number.isInteger(l.piezaDental) && l.piezaDental > 0))
    );
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'presupuestos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const estado = (searchParams.get('estado') || '').trim();
    const pacienteId = (searchParams.get('pacienteId') || '').trim();

    const presupuestos = await prisma.presupuesto.findMany({
      where: {
        ...(estado && estado !== 'ALL' ? { estado: estado as EstadoPresupuesto } : {}),
        ...(pacienteId ? { pacienteId } : {}),
      },
      include: {
        paciente: {
          select: { id: true, nombre: true, apellidos: true, numHistoria: true },
        },
        lineas: { orderBy: { fase: 'asc' } },
        cobros: { select: { importe: true } },
      },
      orderBy: { fechaEmision: 'desc' },
      take: 300,
    });

    return NextResponse.json({
      ok: true,
      presupuestos: presupuestos.map((p) => {
        const totalFinal = Number(p.totalFinal);
        const totalCobrado = p.cobros.reduce(
          (acc, c) => acc + Number(c.importe),
          0
        );
        return {
          id: p.id,
          codigo: p.codigo,
          estado: p.estado,
          totalBruto: Number(p.totalBruto),
          descuentoImporte: Number(p.descuentoImporte),
          totalFinal,
          fechaEmision: p.fechaEmision.toISOString(),
          paciente: p.paciente,
          lineas: p.lineas.map((l) => ({
            id: l.id,
            fase: l.fase,
            concepto: l.concepto,
            piezaDental: l.piezaDental,
            cantidad: l.cantidad,
            precioUnitario: Number(l.precioUnitario),
            subtotal: Number(l.subtotal),
            realizado: l.realizado,
            traspasadoAt: l.traspasadoAt ? l.traspasadoAt.toISOString() : null,
          })),
          lineasPendientesTraspaso: p.lineas.filter((l) => !l.traspasadoAt).length,
          resumen: {
            totalFinal,
            totalCobrado,
            saldoPendiente: Math.max(0, totalFinal - totalCobrado),
          },
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/presupuestos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al obtener los presupuestos.' },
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
    const lineas = normalizarLineas(body.lineas ?? body.items);

    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'El paciente es obligatorio para crear el presupuesto.' },
        { status: 400 }
      );
    }
    if (lineas.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Debe incluir al menos una línea válida en el presupuesto.' },
        { status: 400 }
      );
    }

    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, clinicaId: true },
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

    const totalBruto = lineas.reduce((acc, l) => acc + l.cantidad * l.precioUnitario, 0);
    const descuento = Math.max(0, Number(body.descuentoImporte ?? body.descuento ?? 0) || 0);
    const totalFinal = Math.max(0, totalBruto - descuento);

    const codigoDeseado = recortar(body.codigo, 40).toUpperCase();
    const codigoColision = codigoDeseado
      ? await prisma.presupuesto.findUnique({ where: { codigo: codigoDeseado }, select: { id: true } })
      : null;
    const codigo = codigoDeseado && !codigoColision ? codigoDeseado : await generarCodigoPresupuesto();

    const creado = await prisma.presupuesto.create({
      data: {
        codigo,
        pacienteId,
        creadorId: auth.sesion.usuarioId,
        estado: EstadoPresupuesto.BORRADOR,
        totalBruto: new Prisma.Decimal(totalBruto.toFixed(2)),
        descuentoImporte: new Prisma.Decimal(descuento.toFixed(2)),
        totalFinal: new Prisma.Decimal(totalFinal.toFixed(2)),
        lineas: {
          create: lineas.map((l) => ({
            fase: l.fase,
            concepto: l.concepto,
            piezaDental: l.piezaDental,
            cantidad: l.cantidad,
            precioUnitario: new Prisma.Decimal(l.precioUnitario.toFixed(2)),
            subtotal: new Prisma.Decimal((l.cantidad * l.precioUnitario).toFixed(2)),
          })),
        },
      },
      include: {
        paciente: { select: { id: true, nombre: true, apellidos: true, numHistoria: true } },
        lineas: true,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PRESUPUESTO_CREADO',
      entidad: 'Presupuesto',
      entidadId: creado.id,
      detalle: `Presupuesto ${codigo} para ${creado.paciente.nombre} ${creado.paciente.apellidos} (${totalFinal.toFixed(2)} €).`,
    });

    return NextResponse.json({ ok: true, presupuesto: { id: creado.id, codigo: creado.codigo } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/presupuestos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al crear el presupuesto.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'presupuestos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 60);
    const nuevoEstado = String(body.estado || '').trim() as EstadoPresupuesto;

    if (!id || !Object.values(EstadoPresupuesto).includes(nuevoEstado)) {
      return NextResponse.json(
        { ok: false, error: 'Indica el presupuesto y un estado válido.' },
        { status: 400 }
      );
    }

    const actualizado = await prisma.presupuesto.update({
      where: { id },
      data: {
        estado: nuevoEstado,
        fechaAceptacion: nuevoEstado === 'ACEPTADO' ? new Date() : undefined,
      },
      select: { id: true, codigo: true, estado: true },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PRESUPUESTO_ESTADO',
      entidad: 'Presupuesto',
      entidadId: id,
      detalle: `${actualizado.codigo} → ${nuevoEstado}.`,
    });

    return NextResponse.json({ ok: true, presupuesto: actualizado });
  } catch (error) {
    console.error('PATCH /api/presupuestos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar el presupuesto.' },
      { status: 500 }
    );
  }
}
