import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * CATÁLOGO DE PRESTACIONES — todo lo que se hace en la clínica
 * (empastes, cirugías, endodoncia…), con precio, duración, sesiones y
 * los materiales que consume del inventario. De aquí se alimentan
 * presupuestos, procesos de tratamiento y facturación.
 */

const CATEGORIAS_VALIDAS = [
  'Empastes',
  'Higiene',
  'Cirugía',
  'Endodoncia',
  'Prótesis',
  'Implantes',
  'Ortodoncia',
  'Estética',
  'Radiología',
  'Urgencias',
  'Otros',
] as const;

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

interface MaterialInput {
  itemStockId?: string | null;
  nombre: string;
  cantidad: number;
  unidad?: string;
}

/** Normaliza la lista de materiales [{ itemStockId?, nombre, cantidad, unidad }]. */
function normalizarMateriales(raw: unknown): MaterialInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const m = item as Record<string, unknown>;
      const cantidad = Math.round(Number(m.cantidad ?? 0));
      return {
        itemStockId: typeof m.itemStockId === 'string' && m.itemStockId ? m.itemStockId : null,
        nombre: recortar(m.nombre, 120),
        cantidad: Number.isFinite(cantidad) ? Math.max(0, cantidad) : 0,
        unidad: recortar(m.unidad, 16) || 'ud',
      };
    })
    .filter((m) => m.nombre.length > 0 && m.cantidad > 0);
}

