
import type { Prisma } from '@prisma/client';

/**
 * CONSENTIMIENTOS INFORMADOS — lógica pura compartida (API, PDF y UI).
 *
 * Flujo: la ficha del paciente prepara una tanda (sesión) con una o varias
 * plantillas y los campos clínicos que rellena recepción; la tablet lee la
 * sesión por token/código, el paciente firma y el backend genera el PDF
 * consolidado final (plantilla + datos + campos clínicos + firma + fecha).
 */

/**
 * Bytes aleatorios con crypto de la plataforma (webcrypto en Node 18+ y en el
 * navegador): este módulo NO depende de node:crypto y puede importarse
 * también desde componentes de cliente (tipos y helpers puros).
 */
export function bytesAleatorios(n: number): Uint8Array {
  const b = new Uint8Array(n);
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(b);
  } else {
    for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  }
  return b;
}

// ---------------------------------------------------------------------------
// Definición de campos clínicos de una plantilla (JSONB "definicionCampos")
// ---------------------------------------------------------------------------

/** Valor listo para campos Json de Prisma (los interfaces no llevan firma de índice). */
export function comoJson<T>(valor: T): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(valor)) as Prisma.InputJsonValue;
}

export const TIPOS_CAMPO = ['texto', 'textoLargo', 'lista', 'fecha'] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];

export interface DefinicionCampo {
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  opcional: boolean;
  opciones?: string[];
  ayuda?: string;
}

export const MAX_CAMPOS_PLANTILLA = 12;
export const MAX_LONGITUD_VALOR = 300;

/** Normaliza y valida la definición de campos de una plantilla. */
export function normalizarDefinicionCampos(raw: unknown): {
  ok: boolean;
  campos: DefinicionCampo[];
  error?: string;
} {
  let lista: unknown[];
  if (typeof raw === 'string') {
    if (raw.trim()) {
      try {
        lista = JSON.parse(raw);
      } catch {
        return { ok: false, campos: [], error: 'La definición de campos no es un JSON válido.' };
      }
    } else {
      lista = []; // string con solo espacios = sin campos
    }
  } else if (Array.isArray(raw)) {
    lista = raw;
  } else if (raw === null || raw === undefined) {
    lista = [];
  } else {
    return { ok: false, campos: [], error: 'La definición de campos debe ser una lista JSON.' };
  }

  if (lista.length > MAX_CAMPOS_PLANTILLA) {
    return {
      ok: false,
      campos: [],
      error: `Una plantilla no puede tener más de ${MAX_CAMPOS_PLANTILLA} campos.`,
    };
  }

  const campos: DefinicionCampo[] = [];
  const clavesVistas = new Set<string>();
  for (const item of lista) {
    if (typeof item !== 'object' || item === null) {
      return { ok: false, campos: [], error: 'Cada campo debe ser un objeto { clave, etiqueta, tipo, opcional }.' };
    }
    const o = item as Record<string, unknown>;
    const clave = recortar(o.clave, 40);
    const etiqueta = recortar(o.etiqueta, 120);
    const tipoBruto = recortar(o.tipo, 20);
    // Case-insensible: acepta textoLargo, textolargo o TEXTOLARGO (pero
    // mantiene el canónico de TIPOS_CAMPO para la plantilla).
    const tipo = TIPOS_CAMPO.find((t) => t.toLowerCase() === tipoBruto.toLowerCase());

    if (!clave || !/^[a-zA-Z0-9_]+$/.test(clave)) {
      return {
        ok: false,
        campos: [],
        error: 'La clave del campo solo puede tener letras, números y guion bajo (ej. "piezas_dentales").',
      };
    }
    if (clavesVistas.has(clave)) {
      return { ok: false, campos: [], error: `La clave "${clave}" está repetida.` };
    }
    if (!etiqueta) {
      return { ok: false, campos: [], error: `El campo "${clave}" necesita una etiqueta para mostrarse en recepción.` };
    }
    if (!tipo) {
      return {
        ok: false,
        campos: [],
        error: `El tipo "${tipoBruto || '—'}" de "${clave}" no es válido (${TIPOS_CAMPO.join(' | ')}).`,
      };
    }
    const opcional = o.opcional === true || o.opcional === 'true';

    let opciones: string[] | undefined;
    if (tipo === 'lista') {
      const rawOpciones = Array.isArray(o.opciones) ? o.opciones : [];
      opciones = rawOpciones.map((x) => recortar(x, 120)).filter(Boolean);
      if (opciones.length < 1) {
        return { ok: false, campos: [], error: `El campo de lista "${clave}" necesita al menos una opción.` };
      }
    }

    clavesVistas.add(clave);
    campos.push({
      clave,
      etiqueta,
      tipo,
      opcional,
      ...(opciones ? { opciones } : {}),
      ...(recortar(o.ayuda, 200) ? { ayuda: recortar(o.ayuda, 200) } : {}),
    });
  }

  return { ok: true, campos };
}

