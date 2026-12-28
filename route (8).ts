import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { comoJson } from '@/lib/consentimientos';
import {
  MAX_DESCRIPCION_CONSENTIMIENTO,
  MAX_NOMBRE_CONSENTIMIENTO,
  MAX_TEXTO_CONSENTIMIENTO,
  esEstadoConsentimiento,
  normalizarClinicas,
  normalizarTratamientos,
  recortar,
  transicionEstadoValida,
} from '@/lib/consentimientosBd';

/**
 * UN CONSENTIMIENTO ADAPTADO de la BD común de la empresa.
 *
 * - GET → detalle (sin los bytes del archivo) + HISTORIAL: todas las
 *   versiones de la misma cadena (mismo nombre; la BD es global).
 * - PATCH → edición controlada:
 *   · nombre → renombra la CADENA completa (todas las versiones);
 *     no puede colisionar con otra cadena existente.
 *   · textoAdaptado / descripcion → en cualquier estado (se re-audita).
 *   · tratamientosIds → el selector de enlace por tratamiento.
 *   · clinicasIds → los TICKS por clínica (en cuáles sirve esta versión).
 *   · estado → solo transiciones válidas (BORRADOR→VIGENTE→ARCHIVADO...);
 *     al publicar una versión, la anterior VIGENTE de la cadena pasa a
 *     ARCHIVADO automáticamente (solo puede haber una vigente).
 * - DELETE → borra el consentimiento ENTERO: todas las versiones de la
 *   misma cadena (el listado agrupa por nombre) y el archivo original
 *   subido. Se registra en auditoría y no hay deshacer.
 */

