import { NextRequest, NextResponse } from 'next/server';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

export interface CitaRegistro {
  id: string;
  clinicaId: string;
  pacienteId: string;
  profesionalId?: string | null;
  gabinete?: string | null;
  inicioIso: string;
  duracionMin: number;
  motivo: string;
  estado: string;
}

/**
 * 1. Sustituye esta función por tu query real filtrada por clinicaId (y fecha si aplica).
 * Ejemplo orientativo con ORM:
 * return prisma.cita.findMany({ where: { clinicaId, ...(fechaIso ? { fecha: fechaIso } : {}) } });
 */
async function consultarCitasPorClinica(
  clinicaId: string,
  fechaIso?: string | null
): Promise<CitaRegistro[]> {
  void clinicaId;
  void fechaIso;
  return [];
}

/**
 * 2. Sustituye esta función por tu inserción real en BD dentro de `clinicaId` validada.
 * Verifica también que `pacienteId` pertenezca a `clinicaId` antes de insertar.
 */
async function crearCitaEnClinica(
  clinicaId: string,
  autorId: string,
  datos: {
    pacienteId: string;
    profesionalId?: string | null;
    gabinete?: string | null;
    inicioIso: string;
    duracionMin: number;
    motivo: string;
  }
): Promise<CitaRegistro> {
  void autorId;
  return {
    id: `cita-${Date.now()}`,
    clinicaId,
    pacienteId: datos.pacienteId,
    profesionalId: datos.profesionalId ?? null,
    gabinete: datos.gabinete ?? null,
    inicioIso: datos.inicioIso,
    duracionMin: datos.duracionMin,
    motivo: datos.motivo,
    estado: 'PROGRAMADA',
  };
}

export async function GET(req: NextRequest) {
  const clinicaQuery = req.nextUrl.searchParams.get('clinicaId');
  const fechaQuery = req.nextUrl.searchParams.get('fecha');

  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'agenda',
    clinicaIdSolicitada: clinicaQuery,
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  const citas = await consultarCitasPorClinica(auth.clinicaIdEfectiva, fechaQuery);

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

  const pacienteId = String(body.pacienteId || '').trim();
  const inicioIso = String(body.inicioIso || '').trim();
  const motivo = String(body.motivo || '').trim();
  const duracionMin = Number(body.duracionMin || 30);

  if (!pacienteId || !inicioIso || !motivo) {
    return NextResponse.json(
      { ok: false, error: 'Faltan campos obligatorios (pacienteId, inicioIso, motivo).' },
      { status: 400 }
    );
  }

  const nuevaCita = await crearCitaEnClinica(
    auth.clinicaIdEfectiva,
    auth.sesion.usuarioId,
    {
      pacienteId,
      profesionalId:
        typeof body.profesionalId === 'string' ? body.profesionalId : null,
      gabinete: typeof body.gabinete === 'string' ? body.gabinete : null,
      inicioIso,
      duracionMin: Number.isFinite(duracionMin) && duracionMin > 0 ? duracionMin : 30,
      motivo,
    }
  );

  return NextResponse.json(
    {
      ok: true,
      clinicaId: auth.clinicaIdEfectiva,
      cita: nuevaCita,
    },
    { status: 201 }
  );
}
