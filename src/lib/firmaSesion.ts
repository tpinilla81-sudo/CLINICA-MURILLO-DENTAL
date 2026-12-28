import crypto from 'node:crypto';

/**
 * Firma y verificación de sesiones — MÓDULO ÚNICO.
 * Antes existían sesion.ts y firmaSesion.ts con dos secrets fallback distintos
 * y cookies incoherentes ('murillo_sesion' vs 'murillo_session'); ahora todo el
 * servidor usa este módulo y una única cookie: NOMBRE_COOKIE_SESION.
 */

export const NOMBRE_COOKIE_SESION = 'clinica_session';

export type RolApp = 'GESTOR' | 'PROFESIONAL';

export type SeccionApp =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas'
  | 'calendario'
  | 'catalogo'
  | 'inventario'
  | 'facturacion'
  | 'proceso'
  | 'consentimientos';

export const TODAS_LAS_SECCIONES: SeccionApp[] = [
  'agenda',
  'pacientes',
  'presupuestos',
  'operativa',
  'clinicas',
  'calendario',
  'catalogo',
  'inventario',
  'facturacion',
  'proceso',
  'consentimientos',
];

export interface SesionServidor {
  usuarioId: string;
  nombre: string;
  rol: RolApp;
  clinicasPermitidas: string[]; // [] en GESTOR = todas
  seccionesPermitidas: SeccionApp[];
  exp: number; // epoch ms — SIEMPRE se comprueba
}

const DURACION_SESION_MS = 1000 * 60 * 60 * 24 * 7; // 7 días

function obtenerSecretoFirma(): string {
  const secreto = process.env.SESSION_SECRET?.trim();
  if (secreto) return secreto;

  if (process.env.NODE_ENV === 'production') {
    // En producción NO se admite ningún secret por defecto: sin SESSION_SECRET
    // la app no puede emitir ni verificar tokens (evita tokens forjados).
    throw new Error(
      'SESSION_SECRET no está configurado. Genera uno con: openssl rand -base64 32'
    );
  }

  console.warn(
    '[sesion] Usando secret de desarrollo porque SESSION_SECRET no está definido. NO usar en producción.'
  );
  return 'secret-desarrollo-solo-entorno-local';
}

export function crearTokenSesion(
  payload: Omit<SesionServidor, 'exp'>
): { token: string; maxAgeSegundos: number } {
  const secreto = obtenerSecretoFirma();
  const payloadCompleto: SesionServidor = {
    ...payload,
    exp: Date.now() + DURACION_SESION_MS,
  };

  const dataB64 = Buffer.from(JSON.stringify(payloadCompleto), 'utf8').toString(
    'base64url'
  );
  const firma = crypto
    .createHmac('sha256', secreto)
    .update(dataB64)
    .digest('base64url');

  return {
    token: `${dataB64}.${firma}`,
    maxAgeSegundos: Math.floor(DURACION_SESION_MS / 1000),
  };
}

export function verificarTokenSesion(token: string): SesionServidor | null {
  try {
    const secreto = obtenerSecretoFirma();
    const partes = token.split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return null;

    const [dataB64, firmaRecibida] = partes;
    const firmaEsperada = crypto
      .createHmac('sha256', secreto)
      .update(dataB64)
      .digest('base64url');

    const bufRecibida = Buffer.from(firmaRecibida, 'utf8');
    const bufEsperada = Buffer.from(firmaEsperada, 'utf8');
    if (
      bufRecibida.length !== bufEsperada.length ||
      !crypto.timingSafeEqual(bufRecibida, bufEsperada)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(dataB64, 'base64url').toString('utf8')
    ) as Partial<SesionServidor>;

    if (!parsed.usuarioId || !parsed.rol) return null;
    if (typeof parsed.exp !== 'number' || Date.now() >= parsed.exp) return null;

    const rol: RolApp = parsed.rol === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL';
    const seccionesPermitidas: SeccionApp[] =
      rol === 'GESTOR'
        ? TODAS_LAS_SECCIONES
        : Array.isArray(parsed.seccionesPermitidas)
          ? parsed.seccionesPermitidas.filter((s): s is SeccionApp =>
              TODAS_LAS_SECCIONES.includes(s as SeccionApp)
            )
          : [];

    return {
      usuarioId: String(parsed.usuarioId),
      nombre: String(parsed.nombre || parsed.usuarioId),
      rol,
      clinicasPermitidas: Array.isArray(parsed.clinicasPermitidas)
        ? parsed.clinicasPermitidas.map(String)
        : [],
      seccionesPermitidas,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Secciones efectivas de un usuario leído de la BD (NO del token).
 * Replica la lógica de login + verificarTokenSesion: los roles de gestión
 * (ADMIN/GERENCIA en la BD → GESTOR en la app) siempre ven todas las
 * secciones; el resto (PROFESIONAL) ve su lista filtrada a secciones
 * conocidas. La usa /api/auth/sesion para refrescar permisos concedidos
 * después de que el usuario iniciara sesión.
 */
export function seccionesEfectivasDeUsuario(usuario: {
  rol: string; // RolUsuario de la BD: ADMIN | RECEPCION | ODONTOLOGO | AUXILIAR | GERENCIA
  seccionesPermitidas: string[];
}): SeccionApp[] {
  if (usuario.rol === 'ADMIN' || usuario.rol === 'GERENCIA') {
    return TODAS_LAS_SECCIONES;
  }
  return usuario.seccionesPermitidas.filter((s): s is SeccionApp =>
    TODAS_LAS_SECCIONES.includes(s as SeccionApp)
  );
}

export function opcionesCookieSesion(maxAgeSegundos: number) {
  // En producción la cookie viaja solo por HTTPS. Excepción documentada:
  // COOKIE_HTTP_LOCAL=1 permite el arranque en intranet/pruebas sin TLS
  // (la app siempre debería servirse con HTTPS por ser datos clínicos RGPD).
  const cookieSegura =
    process.env.NODE_ENV === 'production' && process.env.COOKIE_HTTP_LOCAL !== '1';

  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: cookieSegura,
    path: '/',
    maxAge: maxAgeSegundos,
  };
}
