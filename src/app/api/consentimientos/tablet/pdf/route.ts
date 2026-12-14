import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { PatientSnapshot, HuecoMapeo, recortar, sesionViva } from '@/lib/consentimientos';
import { rellenarPdfPlantilla } from '@/lib/consentimientosPdf';

/**
 * PDF base del documento que toca firmar AHORA (para el lector página a
 * página de la tablet). Pública: se autentica con el token de la sesión de
 * firma (validado aquí contra la base de datos); si la sesión está caducada
 * o completada no se sirve nada. No se cachea: es un documento clínico.
 */
export async function GET(req: NextRequest) {
  try {
    const token = recortar(req.nextUrl.searchParams.get('token'), 64);

    const sesion = await prisma.sesionConsentimiento.findUnique({
      where: { token },
      select: {
        id: true,
        estado: true,
        createdAt: true,
        items: {
          where: { estado: 'PENDIENTE' },
          orderBy: { orden: 'asc' },
          take: 1,
          select: {
            id: true,
            plantillaNombre: true,
            camposClinicos: true,
            plantilla: { select: { pdfData: true, mapeoHuecos: true, nombre: true } },
          },
        },
        patientData: true,
      },
    });

    if (!sesion || sesion.items.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'No hay ningún documento pendiente en esta sesión.' },
        { status: 404 }
      );
    }
    if (
      !sesionViva(sesion.estado, sesion.createdAt, new Date()) &&
      (sesion.estado === EstadoSesionConsentimiento.PENDIENTE ||
        sesion.estado === EstadoSesionConsentimiento.EN_CURSO)
    ) {
      await prisma.sesionConsentimiento.update({
        where: { id: sesion.id },
        data: { estado: EstadoSesionConsentimiento.EXPIRADA },
      });
    }
    if (
      sesion.estado !== EstadoSesionConsentimiento.PENDIENTE &&
      sesion.estado !== EstadoSesionConsentimiento.EN_CURSO
    ) {
      return NextResponse.json(
        { ok: false, error: 'La sesión ya no está abierta.' },
        { status: 410 }
      );
    }

    const item = sesion.items[0];
    if (!item.plantilla.pdfData) {
      return NextResponse.json(
        { ok: false, error: 'El PDF base no está disponible.' },
        { status: 404 }
      );
    }

    // Si la plantilla tiene HUECOS marcados, el paciente ve el documento CON
    // SUS DATOS ya puestos (los rellena la app; el paciente solo lee y
    // firma). Si algo falla al rellenar, se sirve la plantilla limpia.
    let cuerpo = Buffer.from(item.plantilla.pdfData);
    const mapeo = item.plantilla.mapeoHuecos as unknown as HuecoMapeo[] | null;
    if (Array.isArray(mapeo) && mapeo.length > 0) {
      try {
        cuerpo = Buffer.from(
          await rellenarPdfPlantilla(new Uint8Array(item.plantilla.pdfData), {
            patientData: sesion.patientData as unknown as PatientSnapshot,
            camposClinicos: (item.camposClinicos as Record<string, string>) || {},
            mapeoHuecos: mapeo,
            fecha: new Date(),
          })
        );
      } catch (e) {
        console.error('No se pudo rellenar el PDF de la tablet; se sirve limpio:', e);
      }
    }

    return new NextResponse(cuerpo as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/tablet/pdf error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo abrir el documento.' },
      { status: 500 }
    );
  }
}
