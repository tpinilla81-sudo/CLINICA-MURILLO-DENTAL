import { NextRequest, NextResponse } from 'next/server';
import { crearTokenFirmado } from '@/lib/firmaSesion';
import { hashearPassword, verificarPasswordHash } from '@/lib/hashPassword';

const NOMBRE_COOKIE = 'murillo_session';

interface CuentaServidor {
  id: string;
  nombre: string;
  passwordHash: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}

// En producción, lee estos hashes desde tu base de datos en lugar de generarlos en memoria
const CUENTAS_SERVIDOR: CuentaServidor[] = [
  {
    id: 'gestor-1',
    nombre: 'Dirección / Gestor',
    passwordHash: hashearPassword('1234'),
    rol: 'GESTOR',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'prof-1',
    nombre: 'Dr. Pablo Murillo',
    passwordHash: hashearPassword('1234'),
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
  const passwordValida = cuenta
    ? verificarPasswordHash(body.password || '', cuenta.passwordHash)
    : false;

  if (!cuenta || !passwordValida) {
    return NextResponse.json(
      { ok: false, error: 'Credenciales incorrectas.' },
      { status: 401 }
    );
  }

  const payload = {
    usuarioId: cuenta.id,
    nombre: cuenta.nombre,
    rol: cuenta.rol,
    clinicasPermitidas: cuenta.clinicasPermitidas,
    seccionesPermitidas: cuenta.seccionesPermitidas,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };

  const token = crearTokenFirmado(payload);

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
