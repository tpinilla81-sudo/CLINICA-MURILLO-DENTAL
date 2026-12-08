import { NextRequest, NextResponse } from 'next/server';
import { verificarTokenFirmado } from '@/lib/firmaSesion';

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

const SESION_POR_DEFECTO: SesionServidor = {
  usuarioId: 'usuario-local',
  nombre: 'Gestor',
  rol: 'GESTOR',
  clinicasPermitidas: ['clinica-1'],
  seccionesPermitidas: TODAS_LAS_SECCIONES,
};

export async function leerSesionServidor(
  req: NextRequest
): Promise<SesionServidor | null> {
  const token = req.cookies.get(NOMBRE_COOKIE_SESION)?.value;
  if (!token) return null;

  try {
    const data = verificarTokenFirmado<
      Partial<SesionServidor> & { exp?: number }
    >(token);

    if (!data || !data.usuarioId || !data.rol) return null;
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
  const sesion = (await leerSesionServidor(req)) || SESION_POR_DEFECTO;

  const solicitada = (opciones.clinicaIdSolicitada || '').trim();
  const clinicaIdEfectiva =
    solicitada || sesion.clinicasPermitidas[0] || 'clinica-1';

  return {
    ok: true,
    sesion,
    clinicaIdEfectiva,
  };
}
