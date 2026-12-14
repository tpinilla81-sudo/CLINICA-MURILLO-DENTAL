import { NextRequest, NextResponse } from 'next/server';
import {
  NOMBRE_COOKIE_SESION,
  SeccionApp,
  SesionServidor,
  TODAS_LAS_SECCIONES,
  verificarTokenSesion,
} from '@/lib/firmaSesion';
import { registrarEventoAuditoria } from '@/lib/auditoria';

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

/**
 * Todo rechazo de permisos deja huella en el registro de auditoría
 * (accion ACCESO_DENEGADO): si un inspector pregunta quién intentó colarse
 * dónde, la respuesta está en la sección Auditoría del panel GESTOR.
 * El import de Prisma es dinámico para no arrastrar la conexión en los tests.
 */
async function registrarAccesoDenegado(
  usuarioId: string | null,
  motivo: string,
  req: NextRequest
): Promise<void> {
  try {
    if (!process.env.DATABASE_URL) return; // tests y entornos sin base de datos
    const { prisma } = await import('@/lib/prisma');
    const ruta = new URL(req.url).pathname;
    await registrarEventoAuditoria(prisma, {
      usuarioId,
      accion: 'ACCESO_DENEGADO',
      entidad: 'Sistema',
      detalle: `${motivo} Ruta: ${ruta}`.slice(0, 500),
    });
  } catch {
    // La auditoría nunca debe tumbar la autorización.
  }
}

/**
 * ¿El token está bien formado y simplemente CADUCADO (exp pasado)?
 * Las sesiones caducadas son ruido normal (pestaña olvidada de un fin de
 * semana); una cookie manipulada o corrupta sí es señal de seguridad y se
 * registra como ACCESO_DENEGADO.
 */
function pareceTokenCaducado(token: string): boolean {
  try {
    const partes = token.split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return false;
    const parsed = JSON.parse(
      Buffer.from(partes[0], 'base64url').toString('utf8')
    ) as { exp?: unknown };
    return typeof parsed.exp === 'number' && Date.now() >= parsed.exp;
  } catch {
    return false;
  }
}

export async function autorizarPeticionApi(
  req: NextRequest,
  opciones: OpcionesAutorizacionApi = {}
): Promise<ResultadoAutorizacionApi> {
  const token = req.cookies.get(NOMBRE_COOKIE_SESION)?.value;
  let sesion: SesionServidor | null = null;
  if (token) {
    try {
      sesion = verificarTokenSesion(token);
    } catch {
      sesion = null;
    }
    if (!sesion) {
      // Cookie presente pero no verificable. Si es una sesión caducada no
      // se registra (comportamiento normal); si está manipulada o corrupta,
      // queda como acceso denegado para el registro de auditoría.
      if (!pareceTokenCaducado(token)) {
        await registrarAccesoDenegado(
          null,
          'Cookie de sesión presente pero NO válida (manipulada o corrupta).',
          req
        );
      }
      return {
        ok: false,
        respuesta: respuestaError(401, 'No autenticado. Inicia sesión de nuevo.'),
      };
    }
  }

  if (!sesion) {
    return {
      ok: false,
      respuesta: respuestaError(401, 'No autenticado. Inicia sesión de nuevo.'),
    };
  }

  if (opciones.rolRequerido === 'GESTOR' && sesion.rol !== 'GESTOR') {
    await registrarAccesoDenegado(
      sesion.usuarioId,
      `Acceso con perfil ${sesion.rol} a una acción reservada a GESTOR.`,
      req
    );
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
      await registrarAccesoDenegado(
        sesion.usuarioId,
        `Sección «${opciones.seccionRequerida}» no habilitada para el perfil.`,
        req
      );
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
      await registrarAccesoDenegado(
        sesion.usuarioId,
        'Clínica solicitada fuera de las permitidas para el perfil.',
        req
      );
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
