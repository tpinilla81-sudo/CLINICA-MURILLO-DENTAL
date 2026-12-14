import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * PROCESO DE TRATAMIENTO (versión sencilla) — el plan clínico de un
 * paciente como lista de pasos, cada uno normalmente nacido del CATÁLOGO.
 * Flujo de cada paso: PENDIENTE → EN_CURSO → REALIZADO. Al marcar
 * REALIZADO se descuentan del INVENTARIO los materiales de la prestación
 * (cada descuento queda como movimiento SALIDA auditable).
 */

const ESTADOS_PROCESO = ['ACTIVO', 'PAUSADO', 'FINALIZADO', 'CANCELADO'] as const;
const ESTADOS_ITEM = ['PENDIENTE', 'EN_CURSO', 'REALIZADO'] as const;

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

interface MaterialPrestacion {
  itemStockId?: string | null;
  nombre: string;
  cantidad: number;
  unidad?: string;
}

interface ItemInput {
  prestacionCatalogoId?: string | null;
  nombre?: string;
  piezaDental?: number | null;
  precioUnitario?: number;
  notas?: string;
}

/**
 * Descuenta del inventario los materiales de una prestación. Devuelve
 * avisos (no bloquea la clínica: el tratamiento SÍ se realizó) para
 * artículos sin stock suficiente o sin referencia de inventario.
 */
