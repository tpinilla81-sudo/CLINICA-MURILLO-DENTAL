import crypto from 'crypto';

const SECRETO_DEFECTO = 'secreto-desarrollo-cambiar-en-produccion';

function obtenerSecreto(): string {
  return process.env.SESSION_SECRET || SECRETO_DEFECTO;
}

function firmarTexto(texto: string): string {
  return crypto
    .createHmac('sha256', obtenerSecreto())
    .update(texto)
    .digest('base64url');
}

export function crearTokenFirmado<T extends object>(payload: T): string {
  const datosBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const firma = firmarTexto(datosBase64);
  return `${datosBase64}.${firma}`;
}

export function verificarTokenFirmado<T>(token: string): T | null {
  if (!token || !token.includes('.')) return null;

  const [datosBase64, firmaRecibida] = token.split('.');
  if (!datosBase64 || !firmaRecibida) return null;

  const firmaEsperada = firmarTexto(datosBase64);
  const bufRecibida = Buffer.from(firmaRecibida, 'utf8');
  const bufEsperada = Buffer.from(firmaEsperada, 'utf8');

  if (bufRecibida.length !== bufEsperada.length) return null;
  if (!crypto.timingSafeEqual(bufRecibida, bufEsperada)) return null;

  try {
    const json = Buffer.from(datosBase64, 'base64url').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}
