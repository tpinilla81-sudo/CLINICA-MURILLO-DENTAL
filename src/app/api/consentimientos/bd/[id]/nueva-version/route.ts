import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * NUEVA VERSIÓN de un consentimiento adaptado: clona la versión indicada
 * (archivo original, textos, tratamientos enlazados, TICKS de clínicas y
 * cambios de identidad) como versión siguiente de la misma cadena, en
 * BORRADOR y con la trazabilidad del usuario que la crea. La versión
 * anterior conserva su estado; al publicar la nueva, la anterior VIGENTE
 * se archiva sola.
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documento = await prisma.consentimientoClinico.findUnique({ where: { id } });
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

    const ultima = await prisma.consentimientoClinico.findFirst({
      where: { nombre: documento.nombre },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const nuevaVersion = (ultima?.version || documento.version) + 1;

    const creada = await prisma.consentimientoClinico.create({
      data: {
        nombre: documento.nombre,
        descripcion: documento.descripcion,
        version: nuevaVersion,
        estado: 'BORRADOR',
        archivoNombre: documento.archivoNombre,
        archivoTipo: documento.archivoTipo,
        archivoData: documento.archivoData,
        textoOriginal: documento.textoOriginal,
        textoAdaptado: documento.textoAdaptado,
        cambiosIdentidad: documento.cambiosIdentidad ?? undefined,
        tratamientos: documento.tratamientos ?? undefined,
        clinicas: documento.clinicas ?? undefined,
        adaptadoPorId: auth.sesion.usuarioId,
        adaptadoAt: new Date(),
      },
      select: SELECT_DOCUMENTO,
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_VERSION_CREADA',
      entidad: 'ConsentimientoClinico',
      entidadId: creada.id,
      detalle: `Versión ${nuevaVersion} de «${documento.nombre}» creada desde la v${documento.version} (${documento.estado}).`,
    });

    return NextResponse.json({ ok: true, documento: creada }, { status: 201 });
  } catch (error) {
    console.error('POST /api/consentimientos/bd/[id]/nueva-version error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo crear la nueva versión.' },
      { status: 500 }
    );
  }
}
