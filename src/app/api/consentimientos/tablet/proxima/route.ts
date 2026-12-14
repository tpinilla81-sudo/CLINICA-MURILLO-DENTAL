import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { PatientSnapshot, formatoFechaHoraEs, recortar, sesionViva } from '@/lib/consentimientos';

/**
 * ¿HAY ALGO NUEVO PARA ESTA TABLET? — sondeo del MODO RECEPCIÓN del kiosco.
 *
 * La tablet se deja abierta en /tablet-firma (pantalla «espera») y pregunta
 * aquí cada 3 s. Cuando recepción envía una tanda (desde la AGENDA o desde la
 * ficha), la tablet la recoge SOLA: muestra el aviso y salta al flujo de
 * firma sin que nadie teclee el código.
 *
 * GET ?clinicaId=XXX →
 *   { ok, sesion: null }                                    — nada pendiente
 *   { ok, sesion: { codigo, pacienteNombre, …, cita? } }    — tanda que recoger
 *
 * SEGURIDAD: la ruta es pública igual que el resto del kiosco, pero aquí solo
 * se devuelve el CÓDIGO CORTO de la tanda más reciente PENDIENTE de esa
 * clínica — que es por diseño el mismo secreto que recepción lee en voz alta
 * para teclearlo a mano. NO se devuelve el token largo ni datos clínicos ni
 * PDFs: la tablet abre la sesión por el flujo normal (?codigo=…), que valida
 * el código contra la base de datos.
 *
 * VENTANA: solo se auto-recogen tandas de las últimas VENTANA_HORAS horas
 * (una tanda preparada ayer no debe sorprender a nadie hoy; recepción puede
 * abrirla por código o desde la ficha). Las sesiones con más de 24 h se
 * marcan EXPIRADA aquí (caducidad perezosa, igual que en /tablet).
 */

// Ventana de auto-recogida en horas.
const VENTANA_HORAS = 4;
// Cuántas sesiones PENDIENTES examinamos por consulta (suficiente y barato).
const MAX_EXAMINADAS = 15;

export async function GET(req: NextRequest) {
  try {
    const clinicaId = recortar(req.nextUrl.searchParams.get('clinicaId'), 60);
    if (!clinicaId) {
      return NextResponse.json(
        { ok: false, error: 'Falta la clínica de la tablet (clinicaId).' },
        { status: 400 }
      );
    }

    const ahora = new Date();
    const limiteVentana = new Date(ahora.getTime() - VENTANA_HORAS * 60 * 60 * 1000);

    const candidatas = await prisma.sesionConsentimiento.findMany({
      where: {
        clinicaId,
        estado: EstadoSesionConsentimiento.PENDIENTE,
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_EXAMINADAS,
      select: {
        id: true,
        codigo: true,
        estado: true,
        createdAt: true,
        patientData: true,
        cita: { select: { fechaHoraInicio: true, motivo: true } },
      },
    });

    // Caducidad perezosa (>24 h) y elección de la más reciente dentro de la
    // ventana de auto-recogida.
    let elegida: (typeof candidatas)[number] | null = null;
    for (const s of candidatas) {
      if (!sesionViva(s.estado, s.createdAt, ahora)) {
        await prisma.sesionConsentimiento.update({
          where: { id: s.id },
          data: { estado: EstadoSesionConsentimiento.EXPIRADA },
        });
        continue;
      }
      if (!elegida && s.createdAt >= limiteVentana) elegida = s;
    }

    if (!elegida) {
      return NextResponse.json({ ok: true, sesion: null });
    }

    const [pendientes, total] = await Promise.all([
      prisma.sesionConsentimientoItem.count({
        where: { sesionId: elegida.id, estado: 'PENDIENTE' },
      }),
      prisma.sesionConsentimientoItem.count({ where: { sesionId: elegida.id } }),
    ]);

    const pd = elegida.patientData as unknown as PatientSnapshot;

    return NextResponse.json({
      ok: true,
      sesion: {
        codigo: elegida.codigo,
        pacienteNombre: pd?.nombre || '',
        pacienteApellidos: pd?.apellidos || '',
        totalDocumentos: total,
        documentosPendientes: pendientes,
        cita: elegida.cita
          ? {
              fechaHoraInicio: formatoFechaHoraEs(elegida.cita.fechaHoraInicio),
              motivo: elegida.cita.motivo,
            }
          : null,
        creadoAt: elegida.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('GET /api/consentimientos/tablet/proxima error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo consultar la tanda pendiente.' },
      { status: 500 }
    );
  }
}
