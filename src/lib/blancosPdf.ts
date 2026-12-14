import {
  HUECOS_DATOS,
  type HuecoMapeo,
} from '@/lib/huecos';
import {
  clasificarNombreCampo,
  tamanoDeItem,
  type ItemTextoPdf,
  type PaginaTexto,
} from '@/lib/deteccionHuecos';

/**
 * BLANCOS DEL DOCUMENTO (módulo PURO, sin pdf-lib ni pdf.js) — la caja de
 * herramientas del TRATAMIENTO que la app aplica a una plantilla al subirla.
 *
 * Un «blanco» es un sitio donde el documento pide un dato pero NO lo trae
 * impreso como ristra «____» legible en la capa de texto:
 *
 *   - «formulario»: un campo de formulario interactivo (AcroForm) VACÍO que
 *     venía superpuesto al PDF exportado de Word/LibreOffice. Su rectángulo
 *     dice EXACTAMENTE dónde va el dato.
 *   - «linea»: una LÍNEA DE RELLENO dibujada como trazo vectorial (el clásico
 *     «Nombre: ______________» cuya ristra es una línea, no caracteres).
 *
 * El tratamiento los convierte a todos a la forma ESTÁNDAR de la app: una
 * ristra de subrayados «________» dibujada en el propio PDF (mismo sitio,
 * mismo ancho). Así el documento guardado queda «correcto» para la app: la
 * detección los encuentra como a cualquier ristra impresa, el editor del
 * gestor los muestra y el relleno cae con precisión — y todo se VERIFICA
 * releyendo el PDF final.
 *
 * También normaliza ristras impresas de puntos «.....» o rayas «-----»
 * (reescritas como «____») y reconoce la LÍNEA DE FIRMA clásica (trazo con la
 * etiqueta «Firma…» debajo), que se conserva intacta y se propone como hueco
 * de firma manuscrita.
 */

/** Origen de un blanco detectado en el documento subido. */
export type OrigenBlanco = 'formulario' | 'linea';

/** Un blanco del documento, en puntos PDF (origen abajo-izquierda). */
export interface BlancoDocumento {
  pagina: number; // 1-based
  x: number; // borde izquierdo de la zona del blanco
  y: number; // LÍNEA BASE donde se estampa la ristra estándar
  ancho: number; // ancho útil para la ristra
  tamano: number; // tamaño de fuente de la ristra
  origen: OrigenBlanco;
  nombreCampo?: string; // nombre del campo AcroForm (para clasificar sin etiqueta)
  ocultar?: Rectangulo; // zona a tapar en blanco antes de estampar (la línea original)
}

export interface Rectangulo {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** Segmento de línea vectorial horizontal (traído del operator list). */
export interface LineaVectorial {
  pagina: number; // 1-based
  x: number; // inicio
  y: number; // altura del trazo
  ancho: number; // largo del trazo
  grueso: number;
}

/** Ristra impresa de puntos/rayas que se reescribe como «____» estándar. */
export interface RistraNormalizable {
  pagina: number;
  x: number;
  y: number; // línea base del item original
  ancho: number;
  tamano: number;
}

/** Una ristra estándar que el tratamiento estampa en el PDF. */
export interface EstampadoRistra {
  pagina: number;
  x: number;
  y: number; // línea base
  texto: string; // «________»
  tamano: number;
  ocultar?: Rectangulo; // se tapa antes de estampar (línea/puntos originales)
}

// ---------------------------------------------------------------------------
// Ristras
// ---------------------------------------------------------------------------

/** Ancho del «_» en Helvetica ≈ 0.556 × tamaño. */
const ANCHO_RAYA_HELVETICA = 0.556;

/** ¿Es una ristra de RELLENO impresa con puntos o rayas (no subrayados)?
 *  «……», «-----», «———»… se reescriben como «____» estándar. */
export function esRistraPuntos(texto: string): boolean {
  const plano = String(texto || '').trim();
  if (plano.length < 4) return false;
  return /^[·.\-—=]{4,}$/.test(plano);
}

/** Construye una ristra «____» que quepa en el ancho indicado (mín. 4). */
export function construirRistra(ancho: number, tamano: number): string {
  const util = Math.max(24, ancho);
  const n = Math.max(4, Math.floor(util / (tamano * ANCHO_RAYA_HELVETICA)));
  return '_'.repeat(Math.min(n, 160));
}

// ---------------------------------------------------------------------------
// Filtrado de blancos contra el texto impreso
// ---------------------------------------------------------------------------

function cajaDeItem(it: ItemTextoPdf): Rectangulo {
  const tam = tamanoDeItem(it);
  const ancho =
    Number.isFinite(it.width) && it.width > 0 ? it.width : it.str.length * tam * 0.5;
  return { x: it.transform[4], y: it.transform[5] - 2, ancho, alto: tam + 4 };
}

function seCruzan(a: Rectangulo, b: Rectangulo): boolean {
  return (
    a.x < b.x + b.ancho &&
    a.x + a.ancho > b.x &&
    a.y < b.y + b.alto &&
    a.y + a.alto > b.y
  );
}

/** Zona que ocupará la ristra estándar del blanco (±2 pt de margen). */
function cajaDeBlanco(b: BlancoDocumento): Rectangulo {
  return {
    x: b.x - 2,
    y: b.y - 2,
    ancho: b.ancho + 4,
    alto: b.tamano + 3,
  };
}

function esRistraImpresa(str: string): boolean {
  return /^[_·.\-—=\s]{3,}$/.test(str);
}

function esTextoConContenido(str: string): boolean {
  return /[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/.test(str);
}

/** Ristras DENTRO de un item mixto («D./Dña.________» llega como un solo
 *  item de pdf.js): posición horizontal estimada de cada corrida de relleno,
 *  repartiendo el ancho del item entre sus caracteres. */
function ristrasDentroDeItem(it: ItemTextoPdf): { x: number; ancho: number }[] {
  const str = String(it.str || '');
  const caja = cajaDeItem(it);
  if (caja.ancho <= 0 || !str.length) return [];
  const runs: { x: number; ancho: number }[] = [];
  const re = /[_·.\-—=]{3,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str))) {
    const x = caja.x + (m.index / str.length) * caja.ancho;
    const ancho = (m[0].length / str.length) * caja.ancho;
    runs.push({ x, ancho });
  }
  return runs;
}

