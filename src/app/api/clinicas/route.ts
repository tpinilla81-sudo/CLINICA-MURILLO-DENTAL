import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { rangoResumido, validarHorarioSemanal } from '@/lib/horario';

/**
 * CRUD de clínicas. Antes las clínicas (con sus profesionales y gabinetes)
 * vivían en localStorage; ahora son filas de la tabla "Clinica" con sus
 * "Sillon" (gabinetes) y los profesionales derivados de
 * Usuario.clinicasPermitidas.
 */

function recortar(valor: unknown, max = 120): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

async function clinicasConDetalle() {
  const clinicas = await prisma.clinica.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      sillones: { where: { activo: true }, orderBy: { nombre: 'asc' } },
    },
  });

  const usuarios = await prisma.usuario.findMany({
    where: { activo: true },
    orderBy: { nombre: 'asc' },
  });

  return clinicas.map((cli) => {
    const profesionales = usuarios
      .filter(
        (u) =>
          u.rol !== 'GERENCIA' &&
          u.rol !== 'ADMIN' &&
          u.clinicasPermitidas.includes(cli.id)
      )
      .map((u) => ({
        id: u.id,
        nombre: `${u.nombre} ${u.apellidos}`.trim(),
        especialidad: u.especialidad || undefined,
        color: u.colorAgenda || undefined,
      }));

    return {
      id: cli.id,
      codigo: cli.codigo,
      nombre: cli.nombre,
      ciudad: cli.ciudad,
      direccion: cli.direccion,
      telefono: cli.telefono,
      activa: cli.activa,
      horaInicio: cli.horaInicio,
      horaFin: cli.horaFin,
      horarioSemanal: cli.horarioSemanal ?? null,
      profesionales,
      despachos: cli.sillones.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        tipo: s.tipo || undefined,
      })),
    };
  });
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'agenda' });
  if (!auth.ok) return auth.respuesta;

  try {
    let clinicas = await clinicasConDetalle();

    // Un profesional solo ve las clínicas que tiene asignadas.
    if (auth.sesion.rol === 'GESTOR') {
      clinicas = clinicas.filter((c) => c.activa !== false || true);
    } else {
      clinicas = clinicas.filter(
        (c) => auth.sesion.clinicasPermitidas.includes(c.id) && c.activa
      );
    }

    return NextResponse.json({ ok: true, clinicas });
  } catch (error) {
    console.error('GET /api/clinicas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar las clínicas.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nombre = recortar(body.nombre);
    if (!nombre) {
      return NextResponse.json(
        { ok: false, error: 'Introduce el nombre de la clínica para darla de alta.' },
        { status: 400 }
      );
    }

    const codigo =
      recortar(body.codigo).toUpperCase() ||
      nombre
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .toUpperCase()
        .slice(0, 4) ||
      'CLN';

    const horaInicio = Math.max(6, Math.min(22, Number(body.horaInicio) || 9));
    const horaFin = Math.max(horaInicio + 1, Math.min(23, Number(body.horaFin) || 20));

    // Horario semanal opcional en el alta (seguido o partido, 15 min).
    let horarioSemanal: Prisma.InputJsonValue | undefined;
    if (body.horarioSemanal !== undefined && body.horarioSemanal !== null) {
      const validado = validarHorarioSemanal(body.horarioSemanal);
      if (!validado.ok || !validado.valor) {
        return NextResponse.json(
          { ok: false, error: validado.error || 'Horario semanal no válido.' },
          { status: 400 }
        );
      }
      horarioSemanal = validado.valor as unknown as Prisma.InputJsonValue;
    }

    const creada = await prisma.clinica.create({
      data: {
        codigo,
        nombre,
        ciudad: recortar(body.ciudad),
        direccion: recortar(body.direccion),
        telefono: recortar(body.telefono),
        activa: true,
        horaInicio: horarioSemanal
          ? (rangoResumido(horarioSemanal)?.horaInicio ?? horaInicio)
          : horaInicio,
        horaFin: horarioSemanal ? (rangoResumido(horarioSemanal)?.horaFin ?? horaFin) : horaFin,
        ...(horarioSemanal ? { horarioSemanal } : {}),
        sillones: { create: [{ nombre: 'Gabinete 1', tipo: 'General' }] },
      },
      include: { sillones: true },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_CREADA',
      entidad: 'Clinica',
      entidadId: creada.id,
      detalle: `Clínica «${creada.nombre}» dada de alta.`,
    });

    return NextResponse.json(
      { ok: true, clinica: { id: creada.id } },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/clinicas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al dar de alta la clínica.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = recortar(body.id);
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador de la clínica.' },
        { status: 400 }
      );
    }

    const actual = await prisma.clinica.findUnique({ where: { id } });
    if (!actual) {
      return NextResponse.json(
        { ok: false, error: 'La clínica indicada no existe.' },
        { status: 404 }
      );
    }

    const datos: Prisma.ClinicaUpdateInput = {};
    if (typeof body.nombre === 'string' && body.nombre.trim()) {
      datos.nombre = body.nombre.trim();
    }
    if (typeof body.codigo === 'string' && body.codigo.trim()) {
      datos.codigo = body.codigo.trim().toUpperCase();
    }
    if (typeof body.ciudad === 'string') datos.ciudad = body.ciudad.trim();
    if (typeof body.direccion === 'string') datos.direccion = body.direccion.trim();
    if (typeof body.telefono === 'string') datos.telefono = body.telefono.trim();
    if (typeof body.activa === 'boolean') datos.activa = body.activa;
    if (Number.isFinite(Number(body.horaInicio))) {
      datos.horaInicio = Math.max(6, Math.min(22, Number(body.horaInicio)));
    }
    if (Number.isFinite(Number(body.horaFin))) {
      datos.horaFin = Math.max(
        (datos.horaInicio as number | undefined) ?? actual.horaInicio,
        Math.min(23, Number(body.horaFin))
      );
      if ((datos.horaFin as number) <= actual.horaInicio && !datos.horaInicio) {
        datos.horaFin = Math.max(actual.horaInicio + 1, datos.horaFin as number);
      }
    }

    // Horario semanal (seguido o partido, tramos de 15 minutos).
    if (body.horarioSemanal !== undefined) {
      if (body.horarioSemanal === null) {
        datos.horarioSemanal = Prisma.DbNull; // volver al rango simple horaInicio/horaFin
      } else {
        const validado = validarHorarioSemanal(body.horarioSemanal);
        if (!validado.ok || !validado.valor) {
          return NextResponse.json(
            { ok: false, error: validado.error || 'Horario semanal no válido.' },
            { status: 400 }
          );
        }
        datos.horarioSemanal = validado.valor as unknown as Prisma.InputJsonValue;
        // horaInicio/horaFin quedan como resumen coherente del horario semanal.
        const resumen = rangoResumido(validado.valor);
        if (resumen) {
          datos.horaInicio = Math.max(0, Math.min(23, resumen.horaInicio));
          datos.horaFin = Math.max(resumen.horaInicio + 1, Math.min(24, resumen.horaFin));
        }
      }
    }

    const actualizada = await prisma.clinica.update({ where: { id }, data: datos });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_ACTUALIZADA',
      entidad: 'Clinica',
      entidadId: id,
      detalle: `Clínica «${actualizada.nombre}» actualizada.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('PATCH /api/clinicas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al guardar los cambios de la clínica.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const id = new URL(req.url).searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador de la clínica.' },
        { status: 400 }
      );
    }

    const totalClinicas = await prisma.clinica.count();
    if (totalClinicas <= 1) {
      return NextResponse.json(
        { ok: false, error: 'Debe mantenerse al menos una clínica dada de alta.' },
        { status: 400 }
      );
    }

    const [pacientesRel, citasRel, stockRel] = await Promise.all([
      prisma.paciente.count({ where: { clinicaId: id } }),
      prisma.cita.count({ where: { clinicaId: id } }),
      prisma.itemStock.count({ where: { clinicaId: id } }),
    ]);

    if (pacientesRel > 0 || citasRel > 0 || stockRel > 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'La clínica tiene datos asociados (pacientes, citas o stock). Desactívala en lugar de eliminarla.',
        },
        { status: 409 }
      );
    }

    const eliminada = await prisma.clinica.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CLINICA_ELIMINADA',
      entidad: 'Clinica',
      entidadId: id,
      detalle: `Clínica «${eliminada.nombre}» eliminada.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/clinicas error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al eliminar la clínica.' },
      { status: 500 }
    );
  }
}
