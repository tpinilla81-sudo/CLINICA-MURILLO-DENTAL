import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { puedeAccederAPaciente } from '@/lib/accesoPacientes';
import {
  DefinicionCampo,
  normalizarPalabrasClave,
  normalizarTextoVisita,
  plantillaCoincideVisita,
} from '@/lib/consentimientos';

/**
 * SUGERENCIAS de consentimientos para una VISITA de la agenda.
 *
 * GET ?citaId= → { cita, paciente, tratamiento, plantillas, sugeridas, tanda }
 *
 * El texto de la visita se construye con el motivo de la cita y el concepto
 * (+ pieza dental) de la línea de presupuesto si la cita viene de un traspaso.
 * Cada plantilla activa con palabrasClave que aparezcan en ese texto queda en
 * `sugeridas` (ids) para que el modal la traiga ya marcada. Si ninguna casa,
 * recepción simplemente marca las que toquen a mano.
 *
 * También devuelve si el paciente tiene ya una tanda viva en la tablet, para
 * avisar de que al enviar la nueva se anulará la anterior.
 */

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const citaId = req.nextUrl.searchParams.get('citaId')?.trim() || '';
    if (!citaId) {
      return NextResponse.json({ ok: false, error: 'Falta la cita de la consulta.' }, { status: 400 });
    }

    const cita = await prisma.cita.findUnique({
      where: { id: citaId },
      select: {
        id: true,
        fechaHoraInicio: true,
        motivo: true,
        pacienteId: true,
        doctor: { select: { nombre: true, apellidos: true } },
        lineaOrigen: { select: { concepto: true, piezaDental: true } },
        paciente: {
          select: {
            id: true,
            nombre: true,
            apellidos: true,
            fechaNacimiento: true,
            direccion: true,
            poblacion: true,
            tutorNombre: true,
            tutorDni: true,
          },
        },
      },
    });

    if (!cita) {
      return NextResponse.json({ ok: false, error: 'La cita indicada no existe.' }, { status: 404 });
    }

    if (!(await puedeAccederAPaciente(prisma, auth.sesion, cita.pacienteId))) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos sobre este paciente.' },
        { status: 403 }
      );
    }

    const [plantillas, tanda] = await Promise.all([
      prisma.plantillaConsentimiento.findMany({
        where: { activo: true },
        select: {
          id: true,
          nombre: true,
          descripcion: true,
          version: true,
          activo: true,
          definicionCampos: true,
          palabrasClave: true,
          pdfPaginas: true,
        },
        orderBy: { nombre: 'asc' },
      }),
      prisma.sesionConsentimiento.findFirst({
        where: {
          pacienteId: cita.pacienteId,
          estado: { in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO] },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, codigo: true, estado: true, createdAt: true },
      }),
    ]);

    // Texto de la visita: motivo libre + tratamiento planificado si hay línea
    // de presupuesto origen (con la pieza dental para coincidencias tipo "36").
    const partes: string[] = [cita.motivo];
    if (cita.lineaOrigen?.concepto) partes.push(cita.lineaOrigen.concepto);
    if (cita.lineaOrigen?.piezaDental) partes.push(String(cita.lineaOrigen.piezaDental));
    const textoVisita = normalizarTextoVisita(partes.join(' '));

    const plantillasConPalabras = plantillas.map((p) => {
      const palabras = normalizarPalabrasClave(p.palabrasClave);
      return {
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        version: p.version,
        activo: p.activo,
        definicionCampos: (p.definicionCampos || []) as unknown as DefinicionCampo[],
        palabrasClave: palabras.ok ? palabras.palabras : [],
        pdfPaginas: p.pdfPaginas,
      };
    });

    const sugeridas = plantillasConPalabras
      .filter((p) => plantillaCoincideVisita(p.palabrasClave, textoVisita))
      .map((p) => p.id);

    return NextResponse.json({
      ok: true,
      cita: {
        id: cita.id,
        fechaHoraInicio: cita.fechaHoraInicio.toISOString(),
        motivo: cita.motivo,
      },
      paciente: cita.paciente,
      tratamiento: cita.lineaOrigen?.concepto || null,
      // profesional que atiende la visita: se enseña arriba del modal y se
      // congela en el snapshot de la sesión para rellenar el PDF en la tablet.
      doctor: [cita.doctor?.nombre, cita.doctor?.apellidos].filter(Boolean).join(' ') || null,
      textoVisita,
      plantillas: plantillasConPalabras,
      sugeridas,
      tanda: tanda || null,
    });
  } catch (error) {
    console.error('GET /api/consentimientos/sugerencias error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo calcular las sugerencias de la visita.' },
      { status: 500 }
    );
  }
}
