import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';
import { comoJson } from '@/lib/consentimientos';
import { recortar, type VinculoPreparado } from '@/lib/consentimientosBd';

/**
 * VÍNCULO PREPARADO para adjuntar el SNAPSHOT del consentimiento al
 * PACIENTE / CITA (trazabilidad del flujo de firma).
 *
 * - GET ?pacienteId= → citas próximas del paciente (para elegir a cuál se
 *   enlaza). Respeta la regla multiclínica de acceso a pacientes.
 * - POST { pacienteId, citaId? } → deja PREPARADO el vínculo en la versión
 *   VIGENTE del consentimiento: guarda quién lo preparó, cuándo y a qué
 *   paciente/cita se adjuntará el snapshot cuando el flujo de firma lo
 *   genere. No toca la ficha del paciente ni la agenda: el vínculo vive en
 *   el consentimiento (sección aislada).
 */

/** Formato español corto de fecha/hora para las citas del selector. */
function fechaEs(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id },
      select: { id: true },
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

    const pacienteId = (req.nextUrl.searchParams.get('pacienteId') || '').trim();
    if (!pacienteId) {
      return NextResponse.json({ ok: false, error: 'Indica el paciente.' }, { status: 400 });
    }
    if (!(await puedeAccederAPaciente(prisma, auth.sesion, pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre ese paciente.' },
        { status: 403 }
      );
    }

    const haceUnDia = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const citas = await prisma.cita.findMany({
      where: { pacienteId, fechaHoraInicio: { gte: haceUnDia } },
      select: {
        id: true,
        fechaHoraInicio: true,
        motivo: true,
        estado: true,
        clinica: { select: { nombre: true } },
      },
      orderBy: { fechaHoraInicio: 'asc' },
      take: 15,
    });

    return NextResponse.json({
      ok: true,
      citas: citas.map((c) => ({
        id: c.id,
        fecha: fechaEs(c.fechaHoraInicio),
        motivo: c.motivo,
        estado: c.estado,
        clinica: c.clinica?.nombre || '',
      })),
    });
  } catch (error) {
    console.error('GET /api/consentimientos/bd/[id]/vinculo error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudieron cargar las citas del paciente.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        version: true,
        estado: true,
        vinculoPreparado: true,
      },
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

    if (documento.estado !== 'VIGENTE') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Solo se puede preparar el vínculo sobre una versión VIGENTE: publícala primero.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const pacienteId = recortar(body.pacienteId, 60);
    const citaId = recortar(body.citaId, 60) || undefined;
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Indica el paciente al que se adjuntará el snapshot.' },
        { status: 400 }
      );
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre ese paciente.' },
        { status: 403 }
      );
    }
    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, nombre: true, apellidos: true, numHistoria: true },
    });
    if (!paciente) {
      return NextResponse.json({ ok: false, error: 'Ese paciente no existe.' }, { status: 404 });
    }

    let citaDescripcion = '';
    if (citaId) {
      const cita = await prisma.cita.findUnique({
        where: { id: citaId },
        select: { id: true, pacienteId: true, fechaHoraInicio: true, motivo: true },
      });
      if (!cita) {
        return NextResponse.json({ ok: false, error: 'Esa cita no existe.' }, { status: 404 });
      }
      if (cita.pacienteId !== pacienteId) {
        return NextResponse.json(
          { ok: false, error: 'La cita indicada no pertenece a ese paciente.' },
          { status: 400 }
        );
      }
      citaDescripcion = ` · cita del ${fechaEs(cita.fechaHoraInicio)}`;
    }

    const vinculo: VinculoPreparado = {
      pacienteId,
      ...(citaId ? { citaId } : {}),
      pacienteNombre: `${paciente.nombre} ${paciente.apellidos}`.trim(),
      preparadoPorId: auth.sesion.usuarioId,
      preparadoPorNombre: auth.sesion.nombre,
      preparadoAt: new Date().toISOString(),
      snapshotPendiente: true,
    };

    const actualizado = await prisma.consentimientoClinico.update({
      where: { id: documento.id },
      data: { vinculoPreparado: comoJson(vinculo) },
      select: { id: true, vinculoPreparado: true, estado: true },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_VINCULO_PREPARADO',
      entidad: 'ConsentimientoClinico',
      entidadId: documento.id,
      detalle: `«${documento.nombre}» v${documento.version}: snapshot listo para adjuntarse a ${vinculo.pacienteNombre}${
        paciente.numHistoria ? ` (${paciente.numHistoria})` : ''
      }${citaDescripcion}.`,
    });

    return NextResponse.json({ ok: true, documento: actualizado, vinculo });
  } catch (error) {
    console.error('POST /api/consentimientos/bd/[id]/vinculo error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo preparar el vínculo del snapshot.' },
      { status: 500 }
    );
  }
}
