import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Festivos del calendario (nacionales y locales por clínica).
 * - GET  ?anio=2027 [&clinicaId=...]  o  ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD [&clinicaId=...]
 *        Sin clinicaId: todos los festivos del rango. Con clinicaId: los
 *        nacionales (clínica null) + los locales de esa clínica.
 *        Disponible para gestor y profesionales (la agenda los consulta).
 * - POST  { fecha, tipo, clinicaId?, nombre }  → solo gestor.
 * - DELETE ?id=  → solo gestor.
 */

interface FestivoRespuesta {
  id: string;
  fecha: string; // YYYY-MM-DD
  tipo: 'NACIONAL' | 'LOCAL';
  clinicaId: string | null;
  clinicaNombre: string | null;
  nombre: string;
}

function fechaISO(d: Date): string {
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${dia}`;
}

function parsearFecha(texto: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const d = new Date(`${texto}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, {});
  if (!auth.ok) return auth.respuesta;

  try {
    const params = req.nextUrl.searchParams;
    const anio = params.get('anio');
    const desde = params.get('desde');
    const hasta = params.get('hasta');
    const clinicaId = params.get('clinicaId')?.trim() || null;

    let inicio: Date | null = null;
    let fin: Date | null = null;

    if (anio && /^\d{4}$/.test(anio)) {
      const n = Number(anio);
      inicio = new Date(n, 0, 1);
      fin = new Date(n + 1, 0, 1);
    } else if (desde && hasta) {
      inicio = parsearFecha(desde);
      fin = parsearFecha(hasta);
      if (fin) fin.setDate(fin.getDate() + 1); // inclusive
    }

    const filtro: Record<string, unknown> = {};
    if (inicio) {
      filtro.fecha = fin ? { gte: inicio, lt: fin } : { gte: inicio, lt: new Date(inicio.getTime() + 86400000) };
    }

    if (clinicaId) {
      filtro.OR = [{ clinicaId: null }, { clinicaId }];
    }

    const filas = await prisma.festivo.findMany({
      where: filtro,
      orderBy: [{ fecha: 'asc' }],
      include: { clinica: { select: { nombre: true } } },
    });

    const festivos: FestivoRespuesta[] = filas.map((f) => ({
      id: f.id,
      fecha: fechaISO(f.fecha),
      tipo: f.tipo,
      clinicaId: f.clinicaId,
      clinicaNombre: f.clinica?.nombre ?? null,
      nombre: f.nombre,
    }));

    return NextResponse.json({ ok: true, festivos });
  } catch (error) {
    console.error('GET /api/festivos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar los festivos.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const fecha = typeof body.fecha === 'string' ? body.fecha.trim() : '';
    const tipo = body.tipo === 'LOCAL' ? 'LOCAL' : body.tipo === 'NACIONAL' ? 'NACIONAL' : null;
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim().slice(0, 80) : '';
    const clinicaIdTexto = typeof body.clinicaId === 'string' ? body.clinicaId.trim() : '';

    const fechaDate = parsearFecha(fecha);
    if (!fechaDate) {
      return NextResponse.json(
        { ok: false, error: 'Indica la fecha del festivo (YYYY-MM-DD).' },
        { status: 400 }
      );
    }
    if (!tipo) {
      return NextResponse.json(
        { ok: false, error: 'El tipo de festivo debe ser NACIONAL o LOCAL.' },
        { status: 400 }
      );
    }

    // Un festivo NACIONAL es de todas las clínicas: clinicaId siempre null.
    let clinicaId: string | null = null;
    if (tipo === 'LOCAL') {
      if (!clinicaIdTexto) {
        return NextResponse.json(
          { ok: false, error: 'Los festivos locales necesitan la clínica a la que aplican.' },
          { status: 400 }
        );
      }
      const clinica = await prisma.clinica.findUnique({ where: { id: clinicaIdTexto } });
      if (!clinica) {
        return NextResponse.json(
          { ok: false, error: 'La clínica indicada no existe.' },
          { status: 404 }
        );
      }
      clinicaId = clinica.id;
    }

    const duplicado = await prisma.festivo.findFirst({
      where: { fecha: fechaDate, tipo, clinicaId },
    });
    if (duplicado) {
      return NextResponse.json(
        {
          ok: false,
          error: `Ya existe un festivo ${tipo.toLowerCase()} el ${fecha}${
            clinicaId ? ' para esa clínica' : ''
          }.`,
        },
        { status: 409 }
      );
    }

    const creado = await prisma.festivo.create({
      data: { fecha: fechaDate, tipo, clinicaId, nombre },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'FESTIVO_CREADO',
      entidad: 'Festivo',
      entidadId: creado.id,
      detalle: `Festivo ${tipo.toLowerCase()} el ${fecha}${nombre ? ` (${nombre})` : ''}${
        clinicaId ? ' · clínica asignada' : ''
      }.`,
    });

    return NextResponse.json(
      { ok: true, festivo: { id: creado.id, fecha, tipo, clinicaId, nombre } },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/festivos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al crear el festivo.' },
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
        { ok: false, error: 'Falta el identificador del festivo.' },
        { status: 400 }
      );
    }

    const existente = await prisma.festivo.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'El festivo indicado no existe.' },
        { status: 404 }
      );
    }

    await prisma.festivo.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'FESTIVO_ELIMINADO',
      entidad: 'Festivo',
      entidadId: id,
      detalle: `Festivo ${existente.tipo.toLowerCase()} del ${fechaISO(existente.fecha)} eliminado.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/festivos error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al eliminar el festivo.' },
      { status: 500 }
    );
  }
}
