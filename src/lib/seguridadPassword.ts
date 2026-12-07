import crypto from 'node:crypto';

export function hashearPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verificarPassword(password: string, passwordHashGuardado: string): boolean {
  const partes = passwordHashGuardado.split(':');
  if (partes.length !== 2) return false;

  const [salt, hashOriginalHex] = partes;
  if (!salt || !hashOriginalHex) return false;

  const hashCalculado = crypto.scryptSync(password, salt, 64);
  const hashOriginal = Buffer.from(hashOriginalHex, 'hex');

  if (hashCalculado.length !== hashOriginal.length) return false;
  return crypto.timingSafeEqual(hashCalculado, hashOriginal);
}
