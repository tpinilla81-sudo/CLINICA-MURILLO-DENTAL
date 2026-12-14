import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Gabinetes (Sillon) de cada clínica — gestión desde la sección Clínicas:
 * - GET    ?clinicaId=                            → lista con nº de citas de cada uno.
 * - POST   { clinicaId, nombre?, tipo? }        → añade un gabinete a la clínica.
 * - PATCH  { id, nombre?, tipo? }                → renombra / cambia el tipo.
 * - DELETE ?id=                                  → quita el gabinete:
 *   si tiene citas se archiva (activo = false) para no perder el histórico;
 *   si no tiene citas se borra de verdad.
 * Solo el gestor puede tocar esto; la agenda refleja los cambios al recargar.
 */

function recortar(valor: unknown, max = 120): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

async function gabinetesDe(clinicaId: string) {
  const sillones = await prisma.sillon.findMany({
    where: { clinicaId, activo: true },
    orderBy: { nombre: 'asc' },
  });
  const citasPorSillon = await prisma.cita.groupBy({
    by: ['sillonId'],
    where: { clinicaId, sillonId: { in: sillones.map((s) => s.id) } },
    _count: { _all: true },
  });
  const mapa = new Map(citasPorSillon.map((c) => [c.sillonId, c._count._all]));
  return sillones.map((s) => ({
    id: s.id,
    nombre: s.nombre,
    tipo: s.tipo || undefined,
    citas: mapa.get(s.id) ?? 0,
  }));
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const clinicaId = req.nextUrl.searchParams.get('clinicaId')?.trim() || '';
    if (!clinicaId) {
      return NextResponse.json(
        { ok: false, error: 'Falta la clínica cuyos gabinetes se quieren ver.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, gabinetes: await gabinetesDe(clinicaId) });
  } catch (error) {
    console.error('GET /api/clinicas/gabinetes error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar los gabinetes.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const clinicaId = recortar(body.clinicaId, 60);
    if (!clinicaId) {
      return NextResponse.json(
        { ok: false, error: 'Falta la clínica a la que añadir el gabinete.' },
        { status: 400 }
      );
    }

    const clinica = await prisma.clinica.findUnique({
      where: { id: clinicaId },
      select: { id: true, nombre: true },
    });
    if (!clinica) {
      return NextResponse.json(
        { ok: false, error: 'La clínica indicada no existe.' },
        { status: 404 }
      );
    }

    // Nombre por defecto: «Gabinete N» con N = siguiente libre.
    let nombre = recortar(body.nombre, 80);
    if (!nombre) {
      const actuales = await prisma.sillon.findMany({
        where: { clinicaId, activo: true },
        select: { nombre: true },
      });
      let n = actuales.length + 1;
      const existentes = new Set(actuales.map((s) => s.nombre.toLowerCase()));
      while (existentes.has(`gabinete ${n}`.toLowerCase())) n++;
      nombre = `Gabinete ${n}`;
    }

    const creado = await prisma.sillon.create({
      data: { clinicaId, nombre, tipo: recortar(body.tipo, 60) || 'General' },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_ACTUALIZADA',
      entidad: 'Sillon',
      entidadId: creado.id,
      detalle: `Gabinete «${nombre}» añadido a la clínica «${clinica.nombre}».`,
    });

    return NextResponse.json(
      {
        ok: true,
        gabinete: { id: creado.id, nombre: creado.nombre },
        gabinetes: await gabinetesDe(clinicaId),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/clinicas/gabinetes error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo añadir el gabinete.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id, 60);
    const nombre = recortar(body.nombre, 80);
    const tipo = recortar(body.tipo, 60);

    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador del gabinete.' },
        { status: 400 }
      );
    }

    const existente = await prisma.sillon.findUnique({
      where: { id },
      include: { clinica: { select: { id: true, nombre: true } } },
    });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'El gabinete indicado no existe.' },
        { status: 404 }
      );
    }
    if (typeof body.nombre === 'string' && !nombre) {
      return NextResponse.json(
        { ok: false, error: 'El nombre del gabinete no puede estar vacío.' },
        { status: 400 }
      );
    }

    const datos: { nombre?: string; tipo?: string } = {};
    if (typeof body.nombre === 'string') datos.nombre = nombre;
    if (typeof body.tipo === 'string') datos.tipo = tipo || 'General';

    await prisma.sillon.update({ where: { id }, data: datos });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_ACTUALIZADA',
      entidad: 'Sillon',
      entidadId: id,
      detalle: `Gabinete «${existente.nombre}» de «${existente.clinica?.nombre ?? 'la clínica'}» renombrado a «${datos.nombre ?? existente.nombre}».`,
    });

    return NextResponse.json({
      ok: true,
      ...(existente.clinicaId ? { gabinetes: await gabinetesDe(existente.clinicaId) } : {}),
    });
  } catch (error) {
    console.error('PATCH /api/clinicas/gabinetes error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar el nombre del gabinete.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador del gabinete.' },
        { status: 400 }
      );
    }

    const existente = await prisma.sillon.findUnique({
      where: { id },
      include: { clinica: { select: { id: true, nombre: true } } },
    });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'El gabinete indicado no existe.' },
        { status: 404 }
      );
    }

    const citasRel = await prisma.cita.count({ where: { sillonId: id } });
    if (citasRel > 0) {
      // Tiene citas: se archiva (activo = false) para conservar el histórico;
      // desaparece de la clínica y de la agenda, pero las citas antiguas
      // siguen señalando a su gabinete.
      await prisma.sillon.update({ where: { id }, data: { activo: false } });
    } else {
      await prisma.sillon.delete({ where: { id } });
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_ACTUALIZADA',
      entidad: 'Sillon',
      entidadId: id,
      detalle: `Gabinete «${existente.nombre}» retirado de «${existente.clinica?.nombre ?? 'la clínica'}»${citasRel > 0 ? ` (archivado: ${citasRel} cita(s) en el histórico)` : ''}.`,
    });

    return NextResponse.json({
      ok: true,
      ...(existente.clinicaId ? { gabinetes: await gabinetesDe(existente.clinicaId) } : {}),
    });
  } catch (error) {
    console.error('DELETE /api/clinicas/gabinetes error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo quitar el gabinete.' },
      { status: 500 }
    );
  }
}