/** Descarta blancos redundantes o peligrosos contra el texto impreso:
 *
 *  - si DEBAJO del campo de formulario ya hay una ristra «____» impresa (lo
 *    típico al exportar de Word), la impresa manda: el campo era solo el
 *    envoltorio interactivo → blanco redundante (se comprueba también la
 *    ristra CERCANA, hasta 18 pt encima/debajo, por los campos desalineados,
 *    incluidas las ristras dentro de items mixtos «D./Dña.____»);
 *  - si el blanco pisa texto con letras (etiqueta o párrafo), no se toca;
 *  - si dos blancos (p. ej. campo + línea en el mismo sitio) se solapan, se
 *    queda uno solo (gana el formulario, que trae el rectángulo exacto). */
export function filtrarBlancosSobreImpreso(
  blancos: BlancoDocumento[],
  paginas: PaginaTexto[]
): BlancoDocumento[] {
  const supervivientes: BlancoDocumento[] = [];
  for (const b of blancos) {
    const pag = paginas.find((p) => p.pagina === b.pagina);
    if (!pag) continue;
    const caja = cajaDeBlanco(b);

    let valido = true;
    for (const it of pag.items) {
      const str = String(it.str || '');
      if (!str.trim()) continue;
      const cajaIt = cajaDeItem(it);

      // solapamiento exacto con texto impreso
      if (seCruzan(caja, cajaIt)) {
        if (esRistraImpresa(str)) {
          valido = false; // ristra impresa justo debajo: el campo es redundante
          break;
        }
        if (esTextoConContenido(str)) {
          valido = false; // pisa etiqueta/párrafo: esa zona no se toca
          break;
        }
      }

      // ristra impresa CERCANA (campo desalineado ±18 pt), también dentro de
      // items mixtos: el blanco es redundante igualmente
      for (const run of ristrasDentroDeItem(it)) {
        const cerca =
          Math.abs(it.transform[5] - b.y) <= 18 &&
          run.x < caja.x + caja.ancho &&
          run.x + run.ancho > caja.x;
        if (cerca) {
          valido = false;
          break;
        }
      }
      if (!valido) break;
    }
    if (!valido) continue;

    // blanco solapado con otro blanco ya aceptado (campo + línea al mismo tiempo)
    const duplicado = supervivientes.some(
      (s) =>
        s.pagina === b.pagina &&
        Math.abs(s.y - b.y) <= 6 &&
        s.x < b.x + b.ancho &&
        s.x + s.ancho > b.x
    );
    if (!duplicado) supervivientes.push(b);
  }
  return supervivientes;
}

// ---------------------------------------------------------------------------
// Inyección de ristras virtuales para la detección
// ---------------------------------------------------------------------------