async function generarCodigoCatalogo(): Promise<string> {
  const total = await prisma.prestacionCatalogo.count();
  for (let intento = 0; intento < 100; intento++) {
    const candidato = `CAT-${String(total + 1 + intento).padStart(4, '0')}`;
    const existe = await prisma.prestacionCatalogo.findUnique({
      where: { codigo: candidato },
      select: { id: true },
    });
    if (!existe) return candidato;
  }
  return `CAT-${Date.now()}`;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'catalogo' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const soloActivos = searchParams.get('activos') === '1';
    const categoria = (searchParams.get('categoria') || '').trim();

    const prestaciones = await prisma.prestacionCatalogo.findMany({
      where: {
        ...(soloActivos ? { activo: true } : {}),
        ...(categoria && categoria !== 'ALL' ? { categoria } : {}),
      },
      orderBy: [{ categoria: 'asc' }, { nombre: 'asc' }],
    });

    return NextResponse.json({
      ok: true,
      categorias: CATEGORIAS_VALIDAS,
      prestaciones: prestaciones.map((p) => ({
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        categoria: p.categoria,
        descripcion: p.descripcion,
        precio: Number(p.precio),
        costeMateriales: Number(p.costeMateriales),
        duracionMinutos: p.duracionMinutos,
        sesionesEstimadas: p.sesionesEstimadas,
        requiereLab: p.requiereLab,
        materiales: Array.isArray(p.materiales) ? p.materiales : [],
        notasInternas: p.notasInternas,
        activo: p.activo,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
    });
  } catch (error) {
    console.error('GET /api/catalogo', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar el catálogo.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'catalogo' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nombre = recortar(body.nombre, 160);
    const categoria = recortar(body.categoria, 40);
    const precio = Number(body.precio);

    if (!nombre) {
      return NextResponse.json(
        { ok: false, error: 'El nombre de la prestación es obligatorio.' },
        { status: 400 }
      );
    }
    if (!CATEGORIAS_VALIDAS.includes(categoria as (typeof CATEGORIAS_VALIDAS)[number])) {
      return NextResponse.json(
        { ok: false, error: `La categoría debe ser una de: ${CATEGORIAS_VALIDAS.join(', ')}.` },
        { status: 400 }
      );
    }
    if (!Number.isFinite(precio) || precio < 0) {
      return NextResponse.json(
        { ok: false, error: 'El precio debe ser un número igual o mayor que 0.' },
        { status: 400 }
      );
    }

    const codigo = recortar(body.codigo, 24) || (await generarCodigoCatalogo());
    const codigoOcupado = await prisma.prestacionCatalogo.findUnique({
      where: { codigo },
      select: { id: true },
    });
    if (codigoOcupado) {
      return NextResponse.json(
        { ok: false, error: `Ya existe una prestación con el código ${codigo}.` },
        { status: 400 }
      );
    }

    const materiales = normalizarMateriales(body.materiales);
    const costeMateriales =
      body.costeMateriales !== undefined && body.costeMateriales !== null
        ? Number(body.costeMateriales)
        : null;

    const creada = await prisma.prestacionCatalogo.create({
      data: {
        codigo,
        nombre,
        categoria,
        descripcion: recortar(body.descripcion, 600) || null,
        precio,
        costeMateriales:
          costeMateriales !== null && Number.isFinite(costeMateriales)
            ? Math.max(0, costeMateriales)
            : 0,
        duracionMinutos: Math.max(5, Math.floor(Number(body.duracionMinutos ?? 30)) || 30),
        sesionesEstimadas: Math.max(1, Math.floor(Number(body.sesionesEstimadas ?? 1)) || 1),
        requiereLab: body.requiereLab === true,
        materiales: materiales as unknown as Prisma.InputJsonValue,
        notasInternas: recortar(body.notasInternas, 600) || null,
        activo: body.activo === false ? false : true,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CATALOGO_CREADO',
      entidad: 'PrestacionCatalogo',
      entidadId: creada.id,
      detalle: `${creada.codigo} · ${creada.nombre} (${creada.categoria}) — ${Number(creada.precio).toFixed(2)} €`,
    });

    return NextResponse.json({ ok: true, prestacion: creada }, { status: 201 });
  } catch (error) {
    console.error('POST /api/catalogo', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo crear la prestación.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'catalogo' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 40);
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }

    const existente = await prisma.prestacionCatalogo.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'La prestación no existe.' },
        { status: 404 }
      );
    }

    const datos: Record<string, unknown> = {};
    if (body.nombre !== undefined) datos.nombre = recortar(body.nombre, 160);
    if (body.categoria !== undefined) {
      const categoria = recortar(body.categoria, 40);
      if (!CATEGORIAS_VALIDAS.includes(categoria as (typeof CATEGORIAS_VALIDAS)[number])) {
        return NextResponse.json({ ok: false, error: 'Categoría no válida.' }, { status: 400 });
      }
      datos.categoria = categoria;
    }
    if (body.descripcion !== undefined) datos.descripcion = recortar(body.descripcion, 600) || null;
    if (body.precio !== undefined) {
      const precio = Number(body.precio);
      if (!Number.isFinite(precio) || precio < 0) {
        return NextResponse.json(
          { ok: false, error: 'El precio debe ser un número igual o mayor que 0.' },
          { status: 400 }
        );
      }
      datos.precio = precio;
    }
    if (body.costeMateriales !== undefined) {
      const coste = Number(body.costeMateriales);
      datos.costeMateriales = Number.isFinite(coste) ? Math.max(0, coste) : 0;
    }
    if (body.duracionMinutos !== undefined) {
      datos.duracionMinutos = Math.max(5, Math.floor(Number(body.duracionMinutos)) || 30);
    }
    if (body.sesionesEstimadas !== undefined) {
      datos.sesionesEstimadas = Math.max(1, Math.floor(Number(body.sesionesEstimadas)) || 1);
    }
    if (body.requiereLab !== undefined) datos.requiereLab = body.requiereLab === true;
    if (body.materiales !== undefined) {
      datos.materiales = normalizarMateriales(body.materiales) as unknown as Prisma.InputJsonValue;
    }
    if (body.notasInternas !== undefined) {
      datos.notasInternas = recortar(body.notasInternas, 600) || null;
    }
    if (body.activo !== undefined) datos.activo = body.activo === true;

    const actualizada = await prisma.prestacionCatalogo.update({
      where: { id },
      data: datos,
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CATALOGO_ACTUALIZADO',
      entidad: 'PrestacionCatalogo',
      entidadId: id,
      detalle: `${actualizada.codigo} · ${actualizada.nombre}${
        body.activo !== undefined
          ? ` — ${actualizada.activo ? 'reactivada' : 'desactivada'}`
          : ''
      }`,
    });

    return NextResponse.json({ ok: true, prestacion: actualizada });
  } catch (error) {
    console.error('PATCH /api/catalogo', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar la prestación.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'catalogo' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }

    const existente = await prisma.prestacionCatalogo.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json({ ok: false, error: 'La prestación no existe.' }, { status: 404 });
    }

    // Borrado REAL del catálogo (pedir o desactivar es otra acción, con
    // PATCH { activo }). Es seguro: los items de proceso ya creados
    // guardan su propia copia (nombre, código y precio) y su relación
    // usa onDelete: SetNull, así que el historial de pacientes no se
    // toca; los consentimientos guardan un snapshot Json propio.
    await prisma.prestacionCatalogo.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CATALOGO_ELIMINADO',
      entidad: 'PrestacionCatalogo',
      entidadId: id,
      detalle: `${existente.codigo} · ${existente.nombre} (${existente.categoria}) — ${Number(
        existente.precio
      ).toFixed(2)} €`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/catalogo', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo eliminar la prestación.' },
      { status: 500 }
    );
  }
}
