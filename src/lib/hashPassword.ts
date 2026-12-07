import crypto from 'crypto';

const KEY_LEN = 64;

export function hashearPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivado = crypto.scryptSync(password, salt, KEY_LEN).toString('hex');
  return `${salt}:${derivado}`;
}

export function verificarPasswordHash(
  password: string,
  hashAlmacenado: string
): boolean {
  if (!password || !hashAlmacenado || !hashAlmacenado.includes(':')) {
    return false;
  }

  const [salt, hashEsperado] = hashAlmacenado.split(':');
  if (!salt || !hashEsperado) {
    return false;
  }

  const derivadoBuffer = crypto.scryptSync(password, salt, KEY_LEN);
  const esperadoBuffer = Buffer.from(hashEsperado, 'hex');

  if (derivadoBuffer.length !== esperadoBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(derivadoBuffer, esperadoBuffer);
}
