
// ============================================================================
// BD DE CONSENTIMIENTOS DE LA EMPRESA — lógica PURA compartida (API + UI).
//
// La sección aislada «Consentimientos» funciona así:
//   1. Se sube el documento de ORIGEN (PDF, imagen o DOCX) de otro
//      proveedor/clínica.
//   2. Se extrae su texto (consentimientosBdArchivo.ts, servidor) y aquí se
//      DETECTA la identidad de la clínica de origen (nombre, razón social,
//      CIF, dirección, teléfonos, emails, webs).
//   3. Se proponen REEMPLAZOS con los datos de la EMPRESA (una sola
//      identidad: todas las clínicas pertenecen a la misma empresa): solo se
//      sustituyen esas ristras exactas — el texto clínico queda intacto.
//   4. La UI muestra el DIFF (original vs adaptado) y una vista previa
//      EDITABLE antes de guardar; cada reemplazo queda registrado
//      (trazabilidad) junto a quién adaptó el documento y cuándo.
//   5. El documento se guarda UNA vez en la BD común de la empresa y se
//      marca con un TICK por clínica en cuáles sirve (snapshot `clinicas`).
//
// Este módulo NO importa Prisma ni dependencias de Node: se usa igual en
// servidor (rutas /api/consentimientos/bd) y en cliente (sección UI).
// ============================================================================

// ---------------------------------------------------------------------------
// Estados y transiciones
// ---------------------------------------------------------------------------

export const ESTADOS_CONSENTIMIENTO = ['BORRADOR', 'VIGENTE', 'ARCHIVADO'] as const;
export type EstadoConsentimientoBd = (typeof ESTADOS_CONSENTIMIENTO)[number];

export function esEstadoConsentimiento(valor: unknown): valor is EstadoConsentimientoBd {
  return typeof valor === 'string' && (ESTADOS_CONSENTIMIENTO as readonly string[]).includes(valor);
}

/**
 * Transiciones permitidas del ciclo de vida:
 *   BORRADOR  → VIGENTE (publicar) | ARCHIVADO (descartar)
 *   VIGENTE   → BORRADOR (retirar para editar) | ARCHIVADO (retirar del uso)
 *   ARCHIVADO → BORRADOR (recuperar)
 */
export const TRANSICIONES_ESTADO: Record<EstadoConsentimientoBd, EstadoConsentimientoBd[]> = {
  BORRADOR: ['VIGENTE', 'ARCHIVADO'],
  VIGENTE: ['BORRADOR', 'ARCHIVADO'],
  ARCHIVADO: ['BORRADOR'],
};

export function transicionEstadoValida(
  desde: EstadoConsentimientoBd,
  hasta: EstadoConsentimientoBd
): boolean {
  return TRANSICIONES_ESTADO[desde].includes(hasta);
}

// ---------------------------------------------------------------------------
// Identidad de la EMPRESA (con la que se adaptan los documentos)
// ---------------------------------------------------------------------------

/**
 * Identidad de la EMPRESA usada por el conversor: es ÚNICA porque todas las
 * clínicas pertenecen a la misma empresa (fila `IdentidadEmpresa`).
 */
export interface IdentidadEmpresa {
  nombre: string; // nombre comercial ('' si no está definido)
  razonSocial: string;
  cif: string;
  direccion: string;
  ciudad: string;
  telefono: string;
  email: string;
  logoUrl: string;
}

export const CAMPOS_IDENTIDAD = [
  'nombre',
  'razonSocial',
  'cif',
  'direccion',
  'telefono',
  'email',
  'web',
  'personalizado',
] as const;
export type CampoIdentidad = (typeof CAMPOS_IDENTIDAD)[number];

export const ETIQUETAS_CAMPO: Record<CampoIdentidad, string> = {
  nombre: 'Nombre comercial',
  razonSocial: 'Razón social',
  cif: 'CIF / NIF',
  direccion: 'Dirección',
  telefono: 'Teléfono',
  email: 'Email de contacto',
  web: 'Web',
  personalizado: 'Personalizado',
};

