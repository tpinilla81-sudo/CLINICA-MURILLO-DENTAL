import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Descarga del ARCHIVO ORIGEN de un consentimiento adaptado (PDF, imagen o
 * DOCX tal como se subió, guardado en BYTEA). Registra en auditoría quién
 * descarga cada original (trazabilidad RGPD).
 */
export async function GET(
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
        archivoNombre: true,
        archivoTipo: true,
        archivoData: true,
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

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_ARCHIVO_DESCARGADO',
      entidad: 'ConsentimientoClinico',
      entidadId: documento.id,
      detalle: `Original de «${documento.nombre}» v${documento.version} (${documento.archivoNombre}) descargado.`,
    });

    const nombre = (documento.archivoNombre || 'consentimiento').replace(/["\\\r\n]/g, '');
    const cuerpo = Buffer.from(documento.archivoData) as unknown as BodyInit;
    return new NextResponse(cuerpo, {
      status: 200,
      headers: {
        'Content-Type': documento.archivoTipo || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/bd/[id]/archivo error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo descargar el archivo original.' },
      { status: 500 }
    );
  }
}
