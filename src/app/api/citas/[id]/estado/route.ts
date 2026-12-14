import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Cambio de estado de una cita. La versión anterior NO verificaba quién
 * llamaba: cualquiera podía marcar citas como completadas o canceladas.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await autorizarPeticionApi(req, { seccionRequerida: 'agenda' });
    if (!auth.ok) return auth.respuesta;

    const { id } = await context.params;
    const citaId = String(id || '').trim();
    if (!citaId) {
      return NextResponse.json(
        { ok: false, error: 'Identificador de cita no válido.' },
        { status: 400 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const nuevoEstado = String(body?.estado || '').trim() as EstadoCita;
    if (!Object.values(EstadoCita).includes(nuevoEstado)) {
      return NextResponse.json(
        { ok: false, error: `Estado de cita no válido: ${nuevoEstado}` },
        { status: 400 }
      );
    }

    const citaActual = await prisma.cita.findUnique({
      where: { id: citaId },
      select: { id: true, clinicaId: true, estado: true, pacienteId: true, lineaPresupuestoId: true },
    });
    if (!citaActual) {
      return NextResponse.json(
        { ok: false, error: 'La cita indicada no existe.' },
        { status: 404 }
      );
    }
    if (
      auth.sesion.rol !== 'GESTOR' &&
      citaActual.clinicaId &&
      !auth.sesion.clinicasPermitidas.includes(citaActual.clinicaId)
    ) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre la clínica de esta cita.' },
        { status: 403 }
      );
    }

    const actualizada = await prisma.cita.update({
      where: { id: citaId },
      data: { estado: nuevoEstado },
      select: { id: true, estado: true },
    });

    // Flujo Agenda → Facturación: al completar una cita traspasada de un
    // presupuesto, su línea queda marcada como realizada.
    if (nuevoEstado === 'COMPLETADA' && citaActual.lineaPresupuestoId) {
      await prisma.lineaPresupuesto.updateMany({
        where: { id: citaActual.lineaPresupuestoId },
        data: { realizado: true },
      });
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CITA_ESTADO',
      entidad: 'Cita',
      entidadId: citaId,
      detalle: `Estado: ${citaActual.estado} → ${nuevoEstado}.`,
    });

    return NextResponse.json({ ok: true, cita: actualizada });
  } catch (error) {
    console.error('PATCH /api/citas/[id]/estado error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar el estado de la cita.' },
      { status: 500 }
    );
  }
}