// ---------------------------------------------------------------------------
// Propuestas de reemplazo y cambios aplicados (trazabilidad)
// ---------------------------------------------------------------------------

export interface PropuestaReemplazo {
  campo: CampoIdentidad;
  /** Ristra EXACTA tal como aparece en el documento de origen. */
  original: string;
  /** Valor de la clínica activa que la sustituye (editable). */
  reemplazo: string;
  /** Nº de veces que aparece en el texto original. */
  ocurrencias: number;
  /** La propuesta viene marcada; el gestor puede desmarcarla. */
  activa: boolean;
}

export interface CambioIdentidad {
  campo: CampoIdentidad;
  original: string;
  reemplazo: string;
  ocurrencias: number;
}

export function esPropuestaValida(p: PropuestaReemplazo): boolean {
  return (
    p.activa &&
    p.original.trim().length > 0 &&
    p.reemplazo.trim().length > 0 &&
    p.original !== p.reemplazo
  );
}

// ---------------------------------------------------------------------------
// Detección de identidad en el texto de origen
// ---------------------------------------------------------------------------

/** Ristra "candidata" a nombre comercial: líneas que empiezan como un centro. */
const RE_LINEA_NOMBRE =
  /^\s*(?:cl[íi]nica|centro|instituto|gabinete|unidad|hospital|consultorio)\b.{2,90}$/i;

/** Línea con forma societaria (S.L., S.A., S.L.P., S.A.U., SCP...). */
const RE_LINEA_RAZON_SOCIAL =
  /\bS\.?\s?[AL]\.?\s?P?\.?\b|\bS\.?\s?A\.?\s?U?\.?\b|\bSCP\b|\bS\.?L\.?\b/i;

/** Dirección: línea que empieza por un tipo de vía español. */
const RE_LINEA_DIRECCION =
  /^\s*(?:(?:calle|c\/|c\.\s|avda?\.?|avenida|paseo|plaza|camino|carretera|ctra\.?|ronda|bulevar|blvr\.?|v[íi]a|glorieta|pol[íi]gono)\b.{4,110})/i;

/** CIF/NIF español: letra societaria+7 dígitos+control (con guion o espacio
 *  opcional, p. ej. «B-87654321»), 8 dígitos+letra o NIE. */
const RE_CIF_NIF =
  /(?<![A-Za-z0-9])(?:[A-HJNP-SUVW][-\s]?\d{7}[0-9A-J]|[-\s]?\d{8}[A-HJ-NP-TV-Z]|[XYZ][-\s]?\d{7}[A-HJ-NP-TV-Z])(?![A-Za-z0-9])/g;

/** Teléfono español: opcional +34 y 9 dígitos con separadores habituales. */
const RE_TELEFONO =
  /(?<!\d)(?:\+34[\s.-]?)?[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}(?!\d)/g;