/** Normaliza los valores que rellena recepción contra la definición de la plantilla. */
export function normalizarValoresCampos(
  definicion: DefinicionCampo[],
  valores: unknown
): { ok: boolean; valores: Record<string, string>; error?: string; campo?: string } {
  const limpios: Record<string, string> = {};
  const entrada: Record<string, unknown> =
    valores && typeof valores === 'object' && !Array.isArray(valores)
      ? (valores as Record<string, unknown>)
      : {};

  for (const def of definicion) {
    const bruto = entrada[def.clave];
    const valor = typeof bruto === 'string' ? bruto.trim().slice(0, MAX_LONGITUD_VALOR) : '';

    if (!valor) {
      if (!def.opcional) {
        return { ok: false, valores: {}, campo: def.clave, error: `Falta el campo obligatorio «${def.etiqueta}».` };
      }
      continue;
    }
    if (def.tipo === 'lista' && def.opciones && !def.opciones.includes(valor)) {
      return {
        ok: false,
        valores: {},
        campo: def.clave,
        error: `El valor de «${def.etiqueta}» no está entre las opciones permitidas.`,
      };
    }
    if (def.tipo === 'fecha' && !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return {
        ok: false,
        valores: {},
        campo: def.clave,
        error: `«${def.etiqueta}» debe ser una fecha (YYYY-MM-DD).`,
      };
    }
    limpios[def.clave] = valor;
  }

  // Claves desconocidas: se descartan (la plantilla manda).
  return { ok: true, valores: limpios };
}

// ---------------------------------------------------------------------------
// Paciente: edad y snapshot para el PDF consolidado
// ---------------------------------------------------------------------------

export interface PatientSnapshot {
  nombre: string;
  apellidos: string;
  dniNie: string;
  fechaNacimiento: string; // YYYY-MM-DD o ''
  edad: number | null;
  direccion: string;
  poblacion: string;
  telefono: string;
  email: string;
  numHistoria: string;
  tutorNombre: string;
  tutorDni: string;
  // Contexto de la visita (solo cuando la tanda nace de la AGENDA): quedan
  // congelados en el snapshot igual que los datos del paciente y se pueden
  // estampar en los huecos del PDF («Profesional que atiende», «Fecha de la
  // visita») y en la página de constancia del consolidado.
  doctorNombre?: string;
  fechaVisita?: string; // dd/mm/yyyy
  firmanteRol: string; // PACIENTE | TUTOR_LEGAL
  firmanteNombre: string;
}

/** Edad en años a partir de la fecha de nacimiento (o null si no hay fecha). */
export function calcularEdad(
  fechaNacimiento: Date | string | null | undefined,
  hoy: Date
): number | null {
  if (!fechaNacimiento) return null;
  const f = fechaNacimiento instanceof Date ? fechaNacimiento : new Date(fechaNacimiento);
  if (Number.isNaN(f.getTime())) return null;
  let edad = hoy.getFullYear() - f.getFullYear();
  const mes = hoy.getMonth() - f.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < f.getDate())) edad--;
  return edad < 0 || edad > 130 ? null : edad;
}

