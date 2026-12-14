import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';

/**
 * Historial de consentimientos FIRMADOS de un paciente (la pestaña de la
 * ficha): plantilla, versión, fecha/hora de firma, quién firmó, hash SHA-256
 * del PDF guardado y nombre de archivo. SIN los bytes del PDF (la descarga
 * va por /api/consentimientos/firmados/[id]/pdf).
 */
export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const pacienteId = req.nextUrl.searchParams.get('pacienteId')?.trim() || '';
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Falta el paciente del historial.' },
        { status: 400 }
      );
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    const historial = await prisma.sesionConsentimientoItem.findMany({
      where: { pacienteId, estado: 'FIRMADO' },
      orderBy: { firmadoAt: 'desc' },
      take: 200,
      select: {
        id: true,
        plantillaNombre: true,
        plantillaVersion: true,
        firmadoAt: true,
        firmanteRol: true,
        firmanteNombre: true,
        pdfHash: true,
        pdfNombre: true,
        camposClinicos: true,
        patientData: true,
        sesion: { select: { codigo: true } },
      },
    });

    return NextResponse.json({ ok: true, historial });
  } catch (error) {
    console.error('GET /api/consentimientos/historial error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar el historial de consentimientos.' },
      { status: 500 }
    );
  }
}
