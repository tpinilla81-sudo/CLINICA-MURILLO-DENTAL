import {
  HUECOS_DATOS,
  MAX_HUECOS_PLANTILLA,
  SUBCLAVES_FECHA_FIRMA,
  type HuecoMapeo,
} from '@/lib/huecos';

/**
 * DETECCIÓN AUTOMÁTICA DE HUECOS sobre la capa de texto del PDF.
 *
 * El PDF de la plantilla no se toca para nada: se queda byte a byte igual
 * (textos, logos, maquetación). Lo que se «transforma» es su MAPA de huecos
 * (PlantillaConsentimiento.mapeoHuecos): este módulo lee los items de texto
 * que extrae pdf.js (cada palabra lleva su posición exacta en puntos PDF),
 * reconoce las ETIQUETAS del consentimiento («Nombre y apellidos:», «DNI:»,
 * «Fecha de nacimiento:»…) y su LÍNEA EN BLANCO (______ o hueco entre textos)
 * y propone el hueco en el punto exacto donde va el dato.
 *
 * El gestor abre el editor, la app ya ha colocado las propuestas encima del
 * PDF y solo tiene que revisarlas y guardar: segundos en lugar de marcar
 * campo a campo. Si el PDF es un escaneo sin capa de texto, el informe lo
 * avisa y se sigue marcando a mano.
 *
 * Módulo PURO (sin DOM ni node:), probable en vitest y en el navegador.
 */

/** Item de texto tal y como lo devuelve pdf.js (transform en espacio PDF,
 *  origen abajo-izquierda; transform[4]=x, transform[5]=línea base). */
