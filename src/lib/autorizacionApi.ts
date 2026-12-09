import { NextRequest, NextResponse } from 'next/server';
import {
  NOMBRE_COOKIE_SESION,
  SeccionApp,
  SesionServidor,
  TODAS_LAS_SECCIONES,
  verificarTokenSesion,
} from '@/lib/firmaSesion';

/**
 * Autorización REAL de peticiones API.
 * La versión anterior convertía cualquier petición sin sesión en GESTOR
 * (`|| SESION_POR_DEFECTO`) y jamás devolvía ok:false. Ahora:
 *   - Sin sesión válida → 401.
 *   - Rol insuficiente → 403.
 *   - Sección no permitida → 403.
 *   - Clínica no permitida (PROFESIONAL) → 403.
 */

export type { SeccionApp, SesionServidor };

export interface OpcionesAutorizacionApi {
  rolRequerido?: 'GESTOR';
  seccionRequerida?: SeccionApp;
  clinicaIdSolicitada?: string | null;
}

export type ResultadoAutorizacionApi =
  | { ok: true; sesion: SesionServidor; clinicaIdEfectiva: string | null }
  | { ok: false; respuesta: NextResponse };

export async function leerSesionServidor(
  req: NextRequest
): Promise<SesionServidor | null> {
  const token = req.cookies.get(NOMBRE_COOKIE_SESION)?.value;
  if (!token) return null;

  try {
    return verificarTokenSesion(token);
  } catch {
    // SESSION_SECRET ausente en producción u otro error: no hay sesión.
    return null;
  }
}

function respuestaError(
  status: 401 | 403,
  error: string
): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function autorizarPeticionApi(
  req: NextRequest,
  opciones: OpcionesAutorizacionApi = {}
): Promise<ResultadoAutorizacionApi> {
  const sesion = await leerSesionServidor(req);
  if (!sesion) {
    return {
      ok: false,
      respuesta: respuestaError(401, 'No autenticado. Inicia sesión de nuevo.'),
    };
  }

  if (opciones.rolRequerido === 'GESTOR' && sesion.rol !== 'GESTOR') {
    return {
      ok: false,
      respuesta: respuestaError(403, 'Esta acción requiere perfil de gestor.'),
    };
  }

  if (opciones.seccionRequerida) {
    const permitida =
      sesion.rol === 'GESTOR' ||
      sesion.seccionesPermitidas.includes(opciones.seccionRequerida);
    if (!permitida) {
      return {
        ok: false,
        respuesta: respuestaError(
          403,
          `No tienes habilitada la sección «${opciones.seccionRequerida}».`
        ),
      };
    }
  }

  const solicitada = (opciones.clinicaIdSolicitada || '').trim();
  if (solicitada) {
    if (sesion.rol !== 'GESTOR' && !sesion.clinicasPermitidas.includes(solicitada)) {
      return {
        ok: false,
        respuesta: respuestaError(
          403,
          'No tienes permisos sobre la clínica solicitada.'
        ),
      };
    }
  }

  return {
    ok: true,
    sesion,
    clinicaIdEfectiva: solicitada || sesion.clinicasPermitidas[0] || null,
  };
}

export function seccionesPermitidasDe(sesion: SesionServidor): SeccionApp[] {
  return sesion.rol === 'GESTOR' ? TODAS_LAS_SECCIONES : sesion.seccionesPermitidas;
}
