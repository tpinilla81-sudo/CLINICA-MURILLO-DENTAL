import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

/**
 * Previsualización del PDF base de una plantilla (inline, sin descarga).
 * Cualquier usuario con sección pacientes (recepción comprueba el documento
 * antes de enviarlo); los bytes viven en Neon (BYTEA), no en el navegador.
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;

    const plantilla = await prisma.plantillaConsentimiento.findUnique({
      where: { id },
      select: { nombre: true, pdfData: true },
    });
    if (!plantilla || !plantilla.pdfData) {
      return NextResponse.json(
        { ok: false, error: 'La plantilla indicada no existe.' },
        { status: 404 }
      );
    }

    const cuerpo = Buffer.from(plantilla.pdfData) as unknown as BodyInit;
    return new NextResponse(cuerpo, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/plantillas/[id]/pdf error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo abrir el PDF de la plantilla.' },
      { status: 500 }
    );
  }
}