export interface ItemTextoPdf {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

export interface PaginaTexto {
  pagina: number; // 1-based
  ancho: number; // puntos PDF
  alto: number; // puntos PDF
  items: ItemTextoPdf[];
}

export interface InformeDeteccion {
  sinCapaTexto: boolean; // escaneo sin texto seleccionable
  lineas: number;
  colocados: number; // claves distintas con propuesta
  etiquetasColocadas: string[]; // en orden del panel
  faltan: string[]; // pedidos por el documento pero SIN propuesta (se marcan a mano)
  // etiquetas que ESTE documento no pide en ninguna parte (no hay nada que
  // marcar: p. ej. un CI clásico sin teléfono ni email). Informes antiguos
  // guardados antes de la distinción no lo traen.
  noSolicitados?: string[];
  camposClinicosColocados: string[]; // campos de recepción detectados por su etiqueta
  // --- tratamiento del documento al subirlo (todos opcionales: informes
  //     antiguos guardados antes del sistema no los traen) ---
  origenes?: {
    ristra: number; // propuestas sobre ristras/huecos ya impresos en el texto
    formulario: number; // propuestas sobre campos de formulario convertidos a ristra
    linea: number; // propuestas sobre líneas de relleno vectoriales convertidas
  };
  normalizados?: number; // ristras de puntos/rayas reescritas como «____» estándar
  verificados?: { ok: number; total: number }; // ristras estampadas y verificadas
}

export interface ResultadoDeteccion {
  propuestas: HuecoMapeo[];
  informe: InformeDeteccion;
}

/** Campo clínico de la plantilla (los rellena recepción antes de la tablet). */
export interface CampoClinicoDeteccion {
  clave: string;
  etiqueta: string;
}

// ---------------------------------------------------------------------------
// Diccionario de etiquetas (orden = prioridad; el más específico primero)
// ---------------------------------------------------------------------------

interface Regla {
  clave: string;
  patrones: RegExp[]; // probados en orden sobre la línea
  excluye?: RegExp; // si la línea casa, no se propone (p. ej. campos del dentista)
  choca?: string[]; // claves ya propuestas en la MISMA línea que la anulan
  ultima?: boolean; // quedarse con la última coincidencia del documento
  todas?: boolean; // proponer TODAS las apariciones (máx. 3): el nombre del
  // doctor aparece varias veces en un mismo consentimiento («del
  // Dr./Dra. ___» en la cabecera y «Que el Dr. ___» en el cuerpo)
}

const DICCIONARIO: Regla[] = [
  {
    clave: 'fechaNacimiento',
    patrones: [/fecha\s*de\s*nacimiento/i, /nacid[oa]s?\s+el\s*:?/i],
  },
  {
    clave: 'tutorDni',
    patrones: [/dni.{0,60}(tutor|representante)/i, /(tutor|representante).{0,60}dni/i],
  },
  {
    clave: 'tutorNombre',
    patrones: [/tutor\s+legal/i, /representante\s+legal/i, /en\s+calidad\s+de/i],
    excluye: /\bfirma\b|\bfdo\b|firmad/i, // «Firma del representante legal» es la FIRMA, no el nombre
  },
  {
    clave: 'dniNie',
    patrones: [/\bdni\b/i, /\bdni\s*\/?\s*nie\b/i, /\bd\.?\s*n\.?\s*i\b/i, /documento\s+(nacional\s+)?de\s+identidad/i],
    excluye: /tutor|representante/i,
    choca: ['tutorDni'],
  },
  {
    clave: 'direccion',
    patrones: [/domicilio/i, /direcci[oó]n/i],
    excluye: /cl[ií]nica/i, // la dirección de la clínica (cabecera/pie) no es del paciente
  },
  {
    clave: 'poblacion',
    patrones: [/poblaci[oó]n/i, /localidad/i],
  },
  {
    clave: 'telefono',
    patrones: [/tel[eé]fono/i, /m[oó]vil/i],
  },
  {
    clave: 'email',
    patrones: [/e-?mail/i, /correo\s+electr[oó]nico/i],
  },
  {
    clave: 'numHistoria',
    patrones: [/n[oº°]\.?\s*(de\s+)?\s*hist/i, /historia\s+cl[ií]nica/i, /\bexpediente/i],
  },
  {
    clave: 'edad',
    patrones: [/\bedad\b/i, /_{2,}\s*años\b/i],
    excluye: /[oó]sea/i,
  },
  {
    clave: 'nombreCompleto',
    patrones: [
      /nombre\s*y\s+apellidos/i,
      /apellidos\s+y\s+nombre/i,
      /\bd\.?\s*\/\s*d[oñ]a?\.?/i, // «D./Dña.______» (formularios clásicos)
      /\bd[oñ]a\.?/i,
      /don\s*\/\s*do[oñ]a/i, // «Don/Doña ______» (cabecera clásica de los CI)
      /\bnombre\b/i,
    ],
    excluye: /dentista|doctor|\bdr\b|m[eé]dico|colegiado|titulado/i, // «Nombre del dentista que…»
  },
  {
    clave: 'doctorNombre',
    patrones: [
      // «…__________________) del Dr./Dra. D./Dña. _______» (CI clásico):
      // el nombre del dentista va tras el Dr./Dra.; solo cuenta si detrás
      // viene una ristra en blanco (lookahead), nunca sobre texto impreso.
      /del\s+dr[a]?\.?(?:\s*\/\s*dr[a]?\.?)?\s*(?:d\.\/\s*d[oñ]a\.?\s*)?(?=[_·.\-—=]{2,})/i,
      // «Que el Dr. ________ me ha explicado…»
      /\bque\s+el\s+dr[a]?\.?\s*(?=[_·.\-—=]{2,})/i,
      /(nombre|colegiado)\s+(del?\s*)?(dentista|doctor|m[eé]dico)/i,
      /profesional\s+que\s+(realiza|atiende|efect[uú]a)/i,
      /(dentista|doctor|m[eé]dico)\s+que\s+(me\s+)?(atender[aá]|tratar[aá]|realizar[aá])/i,
    ],
    // «Nº de colegiado: ___» NO casa con ningún patrón (no lleva dentista/doctor
    // detrás), así que no hace falta excluirlo: no hay falso positivo.
    todas: true, // el doctor sale en la cabecera y en el cuerpo: se rellenan todos
  },
  {
    clave: 'fechaVisita',
    patrones: [/fecha\s+de\s+la\s+visita/i, /d[ií]a\s+de\s+la\s+visita/i],
  },
  {
    clave: 'fechaFirma',
    patrones: [/\bfecha\b/i],
    choca: ['fechaNacimiento', 'fechaVisita'],
    excluye: /nacimiento|nacim|entrega|[oó]sea|alta|visita/i,
    ultima: true, // el bloque de firma va al final: gana la última «Fecha:»
  },
  {
    clave: 'firma',
    patrones: [/\bfirma\b/i, /\bfdo\b/i],
    excluye: /dentista|doctor|\bdr\b|m[eé]dico|colegiado/i, // la firma del profesional no va en PDF
    ultima: true, // gana la última firma del documento (la del bloque de firma)
  },
];

// ---------------------------------------------------------------------------
// Línea de FECHA clásica de los consentimientos: «____________, ___de______de ____»
// (en los CI de toda la vida: población, día «de» mes «de» año en renglones
// cortos de solo ristras). Se propone población + día + mes + año por separado
// para que el relleno quede como lo escribiría una persona.
// ---------------------------------------------------------------------------

const PATRON_LINEA_FECHA =
  /([_·.\-—=]{2,})\s*,\s*(?:a\s+|el\s+)?([_·.\-—=]{1,3})\s*de\s*([_·.\-—=]{2,})\s*de\s*(?:20)?([_·.\-—=]{1,})/;
const LARGO_MAX_LINEA_FECHA = 90; // renglón de fecha: corto; evita frases largas

// ---------------------------------------------------------------------------
// Normalización de items → líneas
// ---------------------------------------------------------------------------

interface ItemNorm {
  texto: string;
  x: number; // inicio en puntos
  fin: number; // fin en puntos (x + ancho)
  base: number; // línea base en puntos (origen abajo)
  tam: number; // tamaño de fuente aproximado
}

interface Linea {
  items: ItemNorm[];
  base: number;
  tam: number;
  texto: string; // espacios colapsados
  chars: { item: ItemNorm; off: number }[]; // texto[i] vino del item chars[i]
}

function fuenteDeItem(it: ItemTextoPdf): number {
  const t = it.transform || [];
  const fs =
    Math.hypot(t[2] || 0, t[3] || 0) ||
    Math.hypot(t[0] || 0, t[1] || 0) ||
    (it.height > 0 ? it.height : 0);
  if (!Number.isFinite(fs) || fs < 4 || fs > 40) return 11;
  return fs;
}

/** Tamaño de fuente aproximado de un item de texto (exportado para el
 *  tratamiento del documento: estampar ristras con el tamaño del entorno). */
export function tamanoDeItem(it: ItemTextoPdf): number {
  return fuenteDeItem(it);
}

/** Clasifica el NOMBRE de un campo de formulario («DDña», «NombrePaciente»…)
 *  contra el diccionario: devuelve la clave del dato (p. ej. «nombreCompleto»)
 *  o null si el nombre no insinúa ningún dato conocido. Sirve para clasificar
 *  blancos de formulario que no tienen etiqueta impresa al lado. */
export function clasificarNombreCampo(nombre: string): string | null {
  // los nombres de campo pegan palabras («DniPaciente», «DDña»): se separan
  // camelCase y siglas para que los patrones del diccionario (pensados para
  // frases) encuentren sus palabras.
  const plano = String(nombre || '')
    .replace(/[_\-.]+/g, ' ')
    .replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2')
    .replace(/([A-ZÁÉÍÓÚÑ])([A-ZÁÉÍÓÚÑ][a-záéíóúñ])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plano || /^\d+$/.test(plano)) return null; // «Text1», «Campo 3»…
  for (const regla of DICCIONARIO) {
    if (regla.excluye && regla.excluye.test(plano)) continue;
    for (const patron of regla.patrones) {
      if (patron.test(plano)) return regla.clave;
    }
  }
  return null;
}

function anchoDeItem(it: ItemTextoPdf, tam: number): number {
  if (Number.isFinite(it.width) && it.width > 0) return it.width;
  return it.str.length * tam * 0.5; // estimación si pdf.js no trae ancho
}

function normalizarItems(items: ItemTextoPdf[]): ItemNorm[] {
  const salida: ItemNorm[] = [];
  for (const it of items) {
    if (!it || typeof it.str !== 'string' || !it.str.trim()) continue;
    if (!Array.isArray(it.transform) || it.transform.length < 6) continue;
    const tam = fuenteDeItem(it);
    const ancho = anchoDeItem(it, tam);
    salida.push({ texto: it.str, x: it.transform[4], fin: it.transform[4] + ancho, base: it.transform[5], tam });
  }
  return salida;
}

/** Agrupa items por línea base (misma altura de texto). */
function agruparLineas(items: ItemNorm[]): Linea[] {
  const ordenados = [...items].sort((a, b) => b.base - a.base || a.x - b.x);
  const lineas: Linea[] = [];
  for (const it of ordenados) {
    const linea = lineas.find((l) => Math.abs(l.base - it.base) <= Math.max(2.5, l.tam * 0.4));
    if (linea) {
      linea.items.push(it);
    } else {
      lineas.push({ items: [it], base: it.base, tam: it.tam, texto: '', chars: [] });
    }
  }
  for (const l of lineas) {
    l.items.sort((a, b) => a.x - b.x);
    // concatenar colapsando espacios; chars[i] apunta al item (y offset) origen.
    // pdf.js NO emite los espacios entre items: si dos items quedan separados
    // por un hueco horizontal («____» + «DNI:» → «____ DNI:»), se inserta el
    // espacio para que las etiquetas se lean igual que en el papel.
    let texto = '';
    const chars: Linea['chars'] = [];
    let prev: ItemNorm | null = null;
    for (const it of l.items) {
      if (
        prev &&
        !prev.texto.endsWith(' ') &&
        !it.texto.startsWith(' ') &&
        it.x - prev.fin > 0.5
      ) {
        texto += ' ';
        chars.push({ item: prev, off: prev.texto.length }); // ≈ fin del item anterior
      }
      for (let off = 0; off < it.texto.length; off++) {
        const ch = it.texto[off];
        if (/\s/.test(ch)) {
          if (texto.endsWith(' ')) continue; // colapsa espacios entre items
          texto += ' ';
          chars.push({ item: it, off });
        } else {
          texto += ch;
          chars.push({ item: it, off });
        }
      }
      prev = it;
    }
    l.texto = texto;
    l.chars = chars;
    l.tam = Math.max(...l.items.map((i) => i.tam));
  }
  return lineas.filter((l) => l.texto.trim());
}

/** x en puntos del carácter i de la línea (reparte el ancho del item a partes
 *  iguales por carácter: precisión de unos pocos puntos, suficiente para
 *  colocar el inicio del hueco). */
function xDe(linea: Linea, i: number): number {
  const c = linea.chars[i];
  if (!c) return i >= linea.texto.length ? finDeLinea(linea) : linea.items[0].x;
  const largo = Math.max(1, c.item.texto.length);
  return c.item.x + (c.item.fin - c.item.x) * (c.off / largo);
}

function finDeLinea(linea: Linea): number {
  return Math.max(...linea.items.map((i) => i.fin));
}

/** Fin de la etiqueta: el «dos puntos» que suele cerrarla («Firma del
 *  paciente: ___» → cuenta « del paciente:» como parte de la etiqueta) o el
 *  inicio de la ristra de subrayados. */
function finEtiqueta(linea: Linea, finMatch: number): number {
  const resto = linea.texto.slice(finMatch, finMatch + 60);
  const iDos = resto.indexOf(':');
  if (iDos >= 0 && iDos <= 50) return finMatch + iDos + 1;
  const mRistra = /[_·.\-—=]{3,}/.exec(resto);
  if (mRistra) return finMatch + mRistra.index;
  return finMatch;
}

interface Blanco {
  x: number;
  ancho: number;
  sinSitio?: boolean; // la etiqueta no deja hueco en su línea (va debajo / al final)
  baja?: boolean; // el blanco está en el renglón siguiente (ristra inicial)
}

/** Hueco en blanco a la derecha del fin de la etiqueta: la ristra «____»,
 *  el salto hasta el siguiente texto de la línea, un hueco por defecto
 *  (propuesta que el gestor ajusta viéndola en la vista previa) o, si el
 *  renglón no deja sitio, la RISTRA INICIAL de la línea siguiente (los
 *  formularios clásicos parten la frase: «…responsable de D./Dña.» y el
 *  blanco cae al renglón siguiente). */
function blancoTras(linea: Linea, fin: number, siguiente?: Linea): Blanco {
  const xFin = xDe(linea, fin);
  let j = fin;
  while (j < linea.texto.length && linea.texto[j] === ' ') j++;
  if (j >= linea.texto.length) {
    const salto = ristraSiguiente(linea, siguiente);
    if (salto) return salto;
    return { x: finDeLinea(linea) + 4, ancho: 110, sinSitio: true };
  }
  const mRistra = /^[_·.\-—=]{3,}/.exec(linea.texto.slice(j));
  if (mRistra) {
    const desde = xDe(linea, j);
    const hasta = xDe(linea, Math.min(j + mRistra[0].length, linea.texto.length - 1));
    return { x: desde + 1, ancho: Math.max(30, hasta - desde - 2) };
  }
  const xSig = xDe(linea, j);
  const hueco = xSig - xFin;
  if (hueco >= 25) {
    return { x: xFin + 5, ancho: Math.min(Math.max(hueco - 10, 30), 200) };
  }
  // sin sitio en la línea (etiqueta apretada al final: «…responsable de
  // D./Dña.»): el blanco suele abrir el renglón SIGUIENTE; si no, la
  // propuesta va al final del renglón y la ajusta el gestor.
  const salto = ristraSiguiente(linea, siguiente);
  if (salto) return salto;
  return { x: finDeLinea(linea) + 4, ancho: 110, sinSitio: true };
}

/** Blanco que abre el renglón siguiente (los formularios clásicos parten la
 *  frase: «…en calidad de (paciente/responsable de D./Dña.» y el hueco
 *  «____…» cae al renglón siguiente). null si el renglón siguiente no
 *  empieza con ristra. */
function ristraSiguiente(linea: Linea, siguiente?: Linea): Blanco | null {
  if (!siguiente) return null;
  const m = /^\s*([_·.\-—=]{2,})/.exec(siguiente.texto);
  if (!m) return null;
  const ristra = m[1];
  const idx = siguiente.texto.indexOf(ristra);
  const hasta = xDe(siguiente, Math.min(idx + ristra.length, siguiente.texto.length - 1));
  const desde = xDe(siguiente, idx);
  return { x: desde + 1, ancho: Math.max(30, hasta - desde - 2), baja: true };
}

// ---------------------------------------------------------------------------
// Detección
// ---------------------------------------------------------------------------

interface Candidato {
  hueco: HuecoMapeo;
  reglaIdx: number;
  pagina: number;
}

/** Baja de la firma estampada: la propuesta cuelga del renglón de «Firma…». */
const DESPLAZO_FIRMA_Y = 26;

function redondear(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Palabras significativas (≥4 letras, sin acentos) de la etiqueta de un campo
 *  clínico: «Pieza/s dental/es» → [pieza, dental]. Cada palabra se convierte en
 *  un patrón que solo casa si detrás (con hueco de espacios o «:») hay ristra. */
function palabrasEtiqueta(etiqueta: string): string[] {
  const plano = etiqueta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return plano
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4 && w.length <= 20);
}

/** Vocales con y sin acento: las etiquetas se normalizan sin acentos pero
 *  el texto del documento los lleva («extracción» ↔ «extraccion»). */
const VOCAL: Record<string, string> = { a: 'aá', e: 'eé', i: 'ií', o: 'oó', u: 'uú' };

function patronDePalabra(palabra: string): RegExp {
  // OJO: el guion bajo «_» ES carácter de palabra para \b, y en los CI
  // clásicos la etiqueta pega con su ristra («pieza__________»), así que el
  // cierre no puede ser \b: se exige «no seguido de letra».
  const cuerpo = palabra
    .split('')
    .map((c) => (VOCAL[c] ? `[${VOCAL[c]}]` : c))
    .join('');
  return new RegExp(`\\b${cuerpo}(?:es|s)?(?![a-záéíóúñ])[\\s:.,]*(?=[_·.\\-—=]{2,})`, 'i');
}

/** Añade a porClave la propuesta de un hueco (posición + línea de referencia). */
function apuntar(
  porClave: Map<string, Candidato[]>,
  hueco: HuecoMapeo,
  reglaIdx: number,
  pagina: number
) {
  if (!porClave.has(hueco.clave)) porClave.set(hueco.clave, []);
  porClave.get(hueco.clave)!.push({ hueco, reglaIdx, pagina });
}

export function detectarHuecos(
  paginas: PaginaTexto[],
  camposClinicos?: CampoClinicoDeteccion[]
): ResultadoDeteccion {
  const porClave = new Map<string, Candidato[]>();
  let lineas = 0;
  let conTexto = false;
  // Texto de TODAS las líneas del documento (para el informe honesto: saber
  // qué datos pide de verdad el documento y cuáles no aparecen en ninguna
  // parte — no pueden «faltar» los que ni se solicitan).
  const textosLineas: string[] = [];

  // Reglas de los campos clínicos de ESTA plantilla (menor prioridad que el
  // diccionario: van detrás y pierden toda colisión contra un dato paciente).
  const reglasClinicas: Regla[] = (camposClinicos || [])
    .filter((c) => c && c.clave && c.etiqueta)
    .map((c) => ({
      clave: c.clave,
      patrones: palabrasEtiqueta(c.etiqueta).map(patronDePalabra),
    }))
    .filter((r) => r.patrones.length > 0);
  const todasReglas: Regla[] = [...DICCIONARIO, ...reglasClinicas];

  for (const pag of paginas) {
    const items = normalizarItems(pag.items || []);
    if (items.length) conTexto = true;
    const lineasPag = agruparLineas(items);
    lineas += lineasPag.length;
    for (const l of lineasPag) textosLineas.push(l.texto);

    for (let li = 0; li < lineasPag.length; li++) {
      const linea = lineasPag[li];
      const siguiente = li + 1 < lineasPag.length ? lineasPag[li + 1] : undefined;
      const yaEnLinea = new Set<string>();

      // --- pre-pase: LÍNEA DE FECHA clásica «____, ___de____de ___» ---------
      // propone población (primer blanco) + día + mes + año por separado.
      if (linea.texto.length <= LARGO_MAX_LINEA_FECHA) {
        const m = PATRON_LINEA_FECHA.exec(linea.texto);
        if (m) {
          const grupos: { clave: string; str: string }[] = [
            { clave: 'poblacion', str: m[1] || '' },
            { clave: 'fechaFirmaDia', str: m[2] || '' },
            { clave: 'fechaFirmaMes', str: m[3] || '' },
            { clave: 'fechaFirmaAnio', str: m[4] || '' },
          ];
          let cursor = m.index;
          const itemEtiqueta = linea.items[0];
          let tam = Math.round(itemEtiqueta.tam);
          if (tam < 7) tam = 7;
          if (tam > 18) tam = 18;
          for (const g of grupos) {
            if (!g.str) continue;
            const rel = m[0].indexOf(g.str, cursor - m.index);
            if (rel < 0) continue;
            const idx = m.index + rel;
            cursor = idx + g.str.length;
            // día/mes/año: +2 pt para no pegar el dato al «de» impreso que
            // cierra el blanco anterior (población abre línea: tal cual)
            const ajuste = g.clave === 'poblacion' ? 0 : 2;
            const x = redondear(Math.max(2, Math.min(xDe(linea, idx) + ajuste, pag.ancho - 60)));
            let y = redondear(Math.max(4, linea.base));
            y = Math.min(y, Math.max(4, pag.alto - 6));
            const hueco: HuecoMapeo =
              tam === 11
                ? { clave: g.clave, pagina: pag.pagina, x, y }
                : { clave: g.clave, pagina: pag.pagina, x, y, tamano: tam };
            apuntar(porClave, hueco, -1, pag.pagina); // prioridad máxima
            yaEnLinea.add(g.clave);
          }
        }
      }

      for (let r = 0; r < todasReglas.length; r++) {
        const regla = todasReglas[r];
        if (regla.excluye && regla.excluye.test(linea.texto)) continue;
        if (regla.choca?.some((c) => yaEnLinea.has(c))) continue;
        // lo ya propuesto en el pre-pase de fecha no se re-propone en su línea
        if (r >= DICCIONARIO.length && yaEnLinea.has(regla.clave)) continue;

        let m: RegExpExecArray | null = null;
        for (const patron of regla.patrones) {
          m = patron.exec(linea.texto);
          if (m) break;
        }
        if (!m) continue;

        // Si el propio match EMPIEZA con la ristra («____ años»), el hueco va
        // en esa ristra; si no, el fin del match (y «finEtiqueta» extiende
        // después hasta los «:» o la ristra siguiente).
        const ristraEnMatch = /[_·.\-—=]{3,}/.exec(m[0]);
        const finMatch = ristraEnMatch && ristraEnMatch.index === 0 ? m.index : m.index + m[0].length;
        const fin = finEtiqueta(linea, finMatch);
        const blanco = blancoTras(linea, fin, siguiente);
        const itemEtiqueta = linea.chars[m.index]?.item || linea.items[0];

        const esFirma = regla.clave === 'firma';
        const x = redondear(Math.max(2, Math.min(blanco.x, pag.ancho - 60)));
        // la firma cuelga del renglón; si la etiqueta no deja sitio en su línea
        // («Firma del Paciente» a final de página) baja completa debajo de ella
        const desp = esFirma ? (blanco.sinSitio ? 62 : DESPLAZO_FIRMA_Y) : 0;
        // si el blanco cayó en el renglón siguiente, la línea base es la suya
        const base = blanco.baja && siguiente ? siguiente.base : linea.base;
        let y = redondear(esFirma ? Math.max(4, linea.base - desp) : Math.max(4, base));
        y = Math.min(y, Math.max(4, pag.alto - 6));

        let tam = Math.round(itemEtiqueta.tam);
        if (tam < 7) tam = 7;
        if (tam > 18) tam = 18;

        const hueco: HuecoMapeo = tam === 11 ? { clave: regla.clave, pagina: pag.pagina, x, y } : { clave: regla.clave, pagina: pag.pagina, x, y, tamano: tam };

        apuntar(porClave, hueco, r, pag.pagina);
        yaEnLinea.add(regla.clave);
      }
    }
  }

  // Selección por clave: la primera aparición (o la última si la regla lo
  // pide, p. ej. fecha/firma del bloque final); con «todas» se proponen todas
  // las apariciones (máx. 3) porque el dato se repite en el documento.
  const finales: Candidato[] = [];
  for (const [clave, lista] of porClave) {
    const regla = DICCIONARIO.find((d) => d.clave === clave);
    let elegidos: Candidato[];
    if (regla?.ultima) elegidos = [lista[lista.length - 1]];
    else if (regla?.todas) elegidos = lista.slice(0, 3);
    else elegidos = [lista[0]];
    finales.push(...elegidos.filter(Boolean));
  }

  // Colisiones entre claves distintas sobre el mismo blanco (p. ej. «Tutor
  // legal: ___ DNI: ___»): gana la regla de mayor prioridad (menor índice).
  const aceptadas: Candidato[] = [];
  for (const c of finales) {
    const choca = aceptadas.some(
      (a) =>
        a.hueco.pagina === c.hueco.pagina &&
        Math.abs(a.hueco.x - c.hueco.x) < 30 &&
        Math.abs(a.hueco.y - c.hueco.y) < 7 &&
        a.reglaIdx < c.reglaIdx
    );
    if (!choca) aceptadas.push(c);
  }

  const propuestas = aceptadas
    .map((c) => c.hueco)
    .sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x)
    .slice(0, MAX_HUECOS_PLANTILLA);

