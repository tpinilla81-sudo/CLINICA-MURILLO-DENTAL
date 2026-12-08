import { NextRequest, NextResponse } from 'next/server';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

export interface CitaRegistro {
  id: string;
  clinicaId: string;
  fechaHoraInicio: string;
  duracionMinutos: number;
  motivo: string;
  estado: string;
  esRevisionTetoque: boolean;
  notasRecepcion?: string | null;
  paciente: {
    id: string;
    numHistoria?: string | null;
    nombre: string;
    apellidos: string;
    telefonoMovil: string;
    aceptaWhatsapp: boolean;
    alergias?: string | null;
  };
  doctor?: { id: string; nombre: string; apellidos: string } | null;
  sillon?: { id: string; nombre: string } | null;
  recordatoriosWa?: { id: string; estado: string; tipoEnvio: string }[];
}

const CITAS_MEMORIA: CitaRegistro[] = [];

export async function GET(req: NextRequest) {
  const clinicaQuery = req.nextUrl.searchParams.get('clinicaId');
  const fechaQuery = req.nextUrl.searchParams.get('fecha');
  const estadoQuery = req.nextUrl.searchParams.get('estado');
  const sillonQuery = req.nextUrl.searchParams.get('sillonId');

  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'agenda',
    clinicaIdSolicitada: clinicaQuery,
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  const citas = CITAS_MEMORIA.filter((c) => {
    if (c.clinicaId !== auth.clinicaIdEfectiva) return false;
    if (fechaQuery && !c.fechaHoraInicio.startsWith(fechaQuery)) return false;
    if (estadoQuery && estadoQuery !== 'ALL' && c.estado !== estadoQuery) return false;
    if (sillonQuery && sillonQuery !== 'ALL' && c.sillon?.id !== sillonQuery) return false;
    return true;
  });

  return NextResponse.json({
    ok: true,
    clinicaId: auth.clinicaIdEfectiva,
    citas,
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Cuerpo JSON no válido.' },
      { status: 400 }
    );
  }

  const clinicaSolicitada =
    typeof body.clinicaId === 'string' && body.clinicaId.trim()
      ? body.clinicaId.trim()
      : null;

  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'agenda',
    clinicaIdSolicitada: clinicaSolicitada,
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  const pacienteId = String(body.pacienteId || 'pac-general').trim();
  const pacienteNombre = String(body.pacienteNombre || 'Paciente').trim();
  const pacienteApellidos = String(body.pacienteApellidos || '').trim();
  const fechaHoraInicio = String(
    body.fechaHoraInicio || body.inicioIso || new Date().toISOString()
  ).trim();
  const motivo = String(body.motivo || 'Consulta').trim();
  const duracionRaw = Number(body.duracionMinutos ?? body.duracionMin ?? 30);
  const duracionMinutos =
    Number.isFinite(duracionRaw) && duracionRaw > 0 ? duracionRaw : 30;

  const doctorId =
    typeof body.doctorId === 'string' && body.doctorId.trim()
      ? body.doctorId.trim()
      : typeof body.profesionalId === 'string' && body.profesionalId.trim()
        ? body.profesionalId.trim()
        : null;

  const sillonId =
    typeof body.sillonId === 'string' && body.sillonId.trim()
      ? body.sillonId.trim()
      : typeof body.gabinete === 'string' && body.gabinete.trim()
        ? body.gabinete.trim()
        : null;

  const nuevaCita: CitaRegistro = {
    id: `cita-${Date.now()}`,
    clinicaId: auth.clinicaIdEfectiva,
    fechaHoraInicio,
    duracionMinutos,
    motivo,
    estado: typeof body.estado === 'string' && body.estado ? body.estado : 'PROGRAMADA',
    esRevisionTetoque: Boolean(body.esRevisionTetoque),
    notasRecepcion:
      typeof body.notasRecepcion === 'string' ? body.notasRecepcion : null,
    paciente: {
      id: pacienteId,
      nombre: pacienteNombre,
      apellidos: pacienteApellidos,
      telefonoMovil: String(body.telefonoMovil || ''),
      aceptaWhatsapp: true,
    },
    doctor: doctorId ? { id: doctorId, nombre: doctorId, apellidos: '' } : null,
    sillon: sillonId ? { id: sillonId, nombre: sillonId } : null,
  };

  CITAS_MEMORIA.push(nuevaCita);

  return NextResponse.json(
    {
      ok: true,
      clinicaId: auth.clinicaIdEfectiva,
      cita: nuevaCita,
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Cuerpo JSON no válido.' },
      { status: 400 }
    );
  }

  const id = String(body.id || '').trim();
  const idx = CITAS_MEMORIA.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json({ ok: true, cita: body });
  }

  const actual = CITAS_MEMORIA[idx];
  const actualizada: CitaRegistro = {
    ...actual,
    fechaHoraInicio:
      typeof body.fechaHoraInicio === 'string'
        ? body.fechaHoraInicio
        : actual.fechaHoraInicio,
    duracionMinutos:
      typeof body.duracionMinutos === 'number'
        ? body.duracionMinutos
        : actual.duracionMinutos,
    motivo: typeof body.motivo === 'string' ? body.motivo : actual.motivo,
    estado: typeof body.estado === 'string' ? body.estado : actual.estado,
    esRevisionTetoque:
      typeof body.esRevisionTetoque === 'boolean'
        ? body.esRevisionTetoque
        : actual.esRevisionTetoque,
  };

  CITAS_MEMORIA[idx] = actualizada;
  return NextResponse.json({ ok: true, cita: actualizada });
}
