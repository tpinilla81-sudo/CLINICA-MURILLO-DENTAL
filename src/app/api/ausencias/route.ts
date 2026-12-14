import { NextRequest, NextResponse } from 'next/server';
import { EstadoSolicitud, TipoAusencia } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Ausencias y vacaciones de los profesionales (Pilar 07) — la pantalla de
 * gestión vive en la sección Profesionales (una por tarjeta).
 *
 * - GET  ?usuarioId=... [&desde=YYYY-MM-DD&hasta=YYYY-MM-DD]
 *        Sin rango: ausencias vigentes o futuras (fechaFin >= hoy).
 *        Con rango: todo lo que SOLAPE la ventana (una ausencia que nace en
 *        diciembre y termina en enero se ve en los dos años del calendario).
 *        Disponible para cualquier usuario con sesión (la agenda lo consulta
 *        para avisar de quién está de vacaciones antes de intentar la cita).
 * - POST { usuarioId, tipo, fechaInicio, fechaFin, motivo? }  → solo gestor.
 *        Se registran como APROBADA: al ser el gestor quien las fija, bloquean
 *        la agenda de inmediato (con confirmación salvable al citar).
 * - PATCH { usuarioId, accion: 'PINTAR'|'BORRAR', fecha, tipo?, desde?, hasta? }
 *        → solo gestor. Edición A GOLPE DE CLIC del calendario del equipo:
 *        PINTAR une el día con los periodos contiguos del mismo tipo (arrastrar
 *        una semana deja UN solo registro) y BORRAR recorta el día (recortar
 *        un día intermedio divide el periodo en dos). Devuelve las ausencias
 *        del profesional dentro de la ventana indicada.
 * - DELETE ?id=  → solo gestor.
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function fechaISOLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Fecha a medianoche local a partir de YYYY-MM-DD (o ISO completa). */
function parsearFecha(valor: string, finDelDia = false): Date | null {
  if (!valor) return null;
  const d = new Date(valor.length <= 10 ? `${valor}T${finDelDia ? '23:59:59' : '00:00:00'}` : valor);
  if (Number.isNaN(d.getTime())) return null;
  return finDelDia ? d : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Suma N días naturales a una fecha (aritmética de calendario local). */
function sumarDias(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

const ETIQUETAS_TIPO: Record<string, string> = {
  VACACIONES: 'Vacaciones',
  BAJA_MEDICA: 'Baja médica',
  ASUNTO_PROPIO: 'Asunto propio',
  FORMACION: 'Formación',
};

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, {});
  if (!auth.ok) return auth.respuesta;

  try {
    const params = req.nextUrl.searchParams;
    const usuarioId = params.get('usuarioId')?.trim() || null;
    const desde = parsearFecha(params.get('desde') || '') || new Date();
    const hastaParam = params.get('hasta')?.trim() || '';
    const hasta = parsearFecha(hastaParam, true) || null;

    // Por defecto: vigentes o futuras (que terminen a partir de hoy).
    // Con ventana: solapamiento real [inicio <= finVentana, fin >= inicioVentana]
    // (así los periodos que cruzan el cambio de año se ven en ambos años).
    const filtro: Record<string, unknown> = hasta
      ? { AND: [{ fechaInicio: { lte: hasta } }, { fechaFin: { gte: desde } }] }
      : { fechaFin: { gte: desde } };
    if (usuarioId) filtro.usuarioId = usuarioId;

    const filas = await prisma.ausenciaPersonal.findMany({
      where: filtro,
      orderBy: [{ fechaInicio: 'asc' }],
      take: 400,
      include: { usuario: { select: { id: true, nombre: true, apellidos: true } } },
    });

    const ausencias = filas.map((a) => ({
      id: a.id,
      usuarioId: a.usuarioId,
      usuarioNombre: a.usuario
        ? `${a.usuario.nombre} ${a.usuario.apellidos}`.trim()
        : '—',
      tipo: a.tipo,
      tipoEtiqueta: ETIQUETAS_TIPO[a.tipo] || a.tipo,
      fechaInicio: fechaISOLocal(a.fechaInicio),
      fechaFin: fechaISOLocal(a.fechaFin),
      estado: a.estado,
      motivo: a.motivo,
    }));

    return NextResponse.json({ ok: true, ausencias });
  } catch (error) {
    console.error('GET /api/ausencias error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar las ausencias.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const usuarioId = recortar(body.usuarioId, 60);
    const tipoRaw = recortar(body.tipo, 30).toUpperCase();
    const tipo = Object.values(TipoAusencia).includes(tipoRaw as TipoAusencia)
      ? (tipoRaw as TipoAusencia)
      : TipoAusencia.VACACIONES;
    const fechaInicio = parsearFecha(recortar(body.fechaInicio, 30));
    const fechaFin = parsearFecha(recortar(body.fechaFin, 30), true);
    const motivo = recortar(body.motivo, 200) || null;

    if (!usuarioId || !fechaInicio || !fechaFin) {
      return NextResponse.json(
        { ok: false, error: 'Indica el profesional y las fechas de inicio y fin.' },
        { status: 400 }
      );
    }
    if (fechaFin < fechaInicio) {
      return NextResponse.json(
        { ok: false, error: 'La fecha de fin no puede ser anterior a la de inicio.' },
        { status: 400 }
      );
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, apellidos: true, activo: true },
    });
    if (!usuario) {
      return NextResponse.json(
        { ok: false, error: 'El profesional indicado no existe.' },
        { status: 404 }
      );
    }

    const creado = await prisma.ausenciaPersonal.create({
      data: {
        usuarioId,
        tipo,
        fechaInicio,
        fechaFin,
        estado: EstadoSolicitud.APROBADA,
        motivo,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'AUSENCIA_CREADA',
      entidad: 'AusenciaPersonal',
      entidadId: creado.id,
      detalle: `${ETIQUETAS_TIPO[tipo] || tipo} de ${usuario.nombre} del ${fechaISOLocal(fechaInicio)} al ${fechaISOLocal(fechaFin)}.`,
    });

    return NextResponse.json(
      {
        ok: true,
        ausencia: {
          id: creado.id,
          usuarioId,
          tipo,
          fechaInicio: fechaISOLocal(fechaInicio),
          fechaFin: fechaISOLocal(fechaFin),
          estado: creado.estado,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/ausencias error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al registrar la ausencia.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const usuarioId = recortar(body.usuarioId, 60);
    const accion = recortar(body.accion, 20).toUpperCase();
    const fecha = parsearFecha(recortar(body.fecha, 30) || '');
    const tipoRaw = recortar(body.tipo, 30).toUpperCase();
    const tipo = Object.values(TipoAusencia).includes(tipoRaw as TipoAusencia)
      ? (tipoRaw as TipoAusencia)
      : null;

    if (!usuarioId || !fecha || (accion !== 'PINTAR' && accion !== 'BORRAR')) {
      return NextResponse.json(
        { ok: false, error: 'Faltan datos para editar el calendario (profesional, día y acción).' },
        { status: 400 }
      );
    }
    if (accion === 'PINTAR' && !tipo) {
      return NextResponse.json(
        { ok: false, error: 'Indica el tipo de ausencia a pintar.' },
        { status: 400 }
      );
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, activo: true },
    });
    if (!usuario) {
      return NextResponse.json(
        { ok: false, error: 'El profesional indicado no existe.' },
        { status: 404 }
      );
    }

    const diaAntes = sumarDias(fecha, -1);
    const diaDespues = sumarDias(fecha, 1);

    if (accion === 'PINTAR') {
      // Periodos del mismo tipo que tocan o cruzan el día (para fusionarlos).
      const vecinas = await prisma.ausenciaPersonal.findMany({
        where: {
          usuarioId,
          tipo: tipo!,
          fechaInicio: { lte: diaDespues },
          fechaFin: { gte: diaAntes },
        },
        orderBy: [{ fechaInicio: 'asc' }],
      });

      if (!vecinas.some((v) => v.fechaInicio <= fecha && v.fechaFin >= fecha)) {
        const inicio = vecinas.length
          ? (fecha < vecinas[0].fechaInicio ? fecha : vecinas[0].fechaInicio)
          : fecha;
        const ultimo = vecinas[vecinas.length - 1];
        const fin = vecinas.length && ultimo.fechaFin > fecha ? ultimo.fechaFin : fecha;
        const motivoPrevio = vecinas.find((v) => v.motivo)?.motivo || null;

        const operaciones = [
          prisma.ausenciaPersonal.create({
            data: {
              usuarioId,
              tipo: tipo!,
              fechaInicio: inicio,
              fechaFin: fin,
              estado: EstadoSolicitud.APROBADA,
              motivo: motivoPrevio,
            },
          }),
          ...vecinas.map((v) => prisma.ausenciaPersonal.delete({ where: { id: v.id } })),
        ];
        await prisma.$transaction(operaciones);

        await registrarEventoAuditoria(prisma, {
          usuarioId: auth.sesion.usuarioId,
          accion: 'AUSENCIA_CREADA',
          entidad: 'AusenciaPersonal',
          entidadId: usuarioId,
          detalle: `${ETIQUETAS_TIPO[tipo!] || tipo!} de ${usuario.nombre} marcada a golpe de clic el ${fechaISOLocal(fecha)}.`,
        });
      }
    } else {
      // BORRAR: recorta el día de todos los periodos indicados (o de todos los
      // tipos si no se indica). Recortar un día intermedio divide el periodo.
      const cubren = await prisma.ausenciaPersonal.findMany({
        where: {
          usuarioId,
          ...(tipo ? { tipo } : {}),
          fechaInicio: { lte: fecha },
          fechaFin: { gte: fecha },
        },
        orderBy: [{ fechaInicio: 'asc' }],
      });

      for (const a of cubren) {
        const tocaInicio = a.fechaInicio.getTime() === fecha.getTime();
        const tocaFin = a.fechaFin.getTime() === fecha.getTime();
        if (tocaInicio && tocaFin) {
          await prisma.ausenciaPersonal.delete({ where: { id: a.id } });
        } else if (tocaInicio) {
          await prisma.ausenciaPersonal.update({
            where: { id: a.id },
            data: { fechaInicio: diaDespues },
          });
        } else if (tocaFin) {
          await prisma.ausenciaPersonal.update({
            where: { id: a.id },
            data: { fechaFin: diaAntes },
          });
        } else {
          await prisma.ausenciaPersonal.update({
            where: { id: a.id },
            data: { fechaFin: diaAntes },
          });
          await prisma.ausenciaPersonal.create({
            data: {
              usuarioId,
              tipo: a.tipo,
              fechaInicio: diaDespues,
              fechaFin: a.fechaFin,
              estado: a.estado,
              motivo: a.motivo,
            },
          });
        }

        await registrarEventoAuditoria(prisma, {
          usuarioId: auth.sesion.usuarioId,
          accion: 'AUSENCIA_ELIMINADA',
          entidad: 'AusenciaPersonal',
          entidadId: a.id,
          detalle: `${ETIQUETAS_TIPO[a.tipo] || a.tipo} de ${usuario.nombre}: día ${fechaISOLocal(fecha)} retirado del calendario.`,
        });
      }
    }

    // Respuesta: todas las ausencias del profesional dentro de la ventana que
    // el cliente está mirando (por defecto el año del día editado), para que
    // el calendario concilie exactamente lo que hay en base de datos.
    const desde =
      parsearFecha(recortar(body.desde, 30) || '') || new Date(fecha.getFullYear(), 0, 1);
    const hasta =
      parsearFecha(recortar(body.hasta, 30) || '', true) ||
      new Date(fecha.getFullYear(), 11, 31, 23, 59, 59);

    const filas = await prisma.ausenciaPersonal.findMany({
      where: {
        usuarioId,
        fechaInicio: { lte: hasta },
        fechaFin: { gte: desde },
      },
      orderBy: [{ fechaInicio: 'asc' }],
      take: 400,
      include: { usuario: { select: { id: true, nombre: true, apellidos: true } } },
    });

    return NextResponse.json({
      ok: true,
      ausencias: filas.map((a) => ({
        id: a.id,
        usuarioId: a.usuarioId,
        usuarioNombre: a.usuario
          ? `${a.usuario.nombre} ${a.usuario.apellidos}`.trim()
          : '—',
        tipo: a.tipo,
        tipoEtiqueta: ETIQUETAS_TIPO[a.tipo] || a.tipo,
        fechaInicio: fechaISOLocal(a.fechaInicio),
        fechaFin: fechaISOLocal(a.fechaFin),
        estado: a.estado,
        motivo: a.motivo,
      })),
    });
  } catch (error) {
    console.error('PATCH /api/ausencias error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el calendario de ausencias.' },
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
        { ok: false, error: 'Falta el identificador de la ausencia.' },
        { status: 400 }
      );
    }

    const existente = await prisma.ausenciaPersonal.findUnique({
      where: { id },
      include: { usuario: { select: { nombre: true } } },
    });
    if (!existente) {
      return NextResponse.json(
        { ok: false, error: 'La ausencia indicada no existe.' },
        { status: 404 }
      );
    }

    await prisma.ausenciaPersonal.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'AUSENCIA_ELIMINADA',
      entidad: 'AusenciaPersonal',
      entidadId: id,
      detalle: `${ETIQUETAS_TIPO[existente.tipo] || existente.tipo} de ${existente.usuario?.nombre || 'profesional'} del ${fechaISOLocal(existente.fechaInicio)} al ${fechaISOLocal(existente.fechaFin)} eliminada.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/ausencias error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al eliminar la ausencia.' },
      { status: 500 }
    );
  }
}
