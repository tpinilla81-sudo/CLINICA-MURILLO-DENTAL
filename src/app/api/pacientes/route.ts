import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Padrón de pacientes (Pilar 02). Antes los pacientes vivían en localStorage;
 * ahora cada alta es una fila de la tabla "Paciente" con nº de historia y
 * consentimiento trazable (ConsentimientoFirma).
 *
 * Multiclínica: el campo clinicaId del paciente es su CLÍNICA PRINCIPAL
 * (asignación administrativa), pero puede ser atendido en cualquier clínica:
 * las citas llevan su propia clínica y el padrón devuelve también las clínicas
 * donde cada paciente ha sido atendido ("clinicasVisitadas").
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

async function generarNumHistoria(): Promise<string> {
  const total = await prisma.paciente.count();
  for (let intento = 0; intento < 50; intento++) {
    const candidato = `H-${String(total + 1 + intento).padStart(4, '0')}`;
    const existe = await prisma.paciente.findUnique({
      where: { numHistoria: candidato },
      select: { id: true },
    });
    if (!existe) return candidato;
  }
  return `H-${Date.now()}`;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const clinicaIdParam = (searchParams.get('clinicaId') || '').trim();
    const ambito = (searchParams.get('ambito') || 'todos').trim(); // todos | principal | atendidos

    const clinicasPermitidas =
      auth.sesion.rol === 'GESTOR'
        ? null
        : auth.sesion.clinicasPermitidas;

    // Regla multiclínica (pacientes con clínica principal pero atendibles en
    // cualquiera): un profesional ve a los pacientes cuya clínica principal es
    // una de las suyas Y a todos los que tienen alguna cita en sus clínicas.
    const alcance: Prisma.PacienteWhereInput =
      clinicasPermitidas && clinicasPermitidas.length > 0
        ? {
            OR: [
              { clinicaId: { in: clinicasPermitidas } },
              { citas: { some: { clinicaId: { in: clinicasPermitidas } } } },
            ],
          }
        : clinicasPermitidas
          ? { clinicaId: null }
          : {};

    // Filtro por clínica solicitada (solo si el profesional tiene permiso en ella).
    const clinicaFiltroValida =
      clinicaIdParam &&
      (auth.sesion.rol === 'GESTOR' || clinicasPermitidas?.includes(clinicaIdParam));

    const filtroClinica: Prisma.PacienteWhereInput = clinicaFiltroValida
      ? ambito === 'principal'
        ? { clinicaId: clinicaIdParam }
        : ambito === 'atendidos'
          ? { citas: { some: { clinicaId: clinicaIdParam } } }
          : {
              OR: [
                { clinicaId: clinicaIdParam },
                { citas: { some: { clinicaId: clinicaIdParam } } },
              ],
            }
      : {};

    const pacientes = await prisma.paciente.findMany({
      where: { AND: [alcance, filtroClinica] },
      include: {
        consentimientos: { select: { firmado: true } },
      },
      orderBy: [{ apellidos: 'asc' }, { nombre: 'asc' }],
      take: 500,
    });

    // Clínicas donde cada paciente ha sido atendido (derivado de sus citas).
    const visitas = await prisma.cita.groupBy({
      by: ['pacienteId', 'clinicaId'],
      where: {
        pacienteId: { in: pacientes.map((p) => p.id) },
        clinicaId: { not: null },
      },
    });
    const visitasPorPaciente = new Map<string, Set<string>>();
    for (const v of visitas) {
      if (!v.clinicaId) continue;
      const actual = visitasPorPaciente.get(v.pacienteId) || new Set<string>();
      actual.add(v.clinicaId);
      visitasPorPaciente.set(v.pacienteId, actual);
    }

    const filtrados = q
      ? pacientes.filter((p) =>
          `${p.nombre} ${p.apellidos} ${p.telefonoMovil} ${p.telefonoFijo || ''} ${p.dniNie || ''} ${p.numHistoria || ''} ${p.email || ''}`
            .toLowerCase()
            .includes(q)
        )
      : pacientes;

    const resultado = filtrados.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      apellidos: p.apellidos,
      telefono: p.telefonoMovil,
      telefonoFijo: p.telefonoFijo || undefined,
      email: p.email || undefined,
      dni: p.dniNie || undefined,
      clinicaId: p.clinicaId || undefined, // clínica principal (compat)
      clinicaPrincipalId: p.clinicaId || undefined,
      clinicasVisitadas: Array.from(visitasPorPaciente.get(p.id) || []),
      alergias: p.alergias || undefined,
      medicacion: p.medicacion || undefined,
      antecedentesMed: p.antecedentesMed || undefined,
      aceptaWhatsapp: p.aceptaWhatsapp,
      consentimientoFirmado: p.consentimientos.some((c) => c.firmado),
      fechaNacimiento: p.fechaNacimiento ? p.fechaNacimiento.toISOString().slice(0, 10) : undefined,
      direccion: p.direccion || undefined,
      poblacion: p.poblacion || undefined,
      provincia: p.provincia || undefined,
      codigoPostal: p.codigoPostal || undefined,
      seguroMedico: p.seguroMedico || undefined,
      observaciones: p.observaciones || undefined,
      reclamaciones: p.reclamaciones || undefined,
      tutorNombre: p.tutorNombre || undefined,
      tutorDni: p.tutorDni || undefined,
      fechaAlta: p.createdAt.toISOString().slice(0, 10),
      numHistoria: p.numHistoria || undefined,
    }));

    return NextResponse.json({ ok: true, pacientes: resultado });
  } catch (error) {
    console.error('GET /api/pacientes error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar el padrón de pacientes.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nombre = recortar(body.nombre);
    const apellidos = recortar(body.apellidos);
    const telefono = recortar(body.telefono);
    const consentimientoFirmado = body.consentimientoFirmado !== false;

    if (!nombre || !apellidos || !telefono) {
      return NextResponse.json(
        { ok: false, error: 'Completa nombre, apellidos y teléfono para registrar al paciente.' },
        { status: 400 }
      );
    }

    let clinicaId = recortar(body.clinicaId);
    if (clinicaId) {
      if (auth.sesion.rol !== 'GESTOR' && !auth.sesion.clinicasPermitidas.includes(clinicaId)) {
        return NextResponse.json(
          { ok: false, error: 'No tienes permisos para dar de alta pacientes en esa clínica.' },
          { status: 403 }
        );
      }
      const clinica = await prisma.clinica.findUnique({ where: { id: clinicaId } });
      if (!clinica || !clinica.activa) {
        return NextResponse.json(
          { ok: false, error: 'La clínica seleccionada no existe o no está activa.' },
          { status: 400 }
        );
      }
    } else {
      clinicaId = auth.sesion.rol === 'GESTOR'
        ? ''
        : auth.sesion.clinicasPermitidas[0] || '';
    }

    const numHistoria = await generarNumHistoria();

    const creado = await prisma.paciente.create({
      data: {
        numHistoria,
        nombre,
        apellidos,
        telefonoMovil: telefono,
        telefonoFijo: recortar(body.telefonoFijo) || null,
        dniNie: recortar(body.dni) || null,
        email: recortar(body.email).toLowerCase() || null,
        direccion: recortar(body.direccion, 200) || null,
        poblacion: recortar(body.poblacion, 120) || null,
        provincia: recortar(body.provincia, 120) || null,
        codigoPostal: recortar(body.codigoPostal, 12) || null,
        seguroMedico: recortar(body.seguroMedico, 160) || null,
        observaciones: recortar(body.observaciones, 1000) || null,
        reclamaciones: recortar(body.reclamaciones, 2000) || null,
        alergias: recortar(body.alergias) || 'Ninguna conocida',
        medicacion: recortar(body.medicacion) || 'Ninguna',
        antecedentesMed: recortar(body.antecedentesMed) || null,
        aceptaWhatsapp: body.aceptaWhatsapp !== false,
        clinicaId: clinicaId || null,
        consentimientos: consentimientoFirmado
          ? {
              create: {
                documentoNombre: 'Consentimiento clínico general',
                firmado: true,
                firmadoAt: new Date(),
              },
            }
          : undefined,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PACIENTE_CREADO',
      entidad: 'Paciente',
      entidadId: creado.id,
      detalle: `Paciente ${nombre} ${apellidos} (${numHistoria}) registrado en padrón.`,
    });

    return NextResponse.json(
      {
        ok: true,
        paciente: {
          id: creado.id,
          nombre: creado.nombre,
          apellidos: creado.apellidos,
          telefono: creado.telefonoMovil,
          telefonoFijo: creado.telefonoFijo || undefined,
          numHistoria: creado.numHistoria,
          clinicaId: creado.clinicaId || undefined,
          consentimientoFirmado,
          fechaAlta: creado.createdAt.toISOString().slice(0, 10),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/pacientes error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al registrar al paciente.' },
      { status: 500 }
    );
  }
}
