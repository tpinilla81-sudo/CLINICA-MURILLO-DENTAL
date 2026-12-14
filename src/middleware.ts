import { NextRequest, NextResponse } from 'next/server';

/**
 * Middleware de protección (antes NO existía: ninguna ruta estaba protegida
 * en servidor). Verifica la firma HMAC-SHA256 de la cookie de sesión con
 * Web Crypto (compatible con el runtime de middleware) y redirige:
 *   - páginas sin sesión válida → / (login)
 *   - /api/* sin sesión válida → 401 (excepto /api/auth/login y
 *     /api/auth/cuentas)
 *   - /api/cron/* se autentica con CRON_SECRET (Bearer o ?clave=),
 *     porque el cron de Vercel llama SIN cookie de sesión.
 *   - EXCEPCIÓN TABLET: la ruta pública /tablet-firma (kiosco para que el
 *     paciente firme consentimientos) y sus dos APIs se sirven SIN sesión;
 *     se autentican con el token/código aleatorio de la sesión de firma
 *     (SesionConsentimiento.token), que caduca a las 24 h. La propia ruta
 *     vuelve a validar el token contra la base de datos (defensa en
 *     profundidad). El resto de /api/consentimientos/* SÍ exige sesión.
 */

const NOMBRE_COOKIE_SESION = 'clinica_session';

// Rutas accesibles sin sesión.
const PAGINAS_PUBLICAS = new Set(['/', '/tablet-firma']);
const APIS_PUBLICAS = new Set([
  '/api/auth/login',
  '/api/auth/cuentas', // listado de cuentas activas para el selector del login
  '/api/consentimientos/tablet', // sesión de firma activa (por token/código)
  '/api/consentimientos/tablet/pdf', // PDF base del documento actual (por token)
  '/api/consentimientos/tablet/proxima', // modo recepción: sondeo de tanda nueva (solo código corto)
]);
const PREFIJO_CRON = '/api/cron/';

/** ¿Lleva el CRON_SECRET de Vercel (Bearer o ?clave=)? Solo para /api/cron/*. */
function esLlamadaCronValida(req: NextRequest): boolean {
  const secreto = process.env.CRON_SECRET?.trim() ?? '';
  if (!secreto) return false;
  const bearer = req.headers.get('authorization') ?? '';
  const clave = req.nextUrl.searchParams.get('clave') ?? '';
  return bearer === `Bearer ${secreto}` || clave === secreto;
}

function base64UrlABytes(valor: string): Uint8Array<ArrayBuffer> {
  const base64 = valor.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(base64);
  const buffer = new ArrayBuffer(binario.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

async function verificarTokenEnMiddleware(
  token: string,
  secreto: string
): Promise<boolean> {
  try {
    const partes = token.split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return false;

    const [datosB64, firmaB64] = partes;
    const encoder = new TextEncoder();
    const clave = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secreto),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const firmaValida = await crypto.subtle.verify(
      'HMAC',
      clave,
      base64UrlABytes(firmaB64),
      encoder.encode(datosB64)
    );
    if (!firmaValida) return false;

    const payload = JSON.parse(atob(datosB64.replace(/-/g, '+').replace(/_/g, '/'))) as {
      usuarioId?: string;
      rol?: string;
      exp?: number;
    };

    if (!payload.usuarioId || !payload.rol) return false;
    if (typeof payload.exp !== 'number' || Date.now() >= payload.exp) return false;

    return true;
  } catch {
    return false;
  }
}

/**
 * ¿El token tiene FIRMA VÁLIDA y solo está CADUCADO (exp pasado)?
 * Las sesiones caducadas son ruido normal (pestaña olvidada): el middleware
 * las corta igual que siempre. Una cookie manipulada o corrupta (firma
 * incorrecta, estructura rota...) sí es señal de seguridad: se deja pasar
 * para que autorizarPeticionApi la rechace y quede registrada en el log de
 * auditoría como ACCESO_DENEGADO (el edge no puede abrir la base de datos,
 * el handler sí).
 */
async function esTokenSoloCaducado(token: string, secreto: string): Promise<boolean> {
  try {
    const partes = token.split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return false;

    const [datosB64, firmaB64] = partes;
    const encoder = new TextEncoder();
    const clave = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secreto),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const firmaValida = await crypto.subtle.verify(
      'HMAC',
      clave,
      base64UrlABytes(firmaB64),
      encoder.encode(datosB64)
    );
    if (!firmaValida) return false;

    const payload = JSON.parse(atob(datosB64.replace(/-/g, '+').replace(/_/g, '/'))) as {
      exp?: number;
    };
    return typeof payload.exp === 'number' && Date.now() >= payload.exp;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const esApi = pathname.startsWith('/api/');
  const secreto = process.env.SESSION_SECRET?.trim() ?? '';

  const token = req.cookies.get(NOMBRE_COOKIE_SESION)?.value;
  let sesionValida = false;
  if (token && secreto) {
    sesionValida = await verificarTokenEnMiddleware(token, secreto);
  }

  if (esApi) {
    if (APIS_PUBLICAS.has(pathname)) return NextResponse.next();
    // El cron de Vercel (recordatorios automáticos) llega sin cookie: se
    // autentica con el CRON_SECRET en cabecera o query. La propia ruta
    // vuelve a verificarlo (defensa en profundidad).
    if (pathname.startsWith(PREFIJO_CRON) && esLlamadaCronValida(req)) {
      return NextResponse.next();
    }
    if (!sesionValida) {
      // Cookie presente pero inválida: si NO es una mera caducidad, se
      // deja pasar para que la ruta la rechace con ACCESO_DENEGADO
      // registrado en auditoría (defensa en profundidad: todas las APIs
      // no públicas re-verifican la sesión con autorizarPeticionApi).
      if (token && !(await esTokenSoloCaducado(token, secreto))) {
        return NextResponse.next();
      }
      return NextResponse.json(
        { ok: false, error: 'No autenticado. Inicia sesión de nuevo.' },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  if (PAGINAS_PUBLICAS.has(pathname)) {
    // Con sesión válida, la página de login manda directamente al panel.
    // /tablet-firma NUNCA redirige: es el kiosco del paciente (recepción la
    // abre con su propia sesión iniciada y no debe salir de la tablet).
    if (pathname === '/' && sesionValida) {
      const url = req.nextUrl.clone();
      url.pathname = '/gestor';
      url.search = '';
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (!sesionValida) {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Los workers de pdf.js (lector de consentimientos en la tablet) son
  // estáticos de biblioteca: se excluyen igual que _next/static.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|logo-clinica.svg|pdf\\.worker.*\\.mjs).*)'],
};
