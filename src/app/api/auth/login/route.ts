import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verificarPassword } from '@/lib/seguridadPassword';

interface UsuarioDb {
  id: string;
  nombre: string;
  passwordHash: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  activo: boolean;
}

// Sustituye esta función por tu SELECT real a la tabla de usuarios en producción
async function buscarUsuarioPorIdEnDb(usuarioId: string): Promise<UsuarioDb | null> {
  // Ejemplo:
  // const res = await db.query('SELECT * FROM usuarios WHERE id = $1 LIMIT 1', [usuarioId]);
  // return res.rows[0] ?? null;
  void usuarioId;
  return null;
}

function firmarTokenSesion(payload: object, secret: string): string {
  const dataB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const firma = crypto.createHmac('sha256', secret).update(dataB64).digest('base64url');
  return `${dataB64}.${firma}`;
}

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: 'Falta SESSION_SECRET en el entorno de producción.' },
        { status: 500 }
      );
    }

    const { id, usuario, password } = (await req.json()) as {
      id?: string;
      usuario?: string;
      password?: string;
    };

    const identificador = (id || usuario || '').trim();
    if (!identificador || !password) {
      return NextResponse.json(
        { error: 'Debes indicar usuario y contraseña.' },
        { status: 400 }
      );
    }

    const user = await buscarUsuarioPorIdEnDb(identificador);
    if (!user || !user.activo) {
      return NextResponse.json({ error: 'Credenciales inválidas.' }, { status: 401 });
    }

    const valida = verificarPassword(password, user.passwordHash);
    if (!valida) {
      return NextResponse.json({ error: 'Credenciales inválidas.' }, { status: 401 });
    }

    const token = firmarTokenSesion(
      {
        sub: user.id,
        nombre: user.nombre,
        rol: user.rol,
        clinicasPermitidas: user.clinicasPermitidas,
        seccionesPermitidas: user.seccionesPermitidas,
        exp: Date.now() + 1000 * 60 * 60 * 12, // 12 horas
      },
      secret
    );

    const response = NextResponse.json({
      ok: true,
      usuario: {
        id: user.id,
        nombre: user.nombre,
        rol: user.rol,
        clinicasPermitidas: user.clinicasPermitidas,
        seccionesPermitidas: user.seccionesPermitidas,
      },
    });

    response.cookies.set('clinica_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (error) {
    console.error('Error en login:', error);
    return NextResponse.json({ error: 'Error interno al iniciar sesión.' }, { status: 500 });
  }
}
