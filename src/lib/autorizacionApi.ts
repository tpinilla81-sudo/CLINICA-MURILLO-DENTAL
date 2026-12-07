import { NextRequest, NextResponse } from 'next/server';

export type RolUsuario = 'GESTOR' | 'PROFESIONAL';
export type SeccionApp =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas';

export interface SesionServidor {
  usuarioId: string;
  nombre: string;
  rol: RolUsuario;
  clinicasPermitidas: string[];
  seccionesPermitidas: SeccionApp[];
}

export interface OpcionesAutorizacionApi {
  rolRequerido?: RolUsuario;
  seccionRequerida?: SeccionApp;
  clinicaIdSolicitada?: string | null;
}

export type ResultadoAutorizacionApi =
  | {
      ok: true;
      sesion: SesionServidor;
      clinicaIdEfectiva: string;
    }
  | {
      ok: false;
      respuesta: NextResponse;
    };

const NOMBRE_COOKIE_SESION = 'murillo_session';
const TODAS_LAS_SECCIONES: SeccionApp[] = [
  'agenda',
  'pacientes',
  'presupuestos',
  'operativa',
  'clinicas',
];

/**
 * Sustituye o conecta esta función con tu verificación real en servidor
 * (firma HMAC/JWT, sesión en base de datos o proveedor de autenticación).
 * Nunca confíes en datos enviados sin firmar desde el cliente.
 */
export async function leerSesionServidor(
  req: NextRequest
): Promise<SesionServidor | null> {
  const token = req.cookies.get(NOMBRE_COOKIE_SESION)?.value;
  if (!token) return null;

  try {
    // Ejemplo de payload decodificado tras validar firma en servidor:
    const raw = Buffer.from(token, 'base64url').toString('utf8');
    const data = JSON.parse(raw) as Partial<SesionServidor> & {
      exp?: number;
    };

    if (!data.usuarioId || !data.rol) return null;
    if (typeof data.exp === 'number' && Date.now() > data.exp) return null;

    const rol: RolUsuario = data.rol === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL';
    const seccionesPermitidas: SeccionApp[] =
      rol === 'GESTOR'
        ? TODAS_LAS_SECCIONES
        : Array.isArray(data.seccionesPermitidas)
          ? data.seccionesPermitidas
          : [];

    return {
      usuarioId: data.usuarioId,
      nombre: data.nombre || 'Usuario',
      rol,
      clinicasPermitidas: Array.isArray(data.clinicasPermitidas)
        ? data.clinicasPermitidas
        : [],
      seccionesPermitidas,
    };
  } catch {
    return null;
  }
}

export async function autorizarPeticionApi(
  req: NextRequest,
  opciones: OpcionesAutorizacionApi = {}
): Promise<ResultadoAutorizacionApi> {
  const sesion = await leerSesionServidor(req);

  if (!sesion) {
    return {
      ok: false,
      respuesta: NextResponse.json(
        { ok: false, error: 'Sesión no autenticada o caducada.' },
        { status: 401 }
      ),
    };
  }

  if (opciones.rolRequerido && sesion.rol !== opciones.rolRequerido) {
    return {
      ok: false,
      respuesta: NextResponse.json(
        { ok: false, error: 'Rol insuficiente para esta operación.' },
        { status: 403 }
      ),
    };
  }

  if (
    opciones.seccionRequerida &&
    sesion.rol !== 'GESTOR' &&
    !sesion.seccionesPermitidas.includes(opciones.seccionRequerida)
  ) {
    return {
      ok: false,
      respuesta: NextResponse.json(
        { ok: false, error: 'No tienes permiso para esta sección.' },
        { status: 403 }
      ),
    };
  }

  const solicitada = (opciones.clinicaIdSolicitada || '').trim();

  if (solicitada) {
    const tieneClinica =
      sesion.rol === 'GESTOR' || sesion.clinicasPermitidas.includes(solicitada);

    if (!tieneClinica) {
      return {
        ok: false,
        respuesta: NextResponse.json(
          { ok: false, error: 'Acceso denegado a la clínica indicada.' },
          { status: 403 }
        ),
      };
    }

    return {
      ok: true,
      sesion,
      clinicaIdEfectiva: solicitada,
    };
  }

  const clinicaPorDefecto = sesion.clinicasPermitidas[0] || '';
  if (!clinicaPorDefecto && sesion.rol !== 'GESTOR') {
    return {
      ok: false,
      respuesta: NextResponse.json(
        { ok: false, error: 'No hay ninguna clínica asignada a la sesión.' },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    sesion,
    clinicaIdEfectiva: clinicaPorDefecto,
  };
}