/** Item de texto VIRTUAL: una ristra «____» en la posición del blanco, con el
 *  mismo aspecto que tendría impresa. La detección la trata como una ristra
 *  más del documento y coloca ahí el hueco. */
export function itemVirtualRistra(b: BlancoDocumento): ItemTextoPdf {
  const texto = construirRistra(b.ancho, b.tamano);
  return {
    str: texto,
    transform: [b.tamano, 0, 0, b.tamano, b.x, b.y],
    width: b.ancho,
    height: b.tamano,
  };
}

function itemVirtualEtiqueta(texto: string, finX: number, y: number, tamano: number): ItemTextoPdf {
  return {
    str: texto,
    transform: [tamano, 0, 0, tamano, finX - texto.length * tamano * 0.5 - 4, y],
    width: texto.length * tamano * 0.5,
    height: tamano,
  };
}

/** ¿Hay etiqueta impresa pegada a la izquierda del blanco en su misma fila? */
function hayEtiquetaImpresaAlLado(b: { pagina: number; x: number; y: number }, pag: PaginaTexto): boolean {
  for (const it of pag.items) {
    const str = String(it.str || '');
    if (!/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(str)) continue;
    if (Math.abs(it.transform[5] - b.y) > 8) continue; // otra fila
    const caja = cajaDeItem(it);
    if (caja.x + caja.ancho <= b.x + 3 && b.x - (caja.x + caja.ancho) < 260) return true;
  }
  return false;
}

/** ¿Tiene etiqueta impresa a su izquierda en la misma fila? (público: filtra
 *  líneas de relleno — solo se convierten las que acompañan a una etiqueta,
 *  jamás los separadores o bordes de tabla que van sueltos). */
export function tieneEtiquetaAlLado(
  b: { pagina: number; x: number; y: number },
  paginas: PaginaTexto[]
): boolean {
  const pag = paginas.find((p) => p.pagina === b.pagina);
  return !!pag && hayEtiquetaImpresaAlLado(b, pag);
}

/** Items virtuales (ristra ± etiqueta insinuada por el nombre del campo) que
 *  se INYECTAN en la capa de texto antes de ejecutar la detección: el
 *  diccionario los ve como ristras impresas y propone los huecos con la
 *  misma maquinaria de siempre. Se devuelven agrupados por página. */
export function itemsVirtualesDeBlancos(
  blancos: BlancoDocumento[],
  paginas: PaginaTexto[]
): { pagina: number; items: ItemTextoPdf[] }[] {
  const porPagina = new Map<number, ItemTextoPdf[]>();
  for (const b of blancos) {
    const lista = porPagina.get(b.pagina) || [];
    lista.push(itemVirtualRistra(b));
    porPagina.set(b.pagina, lista);

    const pag = paginas.find((p) => p.pagina === b.pagina);
    // sin etiqueta impresa al lado: si el NOMBRE del campo insinúa el dato
    // («DDña», «NombrePaciente»…), se inyecta también una etiqueta virtual
    // (nunca se dibuja: solo para que el diccionario clasifique la ristra).
    if (pag && b.nombreCampo && !hayEtiquetaImpresaAlLado(b, pag)) {
      const clave = clasificarNombreCampo(b.nombreCampo);
      const dato = HUECOS_DATOS.find((h) => h.clave === clave);
      if (dato) lista.push(itemVirtualEtiqueta(`${dato.etiqueta}: `, b.x, b.y, b.tamano));
    }
  }
  return [...porPagina.entries()].map(([pagina, items]) => ({ pagina, items }));
}

// ---------------------------------------------------------------------------
// Normalización de ristras impresas de puntos/rayas
// ---------------------------------------------------------------------------

/** Ristras impresas «.....» / «-----» del documento: se reescriben como
 *  «____» estándar (se tapan con blanco y se estampa la ristra encima). */
