import crypto from 'crypto';
import { NextRequest } from 'next/server';

export interface SesionUsuario {
  usuarioId: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL' | string;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}

function getSecreto(): string {
  const secreto = process.env.SESSION_SECRET;
  if (secreto && secreto.trim()) {
    return secreto.trim();
  }
  return 'clave-desarrollo-temporal-cambiar-en-produccion';
}

function firmarPayload(payloadBase64: string): string {
  return crypto
    .createHmac('sha256', getSecreto())
    .update(payloadBase64)
    .digest('base64url');
}

export function crearTokenSesion(sesion: SesionUsuario): string {
  const payload = Buffer.from(JSON.stringify(sesion), 'utf8').toString('base64url');
  const firma = firmarPayload(payload);
  return `${payload}.${firma}`;
}

export function verificarTokenSesion(token: string): SesionUsuario | null {
  try {
    const partes = token.split('.');
    if (partes.length !== 2) return null;

    const [payload, firma] = partes;
    if (!payload || !firma) return null;

    const firmaEsperada = firmarPayload(payload);
    const bufA = Buffer.from(firma, 'utf8');
    const bufB = Buffer.from(firmaEsperada, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as Partial<SesionUsuario>;

    if (!parsed.usuarioId || !parsed.rol) return null;

    return {
      usuarioId: String(parsed.usuarioId),
      nombre: String(parsed.nombre || parsed.usuarioId),
      rol: String(parsed.rol),
      clinicasPermitidas: Array.isArray(parsed.clinicasPermitidas)
        ? parsed.clinicasPermitidas.map(String)
        : [],
      seccionesPermitidas: Array.isArray(parsed.seccionesPermitidas)
        ? parsed.seccionesPermitidas.map(String)
        : [],
    };
  } catch {
    return null;
  }
}

export function leerSesionDesdeRequest(req: NextRequest): SesionUsuario | null {
  const nombresCookie = ['murillo_sesion', 'sesion_clinica', 'session', 'token'];
  for (const nombre of nombresCookie) {
    const valor = req.cookies.get(nombre)?.value;
    if (valor) {
      const sesion = verificarTokenSesion(valor);
      if (sesion) return sesion;
    }
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    const sesion = verificarTokenSesion(token);
    if (sesion) return sesion;
  }

  const headerSesion = req.headers.get('x-sesion-token');
  if (headerSesion) {
    const sesion = verificarTokenSesion(headerSesion.trim());
    if (sesion) return sesion;
  }

  return null;
}
