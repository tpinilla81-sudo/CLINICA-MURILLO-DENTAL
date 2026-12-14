import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * FACTURACIÓN (versión sencilla) — facturas con líneas e IVA.
 * Puede crearse suelta (líneas del catálogo o libres) o desde un
 * presupuesto ya presentado/aceptado. Estados: BORRADOR → EMITIDA →
 * PAGADA (o ANULADA).
 */

const ESTADOS_FACTURA = ['BORRADOR', 'EMITIDA', 'PAGADA', 'ANULADA'] as const;

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

interface LineaInput {
  concepto: string;
  cantidad: number;
  precioUnitario: number;
  prestacionCodigo?: string | null;
}

function normalizarLineas(raw: unknown): LineaInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const l = item as Record<string, unknown>;
      const cantidad = Math.max(1, Math.trunc(Number(l.cantidad ?? 1)) || 1);
      const precioUnitario = Number(l.precioUnitario ?? 0);
      return {
        concepto: recortar(l.concepto, 200),
        cantidad,
        precioUnitario,
        prestacionCodigo: recortar(l.prestacionCodigo, 24) || null,
      };
    })
    .filter(
      (l) => l.concepto.length > 0 && Number.isFinite(l.precioUnitario) && l.precioUnitario >= 0
    );
}

