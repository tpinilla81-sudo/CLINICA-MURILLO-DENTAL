import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * INVENTARIO — artículos de stock (Pilar 05 ampliado).
 * Cada cambio de cantidad pasa por un MOVIMIENTO (entrada / salida / ajuste)
 * que queda registrado con su motivo y su autor. Las salidas automáticas se
 * generan al realizar prestaciones de un proceso de tratamiento.
 */

const TIPOS_MOVIMIENTO = ['ENTRADA', 'SALIDA', 'AJUSTE'] as const;
const UNIDADES_VALIDAS = ['ud', 'caja', 'ml', 'g', 'frasco', 'unidad'] as const;

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

interface ItemConAlertas {
  id: string;
  referencia: string;
  nombre: string;
  categoria: string;
  cantidadActual: number;
  stockMinimo: number;
  unidad: string;
  precioUnitario: number | null;
  proveedor: string | null;
  loteActual: string | null;
  fechaCaducidad: Date | null;
  clinicaId: string | null;
  bajoMinimo: boolean;
  valorStock: number;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'inventario' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const categoria = (searchParams.get('categoria') || '').trim();
    const itemStockId = (searchParams.get('itemStockId') || '').trim();

    // Historial de movimientos de un artículo concreto.
    if (itemStockId) {
      const movimientos = await prisma.movimientoStock.findMany({
        where: { itemStockId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          usuario: { select: { id: true, nombre: true, apellidos: true } },
        },
      });
      return NextResponse.json({
        ok: true,
        movimientos: movimientos.map((m) => ({
          id: m.id,
          tipo: m.tipo,
          cantidad: m.cantidad,
          motivo: m.motivo,
          usuario: m.usuario ? `${m.usuario.nombre} ${m.usuario.apellidos}` : null,
          createdAt: m.createdAt,
        })),
      });
    }

    const items = await prisma.itemStock.findMany({
      where: {
        ...(categoria && categoria !== 'ALL' ? { categoria } : {}),
      },
      orderBy: [{ categoria: 'asc' }, { nombre: 'asc' }],
    });

    const respuesta: ItemConAlertas[] = items.map((i) => ({
      id: i.id,
      referencia: i.referencia,
      nombre: i.nombre,
      categoria: i.categoria,
      cantidadActual: i.cantidadActual,
      stockMinimo: i.stockMinimo,
      unidad: i.unidad,
      precioUnitario: i.precioUnitario === null ? null : Number(i.precioUnitario),
      proveedor: i.proveedor,
      loteActual: i.loteActual,
      fechaCaducidad: i.fechaCaducidad,
      clinicaId: i.clinicaId,
      bajoMinimo: i.cantidadActual <= i.stockMinimo,
      valorStock:
        i.precioUnitario === null ? 0 : Number(i.precioUnitario) * i.cantidadActual,
    }));

