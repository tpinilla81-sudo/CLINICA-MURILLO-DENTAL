import { NextRequest, NextResponse } from 'next/server';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

export type TipoAccionClinica = 'ODONTOGRAMA' | 'TETOQUE' | 'NOTA_CLINICA';

export interface HallazgoOdontoRegistro {
  id: string;
  piezaDental: number;
  caraDental: string;
  estadoHallazgo: string;
  notas?: string | null;
  registradoAt: string;
}

export interface NotaClinicaRegistro {
  id: string;
  titulo: string;
  evolucion: string;
  fechaRegistro: string;
  autorId?: string | null;
}

export interface TetoqueRegistro {
  id: string;
  tipo: string;
  piezaDental?: number | null;
  descripcionSintoma: string;
  ajusteRealizado?: string | null;
  resuelto: boolean;
  fechaCitaControl?: string | null;
  requiereSeguimientoWa?: boolean;
  fechaRegistro: string;
}

export interface FichaPacienteDb {
  id: string;
  clinicaId: string;
  legacyId?: string | null;
  numHistoria?: string | null;
  nombre: string;
  apellidos: string;
  dniNie?: string | null;
  telefonoMovil: string;
  alergias?: string | null;
  antecedentesMed?: string | null;
  historialLegado?: string | null;
  registrosOdonto: HallazgoOdontoRegistro[];
  notasClinicas: NotaClinicaRegistro[];
  revisionesTetoque: TetoqueRegistro[];
}

export type DatosAccionClinicaNormalizados =
  | {
      tipoAccion: 'ODONTOGRAMA';
      piezaDental: number;
      caraDental: string;
      estadoHallazgo: string;
      notas: string | null;
    }
  | {
      tipoAccion: 'TETOQUE';
      tipo: string;
      piezaDental: number | null;
      descripcionSintoma: string;
      ajusteRealizado: string | null;
      fechaCitaControl: string | null;
      requiereSeguimientoWa: boolean;
    }
  | {
      tipoAccion: 'NOTA_CLINICA';
      titulo: string;
      evolucion: string;
    };

/**
 * 1. Sustituye esta función por tu consulta real a la base de datos (Prisma, Drizzle, SQL, etc.).
 * Debe cargar el paciente incluyendo `clinicaId` y sus colecciones clínicas ordenadas.
 */
async function consultarFichaPacienteEnDb(
  pacienteId: string
): Promise<FichaPacienteDb | null> {
  void pacienteId;
  return null;
}

/**
 * 2. Sustituye esta función por tu inserción/actualización real en base de datos,
 * asegurando siempre el vínculo con `pacienteId` y `clinicaId` validada en servidor.
 */
async function persistirAccionClinicaEnDb(params: {
  pacienteId: string;
  clinicaId: string;
  autorId: string;
  accion: DatosAccionClinicaNormalizados;
}): Promise<{ ok: boolean; registroId?: string; error?: string }> {
  void params;
  return {
    ok: true,
    registroId: `reg-${Date.now()}`,
  };
}

function tieneAccesoAClinica(
  rol: 'GESTOR' | 'PROFESIONAL',
  clinicasPermitidas: string[],
  clinicaPaciente: string
): boolean {
  if (!clinicaPaciente) return false;
  if (rol === 'GESTOR') return true;
  return clinicasPermitidas.includes(clinicaPaciente);
}

