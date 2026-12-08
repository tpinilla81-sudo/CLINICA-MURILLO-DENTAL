import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export type RolUsuario = 'GESTOR' | 'PROFESIONAL';

export interface UsuarioSesion {
  id: string;
  nombre: string;
  rol: RolUsuario;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}

const USUARIOS_POR_DEFECTO: Record<string, UsuarioSesion> = {
  'cuenta-gestor': {
    id: 'cuenta-gestor',
    nombre: 'Gestor General',
    rol: 'GESTOR',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  'cuenta-pablo': {
    id: 'cuenta-pablo',
    nombre: 'Dr. Pablo Murillo',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-zaragoza-madrid', 'clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  'cuenta-diego': {
    id: 'cuenta-diego',
    nombre: 'Dr. Diego',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  'cuenta-patricia': {
    id: 'cuenta-patricia',
    nombre: 'Dra. Patricia',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-zaragoza-cadena'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
  },
};

function firmarTokenSesion(payload: object, secret: string): string {
  const dataB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const firma = crypto
    .createHmac('sha256', secret)
    .update(dataB64)
    .digest('base64url');
  return `${dataB64}.${firma}`;
}

function resolverUsuario(identificador: string): UsuarioSesion {
  const limpio = identificador.trim();
  if (limpio && USUARIOS_POR_DEFECTO[limpio]) {
    return USUARIOS_POR_DEFECTO[limpio];
  }

  const coincidePorNombre = Object.values(USUARIOS_POR_DEFECTO).find(
    (u) => u.nombre.toLowerCase() === limpio.toLowerCase()
  );
  if (coincidePorNombre) {
    return coincidePorNombre;
  }

  return {
    id: limpio || 'cuenta-gestor',
    nombre: limpio || 'Gestor General',
    rol: 'GESTOR',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  };
}

export async function POST(req: NextRequest) {
  try {
    let body: { id?: string; usuario?: string; nombre?: string; rol?: RolUsuario } = {};
    try {
      body = (await req.json()) as {
        id?: string;
        usuario?: string;
        nombre?: string;
        rol?: RolUsuario;
      };
    } catch {
      body = {};
    }

    const identificador = (body.id || body.usuario || body.nombre || 'cuenta-gestor').trim();
    const baseUser = resolverUsuario(identificador);
    const usuario: UsuarioSesion = {
      ...baseUser,
      nombre: (body.nombre || baseUser.nombre).trim() || baseUser.nombre,
      rol: body.rol === 'PROFESIONAL' || body.rol === 'GESTOR' ? body.rol : baseUser.rol,
    };

    const secret =
      process.env.SESSION_SECRET ||
      process.env.AUTH_SECRET ||
      'dev-fallback-secret-clinica-murillo';

    const token = firmarTokenSesion(
      {
        sub: usuario.id,
        usuarioId: usuario.id,
        nombre: usuario.nombre,
        rol: usuario.rol,
        clinicasPermitidas: usuario.clinicasPermitidas,
        seccionesPermitidas: usuario.seccionesPermitidas,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
      },
      secret
    );

    const response = NextResponse.json({
      ok: true,
      usuario,
    });

    const cookieOpts = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    };

    response.cookies.set('clinica_session', token, cookieOpts);
    response.cookies.set('murillo_session', token, cookieOpts);

    return response;
  } catch (error) {
    console.error('Error en login:', error);
    return NextResponse.json(
      { ok: false, error: 'Error interno al iniciar sesión.' },
      { status: 500 }
    );
  }
}