export function ristrasNormalizables(paginas: PaginaTexto[]): RistraNormalizable[] {
  const salida: RistraNormalizable[] = [];
  for (const pag of paginas) {
    for (const it of pag.items) {
      if (!esRistraPuntos(String(it.str || ''))) continue;
      const tam = tamanoDeItem(it);
      const ancho =
        Number.isFinite(it.width) && it.width > 0 ? it.width : it.str.length * tam * 0.5;
      salida.push({ pagina: pag.pagina, x: it.transform[4], y: it.transform[5], ancho, tamano: tam });
    }
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Plan de estampado
// ---------------------------------------------------------------------------

/** Plan completo de ristras estándar a estampar en el PDF: una por blanco
 *  (formulario/línea) y una por ristra de puntos normalizada. */
export function planEstampado(
  blancos: BlancoDocumento[],
  ristras: RistraNormalizable[]
): EstampadoRistra[] {
  const plan: EstampadoRistra[] = [];
  for (const b of blancos) {
    plan.push({
      pagina: b.pagina,
      x: b.x,
      y: b.y,
      texto: construirRistra(b.ancho, b.tamano),
      tamano: b.tamano,
      ...(b.ocultar ? { ocultar: b.ocultar } : {}),
    });
  }
  for (const r of ristras) {
    plan.push({
      pagina: r.pagina,
      x: r.x,
      y: r.y,
      texto: construirRistra(r.ancho, r.tamano),
      tamano: r.tamano,
      ocultar: { x: r.x - 1.5, y: r.y - 2.5, ancho: r.ancho + 3, alto: 5 },
    });
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Línea de firma clásica (trazo con «Firma…» DEBAJO)
// ---------------------------------------------------------------------------

const PATRON_ETIQUETA_FIRMA = /\bfirma\b|\bfdo\b/i;
const EXCLUYE_FIRMA_PROFESIONAL = /dentista|doctor|\bdr\b|m[eé]dico|colegiado/i;

export interface FirmaSobreLinea {
  propuesta: HuecoMapeo; // hueco de firma manuscrita sobre la línea
  linea: LineaVectorial; // la línea de firma (se conserva intacta)
}

/** Reconoce las LÍNEAS DE FIRMA clásicas: un trazo horizontal con la etiqueta
 *  «Firma del paciente» (o «Fdo.») impresa DEBAJO (su línea base queda entre
 *  2 y 30 pt por debajo del trazo, bajo el trazo). La línea NO se toca: se
 *  propone el hueco de firma justo encima, donde va la imagen de la firma. */
export function firmasSobreLineas(
  lineas: LineaVectorial[],
  paginas: PaginaTexto[]
): FirmaSobreLinea[] {
  const salida: FirmaSobreLinea[] = [];
  for (const lin of lineas) {
    const pag = paginas.find((p) => p.pagina === lin.pagina);
    if (!pag) continue;
    for (const it of pag.items) {
      const str = String(it.str || '');
      if (!PATRON_ETIQUETA_FIRMA.test(str)) continue;
      if (EXCLUYE_FIRMA_PROFESIONAL.test(str)) continue; // firma del profesional: no va en PDF
      const base = it.transform[5];
      const debajo = base < lin.y && lin.y - base >= 2 && lin.y - base <= 30;
      if (!debajo) continue;
      // la etiqueta debe quedar bajo el trazo (su columna se solapa)
      const caja = cajaDeItem(it);
      if (caja.x + caja.ancho < lin.x || caja.x > lin.x + lin.ancho) continue;
      salida.push({
        propuesta: {
          clave: 'firma',
          pagina: lin.pagina,
          x: Math.round((lin.x + 2) * 10) / 10,
          y: Math.round((lin.y + 2) * 10) / 10,
          tamano: Math.min(14, Math.max(8, Math.round(tamanoDeItem(it)))),
        },
        linea: lin,
      });
      break; // una etiqueta basta para esta línea
    }
  }
  return salida;
}

/** Deja una sola propuesta de firma por página (la primera). */
export function deduplicarFirmas(firmas: FirmaSobreLinea[]): FirmaSobreLinea[] {
  const vistas = new Set<number>();
  const salida: FirmaSobreLinea[] = [];
  for (const f of firmas) {
    if (vistas.has(f.propuesta.pagina)) continue;
    vistas.add(f.propuesta.pagina);
    salida.push(f);
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Atribución de orígenes (informe)
// ---------------------------------------------------------------------------

/** Cuenta de dónde salió cada propuesta: si su posición coincide con el blanco
 *  convertido (±5 pt) era formulario/línea; si no, de ristras/huecos
 *  impresos. */
export function atribuirOrigenes(
  propuestas: HuecoMapeo[],
  blancos: BlancoDocumento[]
): { ristra: number; formulario: number; linea: number } {
  const conteo = { ristra: 0, formulario: 0, linea: 0 };
  for (const h of propuestas) {
    const blanco = blancos.find(
      (b) =>
        b.pagina === h.pagina &&
        Math.abs(b.x - h.x) <= 5 &&
        Math.abs(b.y - h.y) <= 5
    );
    if (!blanco) conteo.ristra++;
    else conteo[blanco.origen]++;
  }
  return conteo;
}