async function consumirMateriales(
  prestacion: { codigo: string; nombre: string; materiales: unknown },
  procesoCodigo: string,
  usuarioId: string
): Promise<string[]> {
  const materiales = Array.isArray(prestacion.materiales)
    ? (prestacion.materiales as MaterialPrestacion[])
    : [];
  const avisos: string[] = [];

  for (const material of materiales) {
    if (!material.itemStockId) {
      avisos.push(`«${material.nombre}» no está enlazado al inventario: repón a mano.`);
      continue;
    }
    const item = await prisma.itemStock.findUnique({
      where: { id: material.itemStockId },
    });
    if (!item) {
      avisos.push(`El artículo de inventario de «${material.nombre}» ya no existe.`);
      continue;
    }
    const necesita = Math.max(1, Math.round(Number(material.cantidad) || 1));
    const descuento = Math.min(item.cantidadActual, necesita);
    if (descuento <= 0) {
      avisos.push(`Sin stock de ${item.nombre} (${item.referencia}): no se pudo descontar.`);
      continue;
    }
    await prisma.$transaction([
      prisma.itemStock.update({
        where: { id: item.id },
        data: { cantidadActual: item.cantidadActual - descuento },
      }),
      prisma.movimientoStock.create({
        data: {
          itemStockId: item.id,
          tipo: 'SALIDA',
          cantidad: -descuento,
          motivo: `Consumo en ${procesoCodigo}: ${prestacion.nombre}`,
          usuarioId,
        },
      }),
    ]);
    if (descuento < necesita) {
      avisos.push(
        `Stock insuficiente de ${item.nombre}: descontadas ${descuento} de ${necesita} ${material.unidad || item.unidad}(s).`
      );
    }
  }
  return avisos;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'proceso' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const pacienteId = (searchParams.get('pacienteId') || '').trim();
    const estado = (searchParams.get('estado') || '').trim().toUpperCase();

    const procesos = await prisma.procesoTratamiento.findMany({
      where: {
        ...(pacienteId ? { pacienteId } : {}),
        ...(estado && estado !== 'ALL' ? { estado } : {}),
      },
      include: {
        paciente: { select: { id: true, nombre: true, apellidos: true, numHistoria: true } },
        profesional: { select: { id: true, nombre: true, apellidos: true } },
        presupuesto: { select: { id: true, codigo: true } },
        items: { orderBy: { orden: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return NextResponse.json({
      ok: true,
      procesos: procesos.map((p) => {
        const total = p.items.length;
        const realizados = p.items.filter((i) => i.estado === 'REALIZADO').length;
        return {
          id: p.id,
          codigo: p.codigo,
          titulo: p.titulo,
          estado: p.estado,
          paciente: p.paciente,
          profesional: p.profesional,
          presupuesto: p.presupuesto,
          notas: p.notas,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          progreso: {
            total,
            realizados,
            pendientes: total - realizados,
            porcentaje: total === 0 ? 0 : Math.round((realizados / total) * 100),
          },
          items: p.items.map((i) => ({
            id: i.id,
            orden: i.orden,
            prestacionNombre: i.prestacionNombre,
            prestacionCodigo: i.prestacionCodigo,
            piezaDental: i.piezaDental,
            precioUnitario: Number(i.precioUnitario),
            estado: i.estado,
            fechaRealizacion: i.fechaRealizacion,
            notas: i.notas,
          })),
          totalEstimado: p.items.reduce((acc, i) => acc + Number(i.precioUnitario), 0),
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/proceso', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudieron cargar los procesos.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'proceso' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const pacienteId = recortar(body.pacienteId, 40);
    const titulo = recortar(body.titulo, 160);
    const presupuestoId = recortar(body.presupuestoId, 40) || null;
    const profesionalId = recortar(body.profesionalId, 40) || null;

    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Debes elegir el paciente del proceso.' },
        { status: 400 }
      );
      }
    if (!titulo) {
      return NextResponse.json(
        { ok: false, error: 'Ponle un título al proceso (p. ej. «Rehabilitación boca»).' },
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

    if (profesionalId) {
      const profesional = await prisma.usuario.findUnique({
        where: { id: profesionalId },
        select: { id: true },
      });
      if (!profesional) {
        return NextResponse.json(
          { ok: false, error: 'El profesional indicado no existe.' },
          { status: 404 }
        );
      }
    }

    if (presupuestoId) {
      const presupuesto = await prisma.presupuesto.findUnique({
        where: { id: presupuestoId },
        select: { id: true, pacienteId: true },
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
    }

    // ---- Construir los items: desde el CATÁLOGO, desde las líneas de un
    // presupuesto aceptado, o sueltos (texto libre). ----
    let itemsInput: ItemInput[] = [];
    if (Array.isArray(body.items)) {
      itemsInput = body.items as ItemInput[];
    } else if (presupuestoId) {
      const presupuesto = await prisma.presupuesto.findUnique({
        where: { id: presupuestoId },
        include: { lineas: true },
      });
      itemsInput = (presupuesto?.lineas ?? []).map((l) => ({
        nombre: l.concepto,
        piezaDental: l.piezaDental,
        precioUnitario: Number(l.precioUnitario),
      }));
    }

    if (itemsInput.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'El proceso necesita al menos una prestación (del catálogo o escrita).' },
        { status: 400 }
      );
    }

    const itemsFinales: {
      prestacionCatalogoId: string | null;
      prestacionNombre: string;
      prestacionCodigo: string | null;
      piezaDental: number | null;
      precioUnitario: number;
      orden: number;
      notas: string | null;
    }[] = [];

    for (const [indice, item] of itemsInput.entries()) {
      const prestacionId = recortar(item.prestacionCatalogoId, 40) || null;
      if (prestacionId) {
        const prestacion = await prisma.prestacionCatalogo.findUnique({
          where: { id: prestacionId },
        });
        if (!prestacion) {
          return NextResponse.json(
            { ok: false, error: `La prestación del catálogo (posición ${indice + 1}) no existe.` },
            { status: 404 }
          );
        }
        itemsFinales.push({
          prestacionCatalogoId: prestacion.id,
          prestacionNombre: prestacion.nombre,
          prestacionCodigo: prestacion.codigo,
          piezaDental:
            item.piezaDental === null || item.piezaDental === undefined
              ? null
              : Number(item.piezaDental),
          precioUnitario: Number(prestacion.precio),
          orden: indice + 1,
          notas: recortar(item.notas, 400) || null,
        });
      } else {
        const nombre = recortar(item.nombre, 160);
        if (!nombre) {
          return NextResponse.json(
            { ok: false, error: `La prestación ${indice + 1} necesita nombre o catálogo.` },
            { status: 400 }
          );
        }
        const precio = Number(item.precioUnitario ?? 0);
        itemsFinales.push({
          prestacionCatalogoId: null,
          prestacionNombre: nombre,
          prestacionCodigo: null,
          piezaDental:
            item.piezaDental === null || item.piezaDental === undefined
              ? null
              : Number(item.piezaDental),
          precioUnitario: Number.isFinite(precio) && precio >= 0 ? precio : 0,
          orden: indice + 1,
          notas: recortar(item.notas, 400) || null,
        });
      }
    }

    const anio = new Date().getFullYear();
    const total = await prisma.procesoTratamiento.count();
    let codigo = `PROC-${anio}-0001`;
    for (let intento = 0; intento < 100; intento++) {
      const candidato = `PROC-${anio}-${String(total + 1 + intento).padStart(4, '0')}`;
      const existe = await prisma.procesoTratamiento.findUnique({
        where: { codigo: candidato },
        select: { id: true },
      });
      if (!existe) {
        codigo = candidato;
        break;
      }
    }

    const creado = await prisma.procesoTratamiento.create({
      data: {
        codigo,
        pacienteId,
        presupuestoId,
        titulo,
        estado: 'ACTIVO',
        profesionalId,
        notas: recortar(body.notas, 600) || null,
        items: { create: itemsFinales },
      },
      include: { items: true, paciente: { select: { nombre: true, apellidos: true } } },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PROCESO_CREADO',
      entidad: 'ProcesoTratamiento',
      entidadId: creado.id,
      detalle: `${creado.codigo} · ${creado.titulo} — ${paciente.nombre} ${paciente.apellidos} (${creado.items.length} pasos)`,
    });

    return NextResponse.json({ ok: true, proceso: creado }, { status: 201 });
  } catch (error) {
    console.error('POST /api/proceso', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo crear el proceso.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'proceso' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const accion = recortar(body.accion, 20) || 'estado';

    // ---- Cambiar el estado de un ITEM (avance del tratamiento) ----
    if (accion === 'item') {
      const itemId = recortar(body.itemId, 40);
      const nuevoEstado = recortar(body.estado, 12).toUpperCase();
      if (!itemId) {
        return NextResponse.json(
          { ok: false, error: 'Falta el identificador del paso.' },
          { status: 400 }
        );
      }
      if (!ESTADOS_ITEM.includes(nuevoEstado as 'PENDIENTE')) {
        return NextResponse.json(
          { ok: false, error: 'El estado del paso debe ser PENDIENTE, EN_CURSO o REALIZADO.' },
          { status: 400 }
        );
      }

      const item = await prisma.itemProceso.findUnique({
        where: { id: itemId },
        include: { proceso: true, prestacion: true },
      });
      if (!item) {
        return NextResponse.json(
          { ok: false, error: 'El paso no existe.' },
          { status: 404 }
        );
      }
      if (item.proceso.estado === 'FINALIZADO' || item.proceso.estado === 'CANCELADO') {
        return NextResponse.json(
          {
            ok: false,
            error: `El proceso ${item.proceso.codigo} está ${item.proceso.estado}: no se pueden mover sus pasos.`,
          },
          { status: 400 }
        );
      }

      const datos: Record<string, unknown> = {
        estado: nuevoEstado,
        fechaRealizacion: nuevoEstado === 'REALIZADO' ? new Date() : null,
      };
      if (body.notas !== undefined) datos.notas = recortar(body.notas, 400) || null;

      const actualizado = await prisma.itemProceso.update({
        where: { id: itemId },
        data: datos,
      });

      // Al marcar REALIZADO se descuentan los materiales del inventario.
      const avisos: string[] = [];
      if (nuevoEstado === 'REALIZADO' && item.prestacion) {
        const avisosMateriales = await consumirMateriales(
          {
            codigo: item.prestacion.codigo,
            nombre: item.prestacion.nombre,
            materiales: item.prestacion.materiales,
          },
          item.proceso.codigo,
          auth.sesion.usuarioId
        );
        avisos.push(...avisosMateriales);
      }

      // Si todos los pasos están REALIZADOs, el proceso pasa a FINALIZADO.
      const items = await prisma.itemProceso.findMany({
        where: { procesoId: item.procesoId },
        select: { estado: true },
      });
      const todosRealizados =
        items.length > 0 && items.every((i) => i.estado === 'REALIZADO');
      if (todosRealizados && item.proceso.estado === 'ACTIVO') {
        await prisma.procesoTratamiento.update({
          where: { id: item.procesoId },
          data: { estado: 'FINALIZADO' },
        });
      }

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'PROCESO_ITEM_REALIZADO',
        entidad: 'ItemProceso',
        entidadId: itemId,
        detalle: `${item.proceso.codigo} · ${item.prestacionNombre} → ${nuevoEstado}${
          avisos.length > 0 ? ` (avisos: ${avisos.join(' / ')})` : ''
        }`,
      });

      return NextResponse.json({
        ok: true,
        item: actualizado,
        procesoFinalizado: todosRealizados,
        avisos,
      });
    }

    // ---- Cambiar el estado del PROCESO completo ----
    const id = recortar(body.id, 40);
    const estado = recortar(body.estado, 12).toUpperCase();
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el identificador.' }, { status: 400 });
    }
    if (!ESTADOS_PROCESO.includes(estado as 'ACTIVO')) {
      return NextResponse.json(
        { ok: false, error: 'El estado debe ser ACTIVO, PAUSADO, FINALIZADO o CANCELADO.' },
        { status: 400 }
      );
    }

    const existente = await prisma.procesoTratamiento.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json({ ok: false, error: 'El proceso no existe.' }, { status: 404 });
    }

    const datos: Record<string, unknown> = { estado };
    if (body.notas !== undefined) datos.notas = recortar(body.notas, 600) || null;

    const actualizado = await prisma.procesoTratamiento.update({ where: { id }, data: datos });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PROCESO_ESTADO',
      entidad: 'ProcesoTratamiento',
      entidadId: id,
      detalle: `${actualizado.codigo}: ${existente.estado} → ${estado}`,
    });

    return NextResponse.json({ ok: true, proceso: actualizado });
  } catch (error) {
    console.error('PATCH /api/proceso', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el proceso.' },
      { status: 500 }
    );
  }
}