    return NextResponse.json({
      ok: true,
      items: respuesta,
      resumen: {
        totalArticulos: respuesta.length,
        bajoMinimo: respuesta.filter((i) => i.bajoMinimo).length,
        valorTotal: respuesta.reduce((acc, i) => acc + i.valorStock, 0),
      },
    });
  } catch (error) {
    console.error('GET /api/inventario', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar el inventario.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'inventario' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    // --- Registrar un MOVIMIENTO sobre un artículo existente ---
    if (body.tipo && body.itemStockId) {
      const tipo = recortar(body.tipo, 12).toUpperCase();
      const cantidad = Math.trunc(Number(body.cantidad));
      if (!TIPOS_MOVIMIENTO.includes(tipo as (typeof TIPOS_MOVIMIENTO)[number])) {
        return NextResponse.json(
          { ok: false, error: 'El tipo de movimiento debe ser ENTRADA, SALIDA o AJUSTE.' },
          { status: 400 }
        );
      }
      if (!Number.isFinite(cantidad)) {
        return NextResponse.json(
          { ok: false, error: 'La cantidad debe ser un número entero.' },
          { status: 400 }
        );
      }
      if (tipo !== 'AJUSTE' && cantidad <= 0) {
        return NextResponse.json(
          { ok: false, error: 'Entradas y salidas deben llevar una cantidad mayor que 0.' },
          { status: 400 }
        );
      }

      const item = await prisma.itemStock.findUnique({
        where: { id: recortar(body.itemStockId, 40) },
      });
      if (!item) {
        return NextResponse.json(
          { ok: false, error: 'El artículo de inventario no existe.' },
          { status: 404 }
        );
      }

      const delta =
        tipo === 'ENTRADA' ? cantidad : tipo === 'SALIDA' ? -cantidad : cantidad;
      const nuevaCantidad = item.cantidadActual + delta;
      if (nuevaCantidad < 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `Stock insuficiente: hay ${item.cantidadActual} ${item.unidad}(s) de "${item.nombre}" y se pretenden quitar ${Math.abs(delta)}.`,
          },
          { status: 400 }
        );
      }

      const [actualizado] = await prisma.$transaction([
        prisma.itemStock.update({
          where: { id: item.id },
          data: { cantidadActual: nuevaCantidad },
        }),
        prisma.movimientoStock.create({
          data: {
            itemStockId: item.id,
            tipo,
            cantidad: delta,
            motivo: recortar(body.motivo, 240) || null,
            usuarioId: auth.sesion.usuarioId,
          },
        }),
      ]);

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'INVENTARIO_MOVIMIENTO',
        entidad: 'ItemStock',
        entidadId: item.id,
        detalle: `${tipo} ${delta > 0 ? '+' : ''}${delta} ${item.unidad} — ${item.nombre} (queda: ${actualizado.cantidadActual}). ${recortar(body.motivo, 120)}`,
      });

      return NextResponse.json({ ok: true, item: actualizado });
    }

    // --- Crear un ARTÍCULO nuevo ---
    const nombre = recortar(body.nombre, 160);
    const referencia = recortar(body.referencia, 40);
    const categoria = recortar(body.categoria, 60) || 'General';
    const cantidadInicial = Math.max(0, Math.trunc(Number(body.cantidadActual ?? 0)) || 0);

    if (!nombre) {
      return NextResponse.json(
        { ok: false, error: 'El nombre del artículo es obligatorio.' },
        { status: 400 }
      );
    }

    const refFinal =
      referencia || `STK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const refOcupada = await prisma.itemStock.findUnique({
      where: { referencia: refFinal },
      select: { id: true },
    });
    if (refOcupada) {
      return NextResponse.json(
        { ok: false, error: `Ya existe un artículo con la referencia ${refFinal}.` },
        { status: 400 }
      );
    }

    const unidadRaw = recortar(body.unidad, 16) || 'ud';
    const unidad = UNIDADES_VALIDAS.includes(unidadRaw as (typeof UNIDADES_VALIDAS)[number])
      ? unidadRaw
      : 'ud';

    const precioUnitario =
      body.precioUnitario !== undefined && body.precioUnitario !== null
        ? Number(body.precioUnitario)
        : null;

    const creado = await prisma.itemStock.create({
      data: {
        referencia: refFinal,
        nombre,
        categoria,
        cantidadActual: cantidadInicial,
        stockMinimo: Math.max(0, Math.trunc(Number(body.stockMinimo ?? 5)) || 0),
        unidad,
        precioUnitario:
          precioUnitario !== null && Number.isFinite(precioUnitario) && precioUnitario >= 0
            ? precioUnitario
            : null,
        proveedor: recortar(body.proveedor, 160) || null,
        loteActual: recortar(body.loteActual, 60) || null,
        fechaCaducidad: body.fechaCaducidad ? new Date(String(body.fechaCaducidad)) : null,
        clinicaId: recortar(body.clinicaId, 40) || auth.clinicaIdEfectiva,
      },
    });

    // El stock inicial también deja su movimiento (auditable).
    if (cantidadInicial > 0) {
      await prisma.movimientoStock.create({
        data: {
          itemStockId: creado.id,
          tipo: 'ENTRADA',
          cantidad: cantidadInicial,
          motivo: 'Stock inicial al crear el artículo',
          usuarioId: auth.sesion.usuarioId,
        },
      });
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'INVENTARIO_CREADO',
      entidad: 'ItemStock',
      entidadId: creado.id,
      detalle: `${creado.referencia} · ${creado.nombre} (${cantidadInicial} ${creado.unidad})`,
    });

    return NextResponse.json({ ok: true, item: creado }, { status: 201 });
  } catch (error) {
    console.error('POST /api/inventario', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar en el inventario.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'inventario' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 40);
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }

    const existente = await prisma.itemStock.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'El artículo de inventario no existe.' },
        { status: 404 }
      );
    }

    const datos: Record<string, unknown> = {};
    if (body.nombre !== undefined) datos.nombre = recortar(body.nombre, 160);
    if (body.categoria !== undefined) datos.categoria = recortar(body.categoria, 60);
    if (body.stockMinimo !== undefined) {
      datos.stockMinimo = Math.max(0, Math.trunc(Number(body.stockMinimo)) || 0);
    }
    if (body.unidad !== undefined) {
      const unidad = recortar(body.unidad, 16);
      if (UNIDADES_VALIDAS.includes(unidad as (typeof UNIDADES_VALIDAS)[number])) {
        datos.unidad = unidad;
      }
    }
    if (body.precioUnitario !== undefined) {
      const precio = Number(body.precioUnitario);
      datos.precioUnitario = Number.isFinite(precio) && precio >= 0 ? precio : null;
    }
    if (body.proveedor !== undefined) datos.proveedor = recortar(body.proveedor, 160) || null;
    if (body.loteActual !== undefined) datos.loteActual = recortar(body.loteActual, 60) || null;
    if (body.fechaCaducidad !== undefined) {
      datos.fechaCaducidad = body.fechaCaducidad
        ? new Date(String(body.fechaCaducidad))
        : null;
    }

    const actualizado = await prisma.itemStock.update({ where: { id }, data: datos });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'INVENTARIO_ACTUALIZADO',
      entidad: 'ItemStock',
      entidadId: id,
      detalle: `${actualizado.referencia} · ${actualizado.nombre}`,
    });

    return NextResponse.json({ ok: true, item: actualizado });
  } catch (error) {
    console.error('PATCH /api/inventario', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el artículo.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'inventario' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }

    const existente = await prisma.itemStock.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'El artículo de inventario no existe.' },
        { status: 404 }
      );
    }

    // Los catálogos pueden referenciar el artículo en su lista de
    // materiales (JSON); borrarlo rompería esas referencias silenciosamente.
    // Solo se permite borrar si no tiene movimientos.
    const nMovimientos = await prisma.movimientoStock.count({ where: { itemStockId: id } });
    if (nMovimientos > 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'El artículo tiene movimientos registrados y no se puede borrar (trazabilidad). Registra un ajuste a 0 si quieres dejarlo sin stock.',
        },
        { status: 400 }
      );
    }

    await prisma.itemStock.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'INVENTARIO_ACTUALIZADO',
      entidad: 'ItemStock',
      entidadId: id,
      detalle: `Artículo ELIMINADO: ${existente.referencia} · ${existente.nombre}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/inventario', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo eliminar el artículo.' },
      { status: 500 }
    );
  }
}
