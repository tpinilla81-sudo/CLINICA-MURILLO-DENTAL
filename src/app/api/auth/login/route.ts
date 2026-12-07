import { NextRequest, NextResponse } from 'next/server';

const NOMBRE_COOKIE = 'murillo_session';

interface CuentaDemo {
  id: string;
  nombre: string;
  password: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}

// Sustituye esto por tu consulta a base de datos y hash de contraseña (bcrypt/argon2) en producción
const CUENTAS_SERVIDOR: CuentaDemo[] = [
  {
    id: 'gestor-1',
    nombre: 'Dirección / Gestor',
    password: '1234',
    rol: 'GESTOR',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'prof-1',
    nombre: 'Dr. Pablo Murillo',
    password: '1234',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-1'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
];

export async function POST(req: NextRequest) {
  let body: { cuentaId?: string; password?: string };
  try {
    body = (await req.json()) as { cuentaId?: string; password?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'Petición no válida.' }, { status: 400 });
  }

  const cuenta = CUENTAS_SERVIDOR.find((c) => c.id === body.cuentaId);
  if (!cuenta || cuenta.password !== (body.password || '')) {
    return NextResponse.json(
      { ok: false, error: 'Credenciales incorrectas.' },
      { status: 401 }
    );
  }

  // En producción conviene firmar este payload con HMAC/JWT y guardar un secreto en variables de entorno
  const payload = {
    usuarioId: cuenta.id,
    nombre: cuenta.nombre,
    rol: cuenta.rol,
    clinicasPermitidas: cuenta.clinicasPermitidas,
    seccionesPermitidas: cuenta.seccionesPermitidas,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 horas
  };

  const token = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

  const res = NextResponse.json({
    ok: true,
    usuario: {
      id: cuenta.id,
      nombre: cuenta.nombre,
      rol: cuenta.rol,
      clinicasPermitidas: cuenta.clinicasPermitidas,
      seccionesPermitidas: cuenta.seccionesPermitidas,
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