export function fechaNacimientoISO(f: Date | null | undefined): string {
  if (!f || !(f instanceof Date) || Number.isNaN(f.getTime())) return '';
  const y = f.getFullYear();
  const m = String(f.getMonth() + 1).padStart(2, '0');
  const d = String(f.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ---------------------------------------------------------------------------
// HUECOS DEL PDF RELLENADOS CON LOS DATOS DEL PACIENTE: la implementación
// vive en @/lib/huecos (módulo PURO, sin Prisma, importable también desde
// el navegador en el editor del gestor) y se reexporta aquí para que el
// servidor siga importándolo todo desde @/lib/consentimientos.
// ---------------------------------------------------------------------------
export * from '@/lib/huecos';

export const ROLES_FIRMANTE = ['PACIENTE', 'TUTOR_LEGAL'] as const;
export type RolFirmante = (typeof ROLES_FIRMANTE)[number];

export function rolFirmanteValido(valor: unknown): valor is RolFirmante {
  return valor === 'PACIENTE' || valor === 'TUTOR_LEGAL';
}

/** ¿Es menor de edad? (los menores firman siempre el tutor/representante). */
export function esMenorDeEdad(edad: number | null): boolean {
  return edad !== null && edad < 18;
}

// ---------------------------------------------------------------------------
// Token y código corto de la sesión (lo que se teclea en la tablet)
// ---------------------------------------------------------------------------

const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I/L ni vocales ruidosas

/** Token largo aleatorio (48 hex) que viaja en la URL de la tablet. */
export function generarTokenSesion(bytes: Uint8Array = bytesAleatorios(24)): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Código corto legible XXXX-XXXX para teclear en la tablet. */
export function generarCodigoSesion(bytes: Uint8Array = bytesAleatorios(4)): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  const base = BigInt(ALFABETO_CODIGO.length);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out = ALFABETO_CODIGO[Number(n % base)] + out;
    n = n / base;
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export const CADUCIDAD_SESION_MS = 24 * 60 * 60 * 1000; // 24 h

/** ¿La sesión sigue siendo utilizable por la tablet? */
export function sesionViva(estado: string, createdAt: Date, ahora: Date): boolean {
  if (estado !== 'PENDIENTE' && estado !== 'EN_CURSO') return false;
  return ahora.getTime() - createdAt.getTime() <= CADUCIDAD_SESION_MS;
}

// ---------------------------------------------------------------------------
// Texto, fechas y nombres de archivo
// ---------------------------------------------------------------------------

export function recortar(valor: unknown, max = 120): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

/** Fecha/hora en formato español para el PDF y la ficha: 11/12/2026 16:32 */
export function formatoFechaHoraEs(f: Date): string {
  const dia = String(f.getDate()).padStart(2, '0');
  const mes = String(f.getMonth() + 1).padStart(2, '0');
  const h = String(f.getHours()).padStart(2, '0');
  const m = String(f.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${f.getFullYear()} ${h}:${m}`;
}

/** Nombre de archivo seguro y ASCII para Content-Disposition. */
export function nombreArchivoConsentimiento(
  plantillaNombre: string,
  paciente: { nombre: string; apellidos: string },
  firmadoAt: Date
): string {
  const limpia = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const y = firmadoAt.getFullYear();
  const mo = String(firmadoAt.getMonth() + 1).padStart(2, '0');
  const d = String(firmadoAt.getDate()).padStart(2, '0');
  const h = String(firmadoAt.getHours()).padStart(2, '0');
  const mi = String(firmadoAt.getMinutes()).padStart(2, '0');
  const base = [
    'Consentimiento',
    limpia(plantillaNombre),
    limpia(paciente.nombre),
    limpia(paciente.apellidos),
  ]
    .filter(Boolean)
    .join('_');
  return `${base}_${y}${mo}${d}-${h}${mi}.pdf`;
}

// ---------------------------------------------------------------------------
// PDF: límites y sanado de texto (fuentes estándar = WinAnsi)
// ---------------------------------------------------------------------------

export const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB por plantilla (base64 ≈ 4 MB, dentro del límite de Vercel)
export const MAX_FIRMA_PNG_BYTES = 2 * 1024 * 1024; // 2 MB para el PNG de la firma

/**
 * Deja el texto en el rango que soportan las fuentes estándar de pdf-lib
 * (WinAnsi ≈ latin-1): acentos, ñ, ·, «» y ° se conservan; el resto
 * problemático se sustituye o se quita para que nunca rompa la codificación.
 */
export function sanearTextoWinAnsi(texto: string): string {
  const mapa: Record<string, string> = {
    '—': '-',
    '–': '-',
    '─': '-',
    '…': '...',
    '\u2018': "'",
    '\u2019': "'",
    '\u201C': '"',
    '\u201D': '"',
    '→': '->',
    '←': '<-',
    '✓': 'OK',
    '\t': '    ',
  };
  let salida = '';
  for (const ch of texto) {
    if (mapa[ch] !== undefined) {
      salida += mapa[ch];
      continue;
    }
    const code = ch.codePointAt(0) ?? 63;
    if (ch === '\n' || ch === '\r') continue; // el troceado de líneas lo hace el generador
    if (code === 0x2028 || code === 0x2029) continue;
    // WinAnsi cubre 0x20-0xFF (con huecos 0x81/0x8D/0x8F/0x90/0x9D): se sustituyen.
    if (code >= 0x20 && code <= 0xff && ![0x81, 0x8d, 0x8f, 0x90, 0x9d].includes(code)) {
      salida += ch;
    } else if (code >= 0x100) {
      // Letras latinas acentuadas raras → sin acento; resto no latino → guion.
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      salida += /^[\u0020-\u00ff]+$/.test(base) ? base : '-';
    } else {
      salida += '?';
    }
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Sugerencias de plantillas por VISITA (agenda → tablet)
// ---------------------------------------------------------------------------

export const MAX_PALABRAS_CLAVE = 10;
export const MAX_LONGITUD_PALABRA_CLAVE = 40;

/** Minúsculas, sin acentos y con espacios colapsados (para comparar términos). */
export function normalizarTextoVisita(texto: string): string {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza las palabras clave de una plantilla (JSON array o texto separado
 * por comas/puntos y coma/saltos). Devuelve los términos ya normalizados y
 * sin duplicados; en caso de exceder el límite devuelve error para que el
 * gestor los ajuste.
 */
export function normalizarPalabrasClave(raw: unknown): {
  ok: boolean;
  palabras: string[];
  error?: string;
} {
  let lista: unknown[];
  if (typeof raw === 'string') {
    lista = raw.split(/[,;\n]/);
  } else if (Array.isArray(raw)) {
    lista = raw;
  } else if (raw === null || raw === undefined) {
    lista = [];
  } else {
    return {
      ok: false,
      palabras: [],
      error: 'Las palabras clave deben ser una lista o un texto separado por comas.',
    };
  }

  const palabras: string[] = [];
  for (const item of lista) {
    if (typeof item !== 'string') continue;
    const normalizada = normalizarTextoVisita(item.trim().slice(0, MAX_LONGITUD_PALABRA_CLAVE));
    if (!normalizada) continue;
    if (palabras.includes(normalizada)) continue;
    palabras.push(normalizada);
  }

  if (palabras.length > MAX_PALABRAS_CLAVE) {
    return {
      ok: false,
      palabras: [],
      error: `Máximo ${MAX_PALABRAS_CLAVE} palabras clave por plantilla.`,
    };
  }
  return { ok: true, palabras };
}

/** ¿Alguna palabra clave de la plantilla aparece dentro del texto de la visita? */
export function plantillaCoincideVisita(palabrasClave: string[], textoVisitaNormalizado: string): boolean {
  if (palabrasClave.length === 0 || !textoVisitaNormalizado) return false;
  return palabrasClave.some((p) => textoVisitaNormalizado.includes(p));
}
