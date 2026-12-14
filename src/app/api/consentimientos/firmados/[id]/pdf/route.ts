import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';

/**
 * Descarga/visualización del PDF CONSOLIDADO de un consentimiento firmado
 * (Content-Type: application/pdf). ?descarga=1 fuerza la descarga con el
 * nombre de archivo original; por defecto se abre inline. Registra en
 * auditoría quién consulta cada PDF (trazabilidad RGPD).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;
    const descarga = req.nextUrl.searchParams.get('descarga') === '1';

    const item = await prisma.sesionConsentimientoItem.findUnique({
      where: { id },
      select: {
        id: true,
        pacienteId: true,
        plantillaNombre: true,
        pdfNombre: true,
        firmadoAt: true,
        pdfData: true,
      },
    });
    if (!item || !item.pdfData) {
      return NextResponse.json(
        { ok: false, error: 'Ese consentimiento no existe o aún no está firmado.' },
        { status: 404 }
      );
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, item.pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_PDF_DESCARGADO',
      entidad: 'ConsentimientoFirmado',
      entidadId: id,
      detalle: `PDF de «${item.plantillaNombre}» ${descarga ? 'descargado' : 'consultado'}.`,
    });

    const nombre = (item.pdfNombre || 'consentimiento.pdf').replace(/["\\\r\n]/g, '');
    const cuerpo = Buffer.from(item.pdfData) as unknown as BodyInit;
    return new NextResponse(cuerpo, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${descarga ? 'attachment' : 'inline'}; filename="${nombre}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/firmados/[id]/pdf error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo abrir el PDF del consentimiento.' },
      { status: 500 }
    );
  }
}