const SELECT_DOCUMENTO = {
  id: true,
  nombre: true,
  descripcion: true,
  version: true,
  estado: true,
  archivoNombre: true,
  archivoTipo: true,
  textoOriginal: true,
  textoAdaptado: true,
  cambiosIdentidad: true,
  tratamientos: true,
  clinicas: true,
  adaptadoPorId: true,
  adaptadoAt: true,
  vinculoPreparado: true,
  createdAt: true,
  updatedAt: true,
  adaptadoPor: { select: { id: true, nombre: true, apellidos: true } },
} as const;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id },
      select: SELECT_DOCUMENTO,
    });
    if (!documento) {
      return NextResponse.json(
        { ok: false, error: 'Ese consentimiento no existe.' },
        { status: 404 }
      );
    }

    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'consentimientos',
    });
    if (!auth.ok) return auth.respuesta;

    const historial = await prisma.consentimientoClinico.findMany({
      where: { nombre: documento.nombre },
      select: {
        id: true,
        version: true,
        estado: true,
        adaptadoAt: true,
        createdAt: true,
        adaptadoPor: { select: { nombre: true, apellidos: true } },
      },
      orderBy: { version: 'desc' },
    });

    return NextResponse.json({ ok: true, documento, historial });
  } catch (error) {
    console.error('GET /api/consentimientos/bd/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar el consentimiento.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id },
      select: { id: true, nombre: true, estado: true, version: true },
    });
    if (!documento) {
      return NextResponse.json(
        { ok: false, error: 'Ese consentimiento no existe.' },
        { status: 404 }
      );
    }

    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'consentimientos',
    });
    if (!auth.ok) return auth.respuesta;

    const body = (await req.json()) as Record<string, unknown>;
    const datos: Prisma.ConsentimientoClinicoUpdateInput = {};
    const detalleCambios: string[] = [];

    // --- Nombre de la CADENA: renombra TODAS las versiones del mismo
    // consentimiento (la agrupación del listado es por nombre).
    let renombrado: { desde: string; a: string } | null = null;
    if ('nombre' in body) {
      const nuevoNombre = recortar(body.nombre, MAX_NOMBRE_CONSENTIMIENTO).trim();
      if (!nuevoNombre) {
        return NextResponse.json(
          { ok: false, error: 'El nombre del consentimiento no puede quedar vacío.' },
          { status: 400 }
        );
      }
      if (nuevoNombre !== documento.nombre) {
        const colision = await prisma.consentimientoClinico.findFirst({
          where: { nombre: nuevoNombre, id: { not: documento.id } },
          select: { id: true },
        });
        if (colision) {
          return NextResponse.json(
            {
              ok: false,
              error: `Ya existe otro consentimiento llamado «${nuevoNombre}»: los nombres no pueden repetirse.`,
            },
            { status: 409 }
          );
        }
        renombrado = { desde: documento.nombre, a: nuevoNombre };
        detalleCambios.push(`nombre «${documento.nombre}» → «${nuevoNombre}»`);
      }
    }

    // --- Texto adaptado (la vista previa editable).
    if ('textoAdaptado' in body) {
      const textoAdaptado =
        typeof body.textoAdaptado === 'string'
          ? body.textoAdaptado.slice(0, MAX_TEXTO_CONSENTIMIENTO)
          : '';
      if (!textoAdaptado.trim()) {
        return NextResponse.json(
          { ok: false, error: 'El texto adaptado no puede quedar vacío.' },
          { status: 400 }
        );
      }
      datos.textoAdaptado = textoAdaptado;
      // El texto lo adapta quien lo edita: trazabilidad al día.
      datos.adaptadoPor = { connect: { id: auth.sesion.usuarioId } };
      datos.adaptadoAt = new Date();
      detalleCambios.push('texto adaptado');
    }

    // --- Descripción.
    if ('descripcion' in body) {
      datos.descripcion = recortar(body.descripcion, MAX_DESCRIPCION_CONSENTIMIENTO) || null;
      detalleCambios.push('descripción');
    }

    // --- Selector de enlace por tratamiento.
    if ('tratamientosIds' in body) {
      const catalogo = await prisma.prestacionCatalogo.findMany({
        where: { activo: true },
        select: { id: true, codigo: true, nombre: true },
      });
      const norm = normalizarTratamientos(body.tratamientosIds, catalogo);
      if (!norm.ok) {
        return NextResponse.json({ ok: false, error: norm.error }, { status: 400 });
      }
      datos.tratamientos = norm.tratamientos.length ? comoJson(norm.tratamientos) : comoJson([]);
      detalleCambios.push(
        `${norm.tratamientos.length} tratamiento(s) enlazado(s)`
      );
    }

    // --- TICKS por clínica (en qué clínicas de la empresa sirve).
    if ('clinicasIds' in body) {
      const clinicasEmpresa = await prisma.clinica.findMany({
        select: { id: true, codigo: true, nombre: true },
        orderBy: { nombre: 'asc' },
      });
      const norm = normalizarClinicas(body.clinicasIds, clinicasEmpresa);
      if (!norm.ok) {
        return NextResponse.json({ ok: false, error: norm.error }, { status: 400 });
      }
      datos.clinicas = norm.clinicas.length ? comoJson(norm.clinicas) : comoJson([]);
      detalleCambios.push(
        `sirve en ${norm.clinicas.length} clínica(s): ${
          norm.clinicas.map((c) => c.codigo || c.nombre).join(', ') || 'ninguna'
        }`
      );
    }

    // --- Cambio de estado (transiciones válidas + una sola VIGENTE por cadena).
    if ('estado' in body) {
      const nuevoEstado = body.estado;
      if (!esEstadoConsentimiento(nuevoEstado)) {
        return NextResponse.json(
          { ok: false, error: 'Estado no válido (BORRADOR, VIGENTE o ARCHIVADO).' },
          { status: 400 }
        );
      }
      if (!transicionEstadoValida(documento.estado, nuevoEstado)) {
        return NextResponse.json(
          {
            ok: false,
            error: `No se puede pasar de ${documento.estado} a ${nuevoEstado}.`,
          },
          { status: 400 }
        );
      }
      if (nuevoEstado === 'VIGENTE') {
        const textoActual =
          'textoAdaptado' in body
            ? String(body.textoAdaptado || '')
            : await prisma.consentimientoClinico
                .findUnique({ where: { id }, select: { textoAdaptado: true } })
                .then((d) => d?.textoAdaptado || '');
        if (!textoActual.trim()) {
          return NextResponse.json(
            { ok: false, error: 'Un consentimiento VIGENTE necesita su texto adaptado.' },
            { status: 400 }
          );
        }
      }
      datos.estado = nuevoEstado;
      detalleCambios.push(`estado ${documento.estado} → ${nuevoEstado}`);
    }

    if (detalleCambios.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Nada que actualizar (texto, descripción, tratamientos, clínicas o estado).',
        },
        { status: 400 }
      );
    }

    const actualizado = await prisma.$transaction(async (tx) => {
      // El renombrado va primero y arrastra a toda la cadena: las queries
      // siguientes deben usar ya el nombre NUEVO.
      if (renombrado) {
        await tx.consentimientoClinico.updateMany({
          where: { nombre: renombrado.desde },
          data: { nombre: renombrado.a },
        });
      }
      const nombreCadena = renombrado ? renombrado.a : documento.nombre;
      if (datos.estado === 'VIGENTE') {
        // Solo puede haber UNA versión VIGENTE por cadena: las anteriores
        // del mismo nombre pasan a ARCHIVADO.
        await tx.consentimientoClinico.updateMany({
          where: {
            nombre: nombreCadena,
            estado: 'VIGENTE',
            id: { not: documento.id },
          },
          data: { estado: 'ARCHIVADO' },
        });
      }
      return tx.consentimientoClinico.update({
        where: { id: documento.id },
        data: datos,
        select: SELECT_DOCUMENTO,
      });
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_ACTUALIZADO',
      entidad: 'ConsentimientoClinico',
      entidadId: documento.id,
      detalle: `«${documento.nombre}» v${documento.version}: ${detalleCambios.join('; ')}.`,
    });

    return NextResponse.json({ ok: true, documento: actualizado });
  } catch (error) {
    console.error('PATCH /api/consentimientos/bd/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el consentimiento.' },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------
// DELETE · borrar el consentimiento ENTERO (toda la cadena de versiones)
// ---------------------------------------------------------------------
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id },
      select: { id: true, nombre: true, version: true, estado: true },
    });
    if (!documento) {
      return NextResponse.json(
        { ok: false, error: 'Ese consentimiento no existe.' },
        { status: 404 }
      );
    }

    const auth = await autorizarPeticionApi(req, {
      seccionRequerida: 'consentimientos',
    });
    if (!auth.ok) return auth.respuesta;

    // El listado agrupa por nombre: se borra la cadena COMPLETA (todas
    // sus versiones y el archivo original subido). No hay deshacer.
    const versiones = await prisma.consentimientoClinico.findMany({
      where: { nombre: documento.nombre },
      select: { version: true, estado: true },
      orderBy: { version: 'asc' },
    });

    const borradas = await prisma.$transaction(async (tx) => {
      const res = await tx.consentimientoClinico.deleteMany({
        where: { nombre: documento.nombre },
      });
      return res.count;
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_ELIMINADO',
      entidad: 'ConsentimientoClinico',
      entidadId: documento.id,
      detalle:
        `«${documento.nombre}» borrado con TODAS sus versiones (${borradas}): ` +
        `${versiones.map((v) => `v${v.version} ${v.estado}`).join(', ')}.`,
    });

    return NextResponse.json({ ok: true, borradas });
  } catch (error) {
    console.error('DELETE /api/consentimientos/bd/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo borrar el consentimiento.' },
      { status: 500 }
    );
  }
}
