import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';
import { recortar } from '@/lib/consentimientos';

/**
 * Gestión de una sesión de firma desde la ficha del paciente.
 *
 * - PATCH { accion: 'ANULAR' } → anula la tanda viva (el paciente se va sin
 *          firmar o recepción se equivocó). No afecta a lo ya firmado.
 * - PATCH { accion: 'OMITIR', itemId } → omite UN documento pendiente de la
 *          cola (p. ej. el paciente se niega a firmarlo): queda constancia de
 *          que se presentó y se omitió. Si no queda nada pendiente, la sesión
 *          pasa a COMPLETADA.
 */

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;
    const accion = recortar(body.accion, 20).toUpperCase();

    const sesion = await prisma.sesionConsentimiento.findUnique({
      where: { id },
      select: {
        id: true,
        estado: true,
        codigo: true,
        pacienteId: true,
        paciente: { select: { nombre: true, apellidos: true } },
        items: {
          orderBy: { orden: 'asc' },
          select: { id: true, orden: true, plantillaNombre: true, estado: true },
        },
      },
    });
    if (!sesion) {
      return NextResponse.json(
        { ok: false, error: 'La sesión de firma indicada no existe.' },
        { status: 404 }
      );
    }
    if (!(await puedeAccederAPaciente(prisma, auth.sesion, sesion.pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    if (accion === 'ANULAR') {
      if (
        sesion.estado === EstadoSesionConsentimiento.PENDIENTE ||
        sesion.estado === EstadoSesionConsentimiento.EN_CURSO
      ) {
        await prisma.sesionConsentimiento.update({
          where: { id },
          data: { estado: EstadoSesionConsentimiento.ANULADA },
        });
        await registrarEventoAuditoria(prisma, {
          usuarioId: auth.sesion.usuarioId,
          accion: 'CONSENT_SESION_ANULADA',
          entidad: 'SesionConsentimiento',
          entidadId: id,
          detalle: `Tanda ${sesion.codigo} de ${sesion.paciente.nombre} ${sesion.paciente.apellidos} anulada antes de terminar.`,
        });
      }
      return NextResponse.json({ ok: true, estado: 'ANULADA' });
    }

    if (accion === 'OMITIR') {
      const itemId = recortar(body.itemId, 60);
      const item = sesion.items.find((i) => i.id === itemId);
      if (!item) {
        return NextResponse.json(
          { ok: false, error: 'Ese documento no pertenece a la sesión.' },
          { status: 404 }
        );
      }
      if (item.estado !== 'PENDIENTE') {
        return NextResponse.json(
          { ok: false, error: 'El documento ya está firmado u omitido.' },
          { status: 409 }
        );
      }
      if (
        sesion.estado !== EstadoSesionConsentimiento.PENDIENTE &&
        sesion.estado !== EstadoSesionConsentimiento.EN_CURSO
      ) {
        return NextResponse.json(
          { ok: false, error: 'La sesión ya no está abierta.' },
          { status: 409 }
        );
      }

      const quedanPendientes = await prisma.$transaction(async (tx) => {
        await tx.sesionConsentimientoItem.update({
          where: { id: itemId },
          data: { estado: 'OMITIDO' },
        });
        const pendientes = await tx.sesionConsentimientoItem.count({
          where: { sesionId: id, estado: 'PENDIENTE' },
        });
        if (pendientes === 0) {
          await tx.sesionConsentimiento.update({
            where: { id },
            data: {
              estado: EstadoSesionConsentimiento.COMPLETADA,
              completadaAt: new Date(),
            },
          });
        } else {
          await tx.sesionConsentimiento.update({
            where: { id },
            data: { estado: EstadoSesionConsentimiento.EN_CURSO },
          });
        }
        return pendientes;
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'CONSENT_OMITIDO',
        entidad: 'ConsentimientoFirmado',
        entidadId: itemId,
        detalle: `«${item.plantillaNombre}» de ${sesion.paciente.nombre} ${sesion.paciente.apellidos} omitido en la tanda ${sesion.codigo}.`,
      });

      return NextResponse.json({
        ok: true,
        itemId,
        estado: 'OMITIDO',
        pendientes: quedanPendientes,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'Acción no reconocida (ANULAR u OMITIR).' },
      { status: 400 }
    );
  } catch (error) {
    console.error('PATCH /api/consentimientos/sesiones/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar la sesión de firma.' },
      { status: 500 }
    );
  }
}