  const clavesPropuestas = new Set(propuestas.map((h) => h.clave));
  // La FECHA DE FIRMA cuenta como colocada cuando la detección marcó sus tres
  // blancos por separado (línea clásica «____, __de____de ____»: día, mes y
  // año viajan como sub-claves, pero el dato queda cubierto igualmente).
  const fechaFirmaCubierta =
    clavesPropuestas.has('fechaFirma') ||
    SUBCLAVES_FECHA_FIRMA.every((c) => clavesPropuestas.has(c));
  const estaColocada = (clave: string) =>
    clavesPropuestas.has(clave) || (clave === 'fechaFirma' && fechaFirmaCubierta);
  const etiquetasColocadas = HUECOS_DATOS.filter((h) => estaColocada(h.clave)).map((h) => h.etiqueta);

  // Informe HONESTO: de lo no colocado se distingue lo que el documento PIDE
  // (su etiqueta aparece en el texto pero no recibió propuesta → «faltan»,
  // se marcan a mano) de lo que ESTE documento no solicita en ninguna parte
  // (→ «noSolicitados»: no hay nada que marcar). Se comprueba con los mismos
  // patrones del diccionario sobre el texto real y con sus mismas exclusiones
  // (una «Dirección de la clínica» del pie NO es la dirección del paciente).
  const faltan: string[] = [];
  const noSolicitados: string[] = [];
  for (const h of HUECOS_DATOS) {
    if (estaColocada(h.clave)) continue;
    if (!conTexto) {
      faltan.push(h.etiqueta); // escaneo sin texto: no se puede saber, todo pendiente
      continue;
    }
    const regla = DICCIONARIO.find((d) => d.clave === h.clave);
    const solicitado = regla
      ? textosLineas.some(
          (t) =>
            !(regla.excluye && regla.excluye.test(t)) && regla.patrones.some((p) => p.test(t))
        )
      : true; // sin regla conocida (no debería darse): se considera pedido
    (solicitado ? faltan : noSolicitados).push(h.etiqueta);
  }
  const camposClinicosColocados = (camposClinicos || [])
    .filter((c) => c && c.clave && clavesPropuestas.has(c.clave))
    .map((c) => c.etiqueta);

  return {
    propuestas,
    informe: {
      sinCapaTexto: !conTexto,
      lineas,
      colocados: etiquetasColocadas.length,
      etiquetasColocadas,
      faltan,
      noSolicitados,
      camposClinicosColocados,
    },
  };
}
