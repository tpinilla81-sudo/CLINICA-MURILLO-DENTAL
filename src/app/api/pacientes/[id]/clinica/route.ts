import { NextRequest, NextResponse } from 'next/server';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

interface PacienteRegistro {
  id: string;
  clinicaId: string;
  numHistoria?: string | null;
  nombre: string;
  apellidos: string;
  telefonoMovil: string;
  alergias?: string | null;
  antecedentesMed?: string | null;
  registrosOdonto: unknown[];
  notasClinicas: unknown[];
  revisionesTetoque: unknown[];
}

/**
 * Conecta esta función con tu ORM o consulta SQL real (Prisma, Drizzle, Neon/Postgres, etc.).
 * Debe devolver null si el paciente no existe.
 */
async function obtenerPacientePorId(pacienteId: string): Promise<PacienteRegistro | null> {
  void pacienteId;
  return null;
}

/**
 * Guarda la acción clínica (ODONTOGRAMA, TETOQUE o NOTA_CLINICA) scoped a clinicaId del paciente.
 */
async function guardarAccionClinicaPaciente(
  pacienteId: string,
  clinicaId: string,
  autorId: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  void pacienteId;
  void clinicaId;
  void autorId;
  void payload;
  return true;
}

function tieneAccesoAClinicaPaciente(
  rol: 'GESTOR' | 'PROFESIONAL',
  clinicasPermitidas: string[],
  clinicaPaciente: string
): boolean {
  if (!clinicaPaciente) return false;
  if (rol === 'GESTOR') return true;
  return clinicasPermitidas.includes(clinicaPaciente);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'pacientes',
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Identificador de paciente no válido.' },
      { status: 400 }
    );
  }

  const paciente = await obtenerPacientePorId(id.trim());
  if (!paciente) {
    return NextResponse.json(
      { ok: false, error: 'Paciente no encontrado.' },
      { status: 404 }
    );
  }

  if (
    !tieneAccesoAClinicaPaciente(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      paciente.clinicaId
    )
  ) {
    return NextResponse.json(
      { ok: false, error: 'Acceso denegado: el paciente pertenece a otra clínica.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    clinicaId: paciente.clinicaId,
    ficha: paciente,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'pacientes',
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Identificador de paciente no válido.' },
      { status: 400 }
    );
  }

  const paciente = await obtenerPacientePorId(id.trim());
  if (!paciente) {
    return NextResponse.json(
      { ok: false, error: 'Paciente no encontrado.' },
      { status: 404 }
    );
  }

  if (
    !tieneAccesoAClinicaPaciente(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      paciente.clinicaId
    )
  ) {
    return NextResponse.json(
      { ok: false, error: 'Acceso denegado: no puedes modificar datos de otra clínica.' },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Cuerpo JSON no válido.' },
      { status: 400 }
    );
  }

  const tipoAccion = String(body.tipoAccion || '');
  if (!['ODONTOGRAMA', 'TETOQUE', 'NOTA_CLINICA'].includes(tipoAccion)) {
    return NextResponse.json(
      { ok: false, error: 'Tipo de acción clínica no permitido.' },
      { status: 400 }
    );
  }

  const guardado = await guardarAccionClinicaPaciente(
    paciente.id,
    paciente.clinicaId,
    auth.sesion.usuarioId,
    body
  );

  if (!guardado) {
    return NextResponse.json(
      { ok: false, error: 'No se pudo registrar la actuación clínica.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    clinicaId: paciente.clinicaId,
    tipoAccion,
  });
}