const RE_EMAIL = /[^\s<>()[\]{},;:"']+@[^\s<>()[\]{},;:"']+\.[A-Za-z]{2,}/g;
const RE_WEB = /(?<![A-Za-z0-9])(?:https?:\/\/|www\.)[^\s<>()[\]{},;"']+/g;

function contarOcurrencias(texto: string, ristra: string): number {
  if (!ristra) return 0;
  let n = 0;
  let i = texto.indexOf(ristra);
  while (i !== -1) {
    n++;
    i = texto.indexOf(ristra, i + ristra.length);
  }
  return n;
}

function unicos(valores: string[]): string[] {
  const vistos = new Set<string>();
  return valores.filter((v) => {
    const clave = v.trim();
    if (!clave || vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/** ¿Parece un NIF de persona física (8 dígitos + letra) y no un CIF? */
function pareceNifPersona(valor: string): boolean {
  return /^\d{8}[A-HJ-NP-TV-Z]$/.test(valor);
}

export interface DeteccionIdentidad {
  propuestas: PropuestaReemplazo[];
  /** Campos de identidad que NO se han podido rellenar con datos de clínica. */
  avisos: string[];
}

/**
 * Detecta las ristras de identidad de la clínica de ORIGEN dentro del texto
 * extraído y propone el reemplazo por los datos de la EMPRESA.
 *
 * La detección es conservadora: solo marca como «CIF» lo que tiene formato
 * de documento fiscal español (y NO es un NIF de persona, que puede ser del
 * paciente), y solo propone líneas de dirección con tipo de vía conocido.
 * El gestor siempre puede añadir pares personalizados o desmarcar propuestas.
 */
export function detectarIdentidad(
  texto: string,
  empresa: IdentidadEmpresa
): DeteccionIdentidad {
  const propuestas: PropuestaReemplazo[] = [];
  const avisos: string[] = [];
  const lineas = (texto || '').split(/\r?\n/);

  const añadir = (
    campo: CampoIdentidad,
    original: string,
    reemplazo: string
  ) => {
    const limpio = original.trim().slice(0, 160);
    if (!limpio) return;
    const ocurrencias = contarOcurrencias(texto, limpio);
    if (ocurrencias === 0) return;
    if (propuestas.some((p) => p.original === limpio)) return;
    propuestas.push({
      campo,
      original: limpio,
      reemplazo: reemplazo.slice(0, 160),
      ocurrencias,
      activa: reemplazo.trim().length > 0,
    });
  };

  // --- CIF / NIF fiscal (se excluyen los NIF de persona física, que en un
  // consentimiento suelen ser los del paciente/doctor, no la clínica).
  const cifs = unicos((texto.match(RE_CIF_NIF) || []).map((v) => v.trim()));
  for (const cif of cifs) {
    if (pareceNifPersona(cif)) continue;
    añadir('cif', cif, empresa.cif);
  }
  if (cifs.length > 0 && !empresa.cif) {
    avisos.push(
      'La empresa no tiene CIF guardado: complétalo en «Identidad de la empresa» o escribe el reemplazo a mano.'
    );
  }

  // --- Teléfonos
  const telefonos = unicos((texto.match(RE_TELEFONO) || []).map((v) => v.trim()));
  for (const tel of telefonos) {
    añadir('telefono', tel, empresa.telefono);
  }

  // --- Emails y webs de contacto
  const emails = unicos((texto.match(RE_EMAIL) || []).map((v) => v.trim()));
  for (const mail of emails) {
    añadir('email', mail, empresa.email);
  }
  const webs = unicos((texto.match(RE_WEB) || []).map((v) => v.trim().replace(/[.,;:]$/, '')));
  for (const web of webs) {
    // Sin campo «web» en la identidad: la propuesta queda preparada
    // pero desactivada hasta que el gestor escriba el reemplazo.
    añadir('web', web, '');
  }

  // --- Direcciones (líneas con tipo de vía)
  const direcciones = unicos(
    lineas.filter((l) => RE_LINEA_DIRECCION.test(l)).map((l) => l.trim().slice(0, 160))
  );
  const direccionEmpresa = [empresa.direccion, empresa.ciudad]
    .filter((x) => x && x.trim())
    .join(', ');
  for (const dir of direcciones) {
    añadir('direccion', dir, direccionEmpresa);
  }
  if (direcciones.length > 0 && !direccionEmpresa) {
    avisos.push(
      'La empresa no tiene dirección guardada: complétala en «Identidad de la empresa» para poder reemplazar las direcciones del documento.'
    );
  }

  // --- Razón social (líneas con forma societaria que no sean ya direcciones)
  const razones = unicos(
    lineas
      .filter((l) => RE_LINEA_RAZON_SOCIAL.test(l) && !RE_LINEA_DIRECCION.test(l))
      .map((l) => l.trim().slice(0, 160))
  );
  for (const razon of razones) {
    añadir('razonSocial', razon, empresa.razonSocial || empresa.nombre);
  }
  if (razones.length > 0 && !empresa.razonSocial) {
    avisos.push(
      'La empresa no tiene razón social guardada: se usará el nombre comercial como reemplazo hasta que la completes en «Identidad de la empresa».'
    );
  }

  // --- Nombre comercial (líneas «Clínica...», «Centro...»...)
  const nombres = unicos(
    lineas
      .filter((l) => RE_LINEA_NOMBRE.test(l))
      .map((l) => l.trim().slice(0, 160))
      // una línea «Clínica Dental Ejemplo S.L.» ya está cubierta como razón social
      .filter((l) => !razones.includes(l))
  );
  for (const nombre of nombres) {
    añadir('nombre', nombre, empresa.nombre);
  }

  return { propuestas, avisos };
}

// ---------------------------------------------------------------------------
// Aplicación de reemplazos (SOLO las ristras de identidad; nada más cambia)
// ---------------------------------------------------------------------------

export interface ResultadoReemplazo {
  texto: string;
  cambios: CambioIdentidad[];
}

/**
 * Sustituye en el texto original cada ristra de identidad marcada por su
 * reemplazo. Se ordenan de la más larga a la más corta para que una ristra
 * que contiene a otra no se reemplace a medias. El resto del texto —todo el
 * contenido clínico— se copia byte a byte.
 */
export function aplicarReemplazos(
  texto: string,
  propuestas: PropuestaReemplazo[]
): ResultadoReemplazo {
  const activas = propuestas
    .filter(esPropuestaValida)
    .sort((a, b) => b.original.length - a.original.length);

  let salida = texto;
  const cambios: CambioIdentidad[] = [];
  for (const p of activas) {
    const antes = salida;
    salida = salida.split(p.original).join(p.reemplazo);
    const ocurrencias = contarOcurrencias(antes, p.original);
    if (ocurrencias > 0) {
      cambios.push({
        campo: p.campo,
        original: p.original,
        reemplazo: p.reemplazo,
        ocurrencias,
      });
    }
  }
  return { texto: salida, cambios };
}

// ---------------------------------------------------------------------------
// Diff línea a línea (LCS) + resaltado del tramo cambiado dentro de la línea
// ---------------------------------------------------------------------------

export type TipoLineaDiff = 'igual' | 'eliminada' | 'nueva';

export interface LineaDiff {
  tipo: TipoLineaDiff;
  original?: string;
  adaptada?: string;
}

const MAX_LINEAS_DIFF = 1500;

function lcsLineas(a: string[], b: string[]): LineaDiff[] {
  const n = a.length;
  const m = b.length;
  // Tabla LCS (n+1) x (m+1); con el tope de MAX_LINEAS_DIFF esto es pequeño.
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const salida: LineaDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      salida.push({ tipo: 'igual', original: a[i], adaptada: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      salida.push({ tipo: 'eliminada', original: a[i] });
      i++;
    } else {
      salida.push({ tipo: 'nueva', adaptada: b[j] });
      j++;
    }
  }
  while (i < n) salida.push({ tipo: 'eliminada', original: a[i++] });
  while (j < m) salida.push({ tipo: 'nueva', adaptada: b[j++] });
  return salida;
}

/** Diff de líneas entre el texto original y el adaptado (para la vista Diff). */
export function calcularDiff(original: string, adaptado: string): LineaDiff[] {
  const a = (original || '').split(/\r?\n/);
  const b = (adaptado || '').split(/\r?\n/);
  if (a.length > MAX_LINEAS_DIFF || b.length > MAX_LINEAS_DIFF) {
    // Documento enorme: comparación por índice (suficiente para revisar).
    const salida: LineaDiff[] = [];
    const max = Math.max(a.length, b.length);
    for (let k = 0; k < max; k++) {
      if (k < a.length && k < b.length && a[k] === b[k]) {
        salida.push({ tipo: 'igual', original: a[k], adaptada: b[k] });
      } else {
        if (k < a.length) salida.push({ tipo: 'eliminada', original: a[k] });
        if (k < b.length) salida.push({ tipo: 'nueva', adaptada: b[k] });
      }
    }
    return salida;
  }
  return lcsLineas(a, b);
}

export interface TramoResaltado {
  prefijo: string;
  cambioOriginal: string;
  cambioAdaptado: string;
  sufijo: string;
}

/** Marca el tramo central que cambia entre dos versiones de una línea. */
export function resaltarCambio(original: string, adaptada: string): TramoResaltado {
  const a = original || '';
  const b = adaptada || '';
  let inicio = 0;
  const finComun = Math.min(a.length, b.length);
  while (inicio < finComun && a[inicio] === b[inicio]) inicio++;
  let finA = a.length;
  let finB = b.length;
  while (finA > inicio && finB > inicio && a[finA - 1] === b[finB - 1]) {
    finA--;
    finB--;
  }
  return {
    prefijo: a.slice(0, inicio),
    cambioOriginal: a.slice(inicio, finA),
    cambioAdaptado: b.slice(inicio, finB),
    sufijo: a.slice(finA),
  };
}

// ---------------------------------------------------------------------------
// Tratamientos enlazados (selector de enlace por tratamiento)
// ---------------------------------------------------------------------------

export interface TratamientoEnlazado {
  id: string;
  codigo: string;
  nombre: string;
}

export const MAX_TRATAMIENTOS_CONSENTIMIENTO = 20;

// ---------------------------------------------------------------------------
// TICKS por clínica (en qué clínicas de la empresa SIRVE el consentimiento)
// ---------------------------------------------------------------------------

/** Snapshot de una clínica marcada con tick: [{ id, codigo, nombre }]. */
export interface ClinicaHabilitada {
  id: string;
  codigo: string;
  nombre: string;
}

/**
 * Valida los ids de clínica con tic contra las clínicas existentes y
 * devuelve el snapshot (mismo patrón que los tratamientos enlazados).
 */
export function normalizarClinicas(
  ids: unknown,
  clinicas: { id: string; codigo: string; nombre: string }[]
): { ok: boolean; clinicas: ClinicaHabilitada[]; error?: string } {
  let lista: unknown[] = [];
  if (Array.isArray(ids)) lista = ids;
  else if (typeof ids === 'string' && ids.trim()) {
    try {
      const parseado = JSON.parse(ids);
      lista = Array.isArray(parseado) ? parseado : [];
    } catch {
      return { ok: false, clinicas: [], error: 'La lista de clínicas no es válida.' };
    }
  }

  const porId = new Map(clinicas.map((c) => [c.id, c]));
  const vistos = new Set<string>();
  const resultado: ClinicaHabilitada[] = [];
  for (const item of lista) {
    const id = typeof item === 'string' ? item : '';
    if (!id || vistos.has(id)) continue;
    const clinica = porId.get(id);
    if (!clinica) {
      return {
        ok: false,
        clinicas: [],
        error: 'Una de las clínicas marcadas ya no existe. Vuelve a marcar los tics.',
      };
    }
    vistos.add(id);
    resultado.push({ id: clinica.id, codigo: clinica.codigo, nombre: clinica.nombre });
  }
  return { ok: true, clinicas: resultado };
}

/** Valida los ids de prestación contra el catálogo y devuelve el snapshot. */
export function normalizarTratamientos(
  ids: unknown,
  catalogo: { id: string; codigo: string; nombre: string }[]
): { ok: boolean; tratamientos: TratamientoEnlazado[]; error?: string } {
  let lista: unknown[] = [];
  if (Array.isArray(ids)) lista = ids;
  else if (typeof ids === 'string' && ids.trim()) {
    try {
      const parseado = JSON.parse(ids);
      lista = Array.isArray(parseado) ? parseado : [];
    } catch {
      return { ok: false, tratamientos: [], error: 'La lista de tratamientos no es válida.' };
    }
  }

  const porId = new Map(catalogo.map((t) => [t.id, t]));
  const vistos = new Set<string>();
  const tratamientos: TratamientoEnlazado[] = [];
  for (const item of lista) {
    const id = typeof item === 'string' ? item : '';
    if (!id || vistos.has(id)) continue;
    const prestacion = porId.get(id);
    if (!prestacion) {
      return {
        ok: false,
        tratamientos: [],
        error: 'Uno de los tratamientos enlazados ya no existe en el catálogo. Vuelve a marcarlos.',
      };
    }
    vistos.add(id);
    tratamientos.push({ id: prestacion.id, codigo: prestacion.codigo, nombre: prestacion.nombre });
    if (tratamientos.length > MAX_TRATAMIENTOS_CONSENTIMIENTO) {
      return {
        ok: false,
        tratamientos: [],
        error: `Un consentimiento no puede enlazarse a más de ${MAX_TRATAMIENTOS_CONSENTIMIENTO} tratamientos.`,
      };
    }
  }
  return { ok: true, tratamientos };
}

// ---------------------------------------------------------------------------
// Vínculo preparado para adjuntar el snapshot al paciente / cita
// ---------------------------------------------------------------------------

export interface VinculoPreparado {
  pacienteId: string;
  citaId?: string;
  pacienteNombre: string;
  preparadoPorId: string;
  preparadoPorNombre: string;
  preparadoAt: string; // ISO 8601
  /** true hasta que el flujo de firma adjunte el snapshot al paciente/cita. */
  snapshotPendiente: boolean;
}

export function esVinculoPreparado(valor: unknown): valor is VinculoPreparado {
  if (!valor || typeof valor !== 'object') return false;
  const v = valor as Record<string, unknown>;
  return typeof v.pacienteId === 'string' && v.pacienteId.length > 0;
}

// ---------------------------------------------------------------------------
// Validaciones de guardado
// ---------------------------------------------------------------------------

export const MAX_ARCHIVO_CONSENTIMIENTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_TEXTO_CONSENTIMIENTO = 200_000; // 200k caracteres
export const MAX_NOMBRE_CONSENTIMIENTO = 120;
export const MAX_DESCRIPCION_CONSENTIMIENTO = 300;

export function recortar(valor: unknown, max = 120): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

export type ResultadoValidacionConsentimiento =
  | { ok: false; error: string }
  | {
      ok: true;
      nombre: string;
      descripcion: string;
      textoOriginal: string;
      textoAdaptado: string;
    };

/** Normaliza y valida el alta/edición de un consentimiento adaptado. */
export function validarConsentimiento(entrada: {
  nombre: unknown;
  descripcion?: unknown;
  textoOriginal?: unknown;
  textoAdaptado?: unknown;
  estado?: unknown;
}): ResultadoValidacionConsentimiento {
  const nombre = recortar(entrada.nombre, MAX_NOMBRE_CONSENTIMIENTO);
  if (!nombre) {
    return { ok: false, error: 'Ponle un nombre al consentimiento (ej. «Extracción cordales»).' };
  }
  const descripcion = recortar(entrada.descripcion, MAX_DESCRIPCION_CONSENTIMIENTO);
  const textoOriginal =
    typeof entrada.textoOriginal === 'string' ? entrada.textoOriginal.slice(0, MAX_TEXTO_CONSENTIMIENTO) : '';
  const textoAdaptado =
    typeof entrada.textoAdaptado === 'string' ? entrada.textoAdaptado.slice(0, MAX_TEXTO_CONSENTIMIENTO) : '';

  if (!textoAdaptado.trim()) {
    return {
      ok: false,
      error: 'Falta el texto adaptado: extrae el texto del archivo y revisa la vista previa antes de guardar.',
    };
  }
  if (entrada.estado === 'VIGENTE' && !textoAdaptado.trim()) {
    return { ok: false, error: 'Un consentimiento VIGENTE necesita su texto adaptado.' };
  }
  return { ok: true, nombre, descripcion, textoOriginal, textoAdaptado };
}