async function generarNumeroFactura(): Promise<string> {
  const anio = new Date().getFullYear();
  const total = await prisma.factura.count({
    where: { numero: { startsWith: `FAC-${anio}-` } },
  });
  for (let intento = 0; intento < 100; intento++) {
    const candidato = `FAC-${anio}-${String(total + 1 + intento).padStart(4, '0')}`;
    const existe = await prisma.factura.findUnique({
      where: { numero: candidato },
      select: { id: true },
    });
    if (!existe) return candidato;
  }
  return `FAC-${anio}-${Date.now()}`;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'facturacion' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const estado = (searchParams.get('estado') || '').trim().toUpperCase();
    const pacienteId = (searchParams.get('pacienteId') || '').trim();

    const facturas = await prisma.factura.findMany({
      where: {
        ...(estado && estado !== 'ALL' && ESTADOS_FACTURA.includes(estado as 'BORRADOR')
          ? { estado }
          : {}),
        ...(pacienteId ? { pacienteId } : {}),
      },
      include: {
        paciente: { select: { id: true, nombre: true, apellidos: true, numHistoria: true } },
        presupuesto: { select: { id: true, codigo: true } },
        lineas: { orderBy: { concepto: 'asc' } },
      },
      orderBy: { fechaEmision: 'desc' },
      take: 300,
    });

    const cobradas = facturas.filter((f) => f.estado === 'PAGADA');

    return NextResponse.json({
      ok: true,
      facturas: facturas.map((f) => ({
        id: f.id,
        numero: f.numero,
        estado: f.estado,
        paciente: f.paciente,
        presupuesto: f.presupuesto,
        baseImponible: Number(f.baseImponible),
        ivaPorcentaje: Number(f.ivaPorcentaje),
        total: Number(f.total),
        fechaEmision: f.fechaEmision,
        fechaCobro: f.fechaCobro,
        notas: f.notas,
        lineas: f.lineas.map((l) => ({
          id: l.id,
          concepto: l.concepto,
          cantidad: l.cantidad,
          precioUnitario: Number(l.precioUnitario),
          subtotal: Number(l.subtotal),
          prestacionCodigo: l.prestacionCodigo,
        })),
      })),
      resumen: {
        totalFacturas: facturas.length,
        totalFacturado: redondear2(facturas.reduce((acc, f) => acc + Number(f.total), 0)),
        totalCobrado: redondear2(cobradas.reduce((acc, f) => acc + Number(f.total), 0)),
        pendienteCobro: redondear2(
          facturas
            .filter((f) => f.estado === 'EMITIDA')
            .reduce((acc, f) => acc + Number(f.total), 0)
        ),
      },
    });
  } catch (error) {
    console.error('GET /api/facturacion', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar la facturación.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'facturacion' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const pacienteId = recortar(body.pacienteId, 40);
    const presupuestoId = recortar(body.presupuestoId, 40) || null;

    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Debes elegir el paciente de la factura.' },
        { status: 400 }
      );
    }

    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, nombre: true, apellidos: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente no existe.' },
        { status: 404 }
      );
    }

    // ---- Camino A: factura generada desde un PRESUPUESTO ----
    let lineas: LineaInput[] = normalizarLineas(body.lineas);
    let tituloOrigen = '';

    if (presupuestoId) {
      const presupuesto = await prisma.presupuesto.findUnique({
        where: { id: presupuestoId },
        include: { lineas: true },
      });
      if (!presupuesto) {
        return NextResponse.json(
          { ok: false, error: 'El presupuesto de origen no existe.' },
          { status: 404 }
        );
      }
      if (presupuesto.pacienteId !== pacienteId) {
        return NextResponse.json(
          { ok: false, error: 'El presupuesto no pertenece a ese paciente.' },
          { status: 400 }
        );
      }
      const yaFacturado = await prisma.factura.findFirst({
        where: { presupuestoId, estado: { not: 'ANULADA' } },
        select: { numero: true },
      });
      if (yaFacturado) {
        return NextResponse.json(
          {
            ok: false,
            error: `Este presupuesto ya tiene la factura ${yaFacturado.numero}.`,
          },
          { status: 400 }
        );
      }

      lineas = presupuesto.lineas.map((l) => ({
        concepto: l.concepto,
        cantidad: l.cantidad,
        precioUnitario: Number(l.precioUnitario),
        prestacionCodigo: null,
      }));
      tituloOrigen = ` desde presupuesto ${presupuesto.codigo}`;
    }

    if (lineas.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'La factura necesita al menos una línea.' },
        { status: 400 }
      );
    }

    const ivaPorcentaje =
      body.ivaPorcentaje !== undefined && body.ivaPorcentaje !== null
        ? Math.max(0, Math.min(100, Number(body.ivaPorcentaje) || 0))
        : 0; // servicios odontológicos: exentos por defecto

    const baseImponible = redondear2(
      lineas.reduce((acc, l) => acc + l.cantidad * l.precioUnitario, 0)
    );
    const total = redondear2(baseImponible * (1 + ivaPorcentaje / 100));
    const numero = recortar(body.numero, 24) || (await generarNumeroFactura());

    const numeroOcupado = await prisma.factura.findUnique({
      where: { numero },
      select: { id: true },
    });
    if (numeroOcupado) {
      return NextResponse.json(
        { ok: false, error: `Ya existe una factura con el número ${numero}.` },
        { status: 400 }
      );
    }

    const estadoInicial = body.estado === 'EMITIDA' ? 'EMITIDA' : 'BORRADOR';

    const creada = await prisma.factura.create({
      data: {
        numero,
        pacienteId,
        presupuestoId,
        estado: estadoInicial,
        baseImponible,
        ivaPorcentaje,
        total,
        notas: recortar(body.notas, 400) || null,
        lineas: {
          create: lineas.map((l) => ({
            concepto: l.concepto,
            cantidad: l.cantidad,
            precioUnitario: redondear2(l.precioUnitario),
            subtotal: redondear2(l.cantidad * l.precioUnitario),
            prestacionCodigo: l.prestacionCodigo,
          })),
        },
      },
      include: { lineas: true },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'FACTURA_CREADA',
      entidad: 'Factura',
      entidadId: creada.id,
      detalle: `${creada.numero} · ${paciente.nombre} ${paciente.apellidos} — total ${total.toFixed(2)} €${tituloOrigen}`,
    });

    return NextResponse.json({ ok: true, factura: creada }, { status: 201 });
  } catch (error) {
    console.error('POST /api/facturacion', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo crear la factura.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'facturacion' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 40);
    const estado = recortar(body.estado, 12).toUpperCase();

    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }
    if (!ESTADOS_FACTURA.includes(estado as 'BORRADOR')) {
      return NextResponse.json(
        { ok: false, error: 'El estado debe ser BORRADOR, EMITIDA, PAGADA o ANULADA.' },
        { status: 400 }
      );
    }

    const existente = await prisma.factura.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json({ ok: false, error: 'La factura no existe.' }, { status: 404 });
    }

    const datos: Record<string, unknown> = { estado };
    if (estado === 'PAGADA') datos.fechaCobro = new Date();
    if (estado !== 'PAGADA') datos.fechaCobro = null;

    const actualizada = await prisma.factura.update({ where: { id }, data: datos });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'FACTURA_ESTADO',
      entidad: 'Factura',
      entidadId: id,
      detalle: `${actualizada.numero}: ${existente.estado} → ${estado}`,
    });

    return NextResponse.json({ ok: true, factura: actualizada });
  } catch (error) {
    console.error('PATCH /api/facturacion', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar la factura.' },
      { status: 500 }
    );
  }
}
