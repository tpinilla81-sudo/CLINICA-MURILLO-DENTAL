import { NextRequest, NextResponse } from 'next/server';
import { crearTokenFirmado } from '@/lib/firmaSesion';
import { verificarPasswordHash } from '@/lib/hashPassword';

const NOMBRE_COOKIE = 'murillo_session';

export type RolUsuario = 'GESTOR' | 'PROFESIONAL';
export type SeccionApp =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas';

export interface UsuarioAuthDb {
  id: string;
  nombre: string;
  passwordHash: string;
  rol: RolUsuario;
  clinicasPermitidas: string[];
  seccionesPermitidas: SeccionApp[];
  activo: boolean;
}

const TODAS_LAS_SECCIONES: SeccionApp[] = [
  'agenda',
  'pacientes',
  'presupuestos',
  'operativa',
  'clinicas',
];

/**
 * Sustituye esta función por tu consulta real a la base de datos (Prisma, Drizzle, SQL, etc.).
 * Debe devolver el registro del usuario incluyendo su `passwordHash` ya guardado en BD
 * (nunca hashes generados en memoria al arrancar).
 */
async function buscarUsuarioAuthPorIdEnDb(
  cuentaId: string
): Promise<UsuarioAuthDb | null> {
  void cuentaId;
  return null;
}

export async function POST(req: NextRequest) {
  let body: { cuentaId?: string; password?: string };
  try {
    body = (await req.json()) as { cuentaId?: string; password?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Petición no válida.' },
      { status: 400 }
    );
  }

  const cuentaId = String(body.cuentaId || '').trim();
  const password = String(body.password || '');

  if (!cuentaId || !password) {
    return NextResponse.json(
      { ok: false, error: 'Debes indicar usuario y contraseña.' },
      { status: 400 }
    );
  }

  const usuarioDb = await buscarUsuarioAuthPorIdEnDb(cuentaId);

  if (!usuarioDb || !usuarioDb.activo) {
    return NextResponse.json(
      { ok: false, error: 'Credenciales incorrectas.' },
      { status: 401 }
    );
  }

  const passwordValida = verificarPasswordHash(password, usuarioDb.passwordHash);
  if (!passwordValida) {
    return NextResponse.json(
      { ok: false, error: 'Credenciales incorrectas.' },
      { status: 401 }
    );
  }

  const rol: RolUsuario = usuarioDb.rol === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL';
  const clinicasPermitidas = Array.isArray(usuarioDb.clinicasPermitidas)
    ? usuarioDb.clinicasPermitidas
    : [];
  const seccionesPermitidas: SeccionApp[] =
    rol === 'GESTOR'
      ? TODAS_LAS_SECCIONES
      : Array.isArray(usuarioDb.seccionesPermitidas)
        ? usuarioDb.seccionesPermitidas
        : [];

  const payload = {
    usuarioId: usuarioDb.id,
    nombre: usuarioDb.nombre,
    rol,
    clinicasPermitidas,
    seccionesPermitidas,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };

  const token = crearTokenFirmado(payload);

  const res = NextResponse.json({
    ok: true,
    usuario: {
      id: usuarioDb.id,
      nombre: usuarioDb.nombre,
      rol,
      clinicasPermitidas,
      seccionesPermitidas,
    },
  });

  res.cookies.set(NOMBRE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 12,
  });

  return res;
}