function validarYNormalizarAccion(
  body: Record<string, unknown>
): { ok: true; accion: DatosAccionClinicaNormalizados } | { ok: false; error: string } {
  const tipoAccion = String(body.tipoAccion || '').trim();

  if (tipoAccion === 'ODONTOGRAMA') {
    const piezaDental = Number(body.piezaDental);
    const caraDental = String(body.caraDental || '').trim();
    const estadoHallazgo = String(body.estadoHallazgo || '').trim();
    const notasRaw = typeof body.notas === 'string' ? body.notas.trim() : '';

    if (!Number.isInteger(piezaDental) || piezaDental <= 0) {
      return { ok: false, error: 'La pieza dental debe ser un número entero válido.' };
    }
    if (!caraDental || !estadoHallazgo) {
      return {
        ok: false,
        error: 'Indica la cara dental y el estado o hallazgo.',
      };
    }

    return {
      ok: true,
      accion: {
        tipoAccion: 'ODONTOGRAMA',
        piezaDental,
        caraDental,
        estadoHallazgo,
        notas: notasRaw || null,
      },
    };
  }

  if (tipoAccion === 'TETOQUE') {
    const tipo = String(body.tipo || '').trim();
    const descripcionSintoma = String(body.descripcionSintoma || '').trim();
    const ajusteRaw =
      typeof body.ajusteRealizado === 'string' ? body.ajusteRealizado.trim() : '';
    const piezaNum =
      body.piezaDental === null || body.piezaDental === undefined || body.piezaDental === ''
        ? null
        : Number(body.piezaDental);

    if (!tipo || !descripcionSintoma) {
      return {
        ok: false,
        error: 'Indica el tipo de revisión Tetoque y el síntoma o motivo.',
      };
    }
    if (piezaNum !== null && (!Number.isInteger(piezaNum) || piezaNum <= 0)) {
      return { ok: false, error: 'La pieza dental de Tetoque no es válida.' };
    }

    const fechaControlRaw =
      typeof body.fechaCitaControl === 'string' && body.fechaCitaControl.trim()
        ? body.fechaCitaControl.trim()
        : null;

    return {
      ok: true,
      accion: {
        tipoAccion: 'TETOQUE',
        tipo,
        piezaDental: piezaNum,
        descripcionSintoma,
        ajusteRealizado: ajusteRaw || null,
        fechaCitaControl: fechaControlRaw,
        requiereSeguimientoWa: Boolean(body.requiereSeguimientoWa),
      },
    };
  }

  if (tipoAccion === 'NOTA_CLINICA') {
    const titulo = String(body.titulo || '').trim();
    const evolucion = String(body.evolucion || '').trim();

    if (!titulo || !evolucion) {
      return {
        ok: false,
        error: 'Indica el título y el detalle de la nota clínica.',
      };
    }

    return {
      ok: true,
      accion: {
        tipoAccion: 'NOTA_CLINICA',
        titulo,
        evolucion,
      },
    };
  }

  return { ok: false, error: 'Tipo de acción clínica no permitido.' };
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
  const pacienteId = String(id || '').trim();
  if (!pacienteId) {
    return NextResponse.json(
      { ok: false, error: 'Identificador de paciente no válido.' },
      { status: 400 }
    );
  }

  const ficha = await consultarFichaPacienteEnDb(pacienteId);
  if (!ficha) {
    return NextResponse.json(
      { ok: false, error: 'Paciente no encontrado.' },
      { status: 404 }
    );
  }

  if (
    !tieneAccesoAClinica(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      ficha.clinicaId
    )
  ) {
    return NextResponse.json(
      { ok: false, error: 'Acceso denegado: el paciente pertenece a otra clínica.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    clinicaId: ficha.clinicaId,
    ficha,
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
  const pacienteId = String(id || '').trim();
  if (!pacienteId) {
    return NextResponse.json(
      { ok: false, error: 'Identificador de paciente no válido.' },
      { status: 400 }
    );
  }

  const ficha = await consultarFichaPacienteEnDb(pacienteId);
  if (!ficha) {
    return NextResponse.json(
      { ok: false, error: 'Paciente no encontrado.' },
      { status: 404 }
    );
  }

  if (
    !tieneAccesoAClinica(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      ficha.clinicaId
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

  const validacion = validarYNormalizarAccion(body);
  if (!validacion.ok) {
    return NextResponse.json(
      { ok: false, error: validacion.error },
      { status: 400 }
    );
  }

  const resultado = await persistirAccionClinicaEnDb({
    pacienteId: ficha.id,
    clinicaId: ficha.clinicaId,
    autorId: auth.sesion.usuarioId,
    accion: validacion.accion,
  });

  if (!resultado.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: resultado.error || 'No se pudo guardar la actuación clínica.',
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    clinicaId: ficha.clinicaId,
    tipoAccion: validacion.accion.tipoAccion,
    registroId: resultado.registroId ?? null,
  });
}
