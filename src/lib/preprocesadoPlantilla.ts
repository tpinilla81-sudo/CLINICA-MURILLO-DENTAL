import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {
  detectarHuecos,
  type CampoClinicoDeteccion,
  type InformeDeteccion,
  type ItemTextoPdf,
  type PaginaTexto,
} from '@/lib/deteccionHuecos';
import { HUECOS_DATOS, MAX_HUECOS_PLANTILLA, type HuecoMapeo } from '@/lib/huecos';
import {
  atribuirOrigenes,
  deduplicarFirmas,
  filtrarBlancosSobreImpreso,
  firmasSobreLineas,
  itemsVirtualesDeBlancos,
  planEstampado,
  ristrasNormalizables,
  tieneEtiquetaAlLado,
  type BlancoDocumento,
  type EstampadoRistra,
  type LineaVectorial,
} from '@/lib/blancosPdf';

/**
 * TRATAMIENTO DEL PDF DE UNA PLANTILLA — el sistema que la app aplica al
 * documento DENTRO de la sección de consentimientos, justo ANTES de
 * guardarlo (alta, sustitución del PDF o «Re-tratar» de una plantilla ya
 * subida). Las plantillas de la clínica van a seguir un ESTÁNDAR, así que el
 * objetivo es DEJARLAS CORRECTAS para la app: se transforman a una forma
 * uniforme en la que los huecos se detectan y se rellenan con garantías.
 *
 * Fases (todas a prueba de fallos: un documento raro nunca bloquea la
 * subida, solo genera avisos):
 *
 *  A. COSECHA del formulario interactivo (pdf-lib, ANTES de aplanar): cada
 *     campo de texto VACÍO deja su rectángulo exacto como blanco — la
 *     posición donde va el dato, sin heurísticas.
 *  B. APLANADO/RETIRADA del AcroForm: los campos vacíos se aplanan (o se
 *     retiran sus widgets si el aplanado falla) y el PDF se re-guarda
 *     normalizado: estructura determinista que pdf-lib (el motor de relleno)
 *     puede reescribir. Garantía DESDE LA SUBIDA, no en la firma del paciente.
 *  C. ANÁLISIS con pdf.js (idéntico al editor del gestor): capa de texto +
 *     LÍNEAS DE RELLENO VECTORIALES (el clásico «Nombre: _______» cuya ristra
 *     es un trazo, no caracteres — invisible para la detección de texto).
 *  D. BLANCOS: formulario + líneas con etiqueta al lado; la LÍNE DE FIRMA
 *     clásica (trazo con «Firma…» debajo) se reconoce y se conserva intacta.
 *  E. DETECCIÓN con ristras VIRTUALES: cada blanco se inyecta como si fuera
 *     una ristra impresa «____» y la detección de siempre (diccionario +
 *     campos clínicos) propone los huecos con la misma maquinaria.
 *  F. ESTANDARIZACIÓN: cada blanco se convierte en una ristra real «____»
 *     (misma posición y ancho) y las ristras impresas de puntos/rayas se
 *     reescriben igual — el documento guardado queda uniforme. Después se
 *     VERIFICA releyendo el PDF: cada ristra estampada debe aparecer en su
 *     sitio exacto.
 *
 * Resultado: la plantilla nace con los huecos propuestos, guardados y
 * VERIFICADOS; el gestor solo revisa. El documento puede cambiar un poco
 * (blancos convertidos a ristras estándar): es el precio del estándar y el
 * cliente lo tiene aceptado.
 */

export interface ResultadoPreprocesado {
  bytes: Uint8Array; // PDF tratado y normalizado (el que se guarda)
  paginas: number;
  propuestas: HuecoMapeo[]; // huecos auto-detectados sobre el texto/blancos
  informe: InformeDeteccion; // informe para el gestor
  aplanados: number; // campos AcroForm aplanados o retirados del PDF subido
  avisos: string[]; // avisos no bloqueantes para el gestor
}

/** Color de la ristra estándar estampada (gris tinta, como el texto impreso). */
const COLOR_RISTRA = rgb(0.16, 0.2, 0.26);

// ---------------------------------------------------------------------------
// A. Cosecha del AcroForm (pdf-lib)
// ---------------------------------------------------------------------------

/** Mapa widget (dict de anotación) → índice de página (0-based). */
function mapaWidgetsAPaginas(doc: PDFDocument): Map<PDFDict, number> {
  const mapa = new Map<PDFDict, number>();
  doc.getPages().forEach((page, idx) => {
    try {
      const annots = page.node.Annots();
      if (!annots) return;
      for (let i = 0; i < annots.size(); i++) {
        const obj = annots.get(i);
        const dict =
          obj instanceof PDFRef
            ? doc.context.lookup(obj, PDFDict)
            : obj instanceof PDFDict
              ? obj
              : undefined;
        if (dict) mapa.set(dict, idx);
      }
    } catch {
      // página sin anotaciones legibles: nada que mapear
    }
  });
  return mapa;
}

/** Cosecha los campos de texto VACÍOS del formulario interactivo: sus
 *  rectángulos marcan EXACTAMENTE dónde van los datos (se leen ANTES de
 *  aplanar, que es cuando desaparecen). A prueba de fallos. */
export function cosecharBlancosFormulario(doc: PDFDocument): BlancoDocumento[] {
  const blancos: BlancoDocumento[] = [];
  try {
    const campos = doc.getForm().getFields();
    const paginaDeWidget = mapaWidgetsAPaginas(doc);
    const anchoPagina = doc.getPages().map((p) => p.getWidth());

    for (const campo of campos) {
      if (!(campo instanceof PDFTextField)) continue; // checks/radio: no son datos de texto
      let valor = '';
      try {
        valor = campo.getText() || '';
      } catch {
        valor = '';
      }
      if (valor.trim()) continue; // campo relleno: su valor ya está en el documento

      let nombre = '';
      try {
        nombre = campo.getName();
      } catch {
        nombre = '';
      }
      try {
        for (const w of campo.acroField.getWidgets()) {
          const idxPagina = paginaDeWidget.get(w.dict);
          if (idxPagina === undefined) continue;
          const r = w.getRectangle();
          if (r.width < 24 || r.height < 7) continue; // campo invisible/degenerado
          if (r.x < 0 || r.y < 0 || r.x + r.width > (anchoPagina[idxPagina] || 2000) + 2) continue;
          const tamano = Math.min(14, Math.max(7, Math.round(r.height * 0.62)));
          blancos.push({
            pagina: idxPagina + 1,
            x: r.x + 1,
            y: r.y + Math.max(3, r.height * 0.28),
            ancho: r.width - 4,
            tamano,
            origen: 'formulario',
            ...(nombre ? { nombreCampo: nombre } : {}),
          });
        }
      } catch {
        // widget ilegible: se ignora este campo
      }
    }
  } catch {
    // sin formulario legible: no hay blancos que cosechar
  }
  return blancos;
}

/** Retira del PDF los widgets de los campos VACÍOS cuando el aplanado no es
 *  posible (campos sin apariencia): el relleno de la app deja de competir con
 *  ellos y el documento queda limpio aunque no se haya aplanado. */
function retirarWidgetsVacios(doc: PDFDocument): void {
  const context = doc.context;
  const widgetsVacios = new Set<PDFDict>();
  const campos = doc.getForm().getFields();
  for (const campo of campos) {
    if (!(campo instanceof PDFTextField)) continue;
    let valor = '';
    try {
      valor = campo.getText() || '';
    } catch {
      valor = '';
    }
    if (valor.trim()) continue;
    try {
      for (const w of campo.acroField.getWidgets()) widgetsVacios.add(w.dict);
    } catch {
      // sin widgets accesibles
    }
  }
  if (!widgetsVacios.size) return;
  for (const page of doc.getPages()) {
    try {
      const annots = page.node.Annots();
      if (!annots) continue;
      const quedan: (PDFRef | PDFDict)[] = [];
      let cambio = false;
      for (let i = 0; i < annots.size(); i++) {
        const obj = annots.get(i);
        const dict =
          obj instanceof PDFRef
            ? context.lookup(obj, PDFDict)
            : obj instanceof PDFDict
              ? obj
              : undefined;
        if (dict && widgetsVacios.has(dict)) {
          cambio = true;
          continue;
        }
        quedan.push(obj as PDFRef | PDFDict);
      }
      if (cambio) page.node.set(PDFName.of('Annots'), context.obj(quedan));
    } catch {
      // página sin anotaciones legibles
    }
  }
}

// ---------------------------------------------------------------------------
// C. Análisis pdf.js: capa de texto + líneas de relleno vectoriales
// ---------------------------------------------------------------------------

type PdfjsPagina = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  getTextContent: () => Promise<{ items: unknown[] }>;
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
};

/** Multiplica matrices de transformación PDF: resultado = m × actual. */
function multiplicarMatriz(m: number[], a: number[]): number[] {
  return [
    m[0] * a[0] + m[1] * a[2],
    m[0] * a[1] + m[1] * a[3],
    m[2] * a[0] + m[3] * a[2],
    m[2] * a[1] + m[3] * a[3],
    m[4] * a[0] + m[5] * a[2] + a[4],
    m[4] * a[1] + m[5] * a[3] + a[5],
  ];
}

interface Segmento {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  grueso: number;
}

/** Recorre el operator list de una página y extrae los trazos HORIZONTALES
 *  finos (las «líneas de relleno» de los formularios), aplicando la matriz de
 *  transformación vigente a cada punto. */
function segmentosDeCamino(
  subOps: number[],
  coords: number[],
  ctm: number[],
  gruesoLinea: number,
  salida: Segmento[]
): void {
  const escala = (Math.abs(ctm[0]) + Math.abs(ctm[3])) / 2 || 1;
  const plano = Math.abs(ctm[1]) < 0.02 && Math.abs(ctm[2]) < 0.02; // sin giro/inclinación
  const p = (x: number, y: number): [number, number] =>
    plano ? [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]] : [NaN, NaN];

  let cur: [number, number] | null = null;
  let k = 0;
  const seg = (a: [number, number], b: [number, number], grueso: number) => {
    if (!Number.isFinite(a[0]) || !Number.isFinite(b[0])) return;
    salida.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], grueso });
  };

  for (const op of subOps) {
    // códigos de pdf.js: moveTo 13, lineTo 14, curveTo 15, curveTo2 16,
    // curveTo3 17, closePath 18, rectangle 19
    if (op === 13) {
      cur = p(coords[k++] || 0, coords[k++] || 0);
    } else if (op === 14) {
      const b = p(coords[k++] || 0, coords[k++] || 0);
      if (cur) seg(cur, b, gruesoLinea * escala);
      cur = b;
    } else if (op === 15) {
      k += 4;
      const b = p(coords[k++] || 0, coords[k++] || 0);
      if (cur) seg(cur, b, gruesoLinea * escala);
      cur = b;
    } else if (op === 16 || op === 17) {
      k += 2;
      const b = p(coords[k++] || 0, coords[k++] || 0);
      if (cur) seg(cur, b, gruesoLinea * escala);
      cur = b;
    } else if (op === 18) {
      cur = null;
    } else if (op === 19) {
      const x = coords[k++] || 0;
      const y = coords[k++] || 0;
      const w = coords[k++] || 0;
      const h = coords[k++] || 0;
      if (h * escala <= 3.5 && w * escala >= 30) {
        // rectángulo fino y ancho: una «línea» dibujada como rectángulo
        seg(p(x, y + h / 2), p(x + w, y + h / 2), Math.max(h, gruesoLinea) * escala);
      }
      cur = null;
    }
  }
}

/** Extrae la capa de texto y las líneas de relleno de todas las páginas. */
async function analizarPdfjs(
  bytes: Uint8Array
): Promise<{ paginas: PaginaTexto[]; lineas: LineaVectorial[] }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
    OPS: Record<string, number>;
    getDocument: (o: { data: Uint8Array }) => {
      promise: Promise<{
        numPages: number;
        getPage: (n: number) => Promise<PdfjsPagina>;
      }>;
    };
  };
  // pdf.js se apropia del buffer (lo transfiere): se le da una copia.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const paginas: PaginaTexto[] = [];
  const lineas: LineaVectorial[] = [];
  const OPS = pdfjs.OPS;

  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n);
    const vp = p.getViewport({ scale: 1 });
    paginas.push({ pagina: n, ancho: vp.width, alto: vp.height, items: [] });

    // --- texto (igual que el editor del gestor) ---------------------------
    const tc = await p.getTextContent();
    paginas[n - 1].items = (tc.items || []).filter(
      (x): x is ItemTextoPdf =>
        !!x && typeof (x as ItemTextoPdf).str === 'string' && Array.isArray((x as ItemTextoPdf).transform)
    );

    // --- líneas vectoriales (operator list) -------------------------------
    try {
      const ops = await p.getOperatorList();
      let ctm = [1, 0, 0, 1, 0, 0];
      const pila: number[][] = [];
      let grueso = 1;
      const segmentos: Segmento[] = [];
      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i];
        if (fn === OPS.save) pila.push(ctm);
        else if (fn === OPS.restore) ctm = pila.pop() || [1, 0, 0, 1, 0, 0];
        else if (fn === OPS.transform) ctm = multiplicarMatriz(ops.argsArray[i] as number[], ctm);
        else if (fn === OPS.setLineWidth) grueso = Number((ops.argsArray[i] as number[])[0]) || grueso;
        else if (fn === OPS.constructPath) {
          const [subOps, coords] = ops.argsArray[i] as [number[], number[]];
          if (Array.isArray(subOps) && Array.isArray(coords)) {
            segmentosDeCamino(subOps, coords, ctm, grueso, segmentos);
          }
        }
      }
      const vistos = new Set<string>();
      for (const s of segmentos) {
        if (Math.abs(s.y2 - s.y1) > 0.75) continue; // solo horizontales
        if (s.grueso > 2.5) continue; // trazos gruesos: bordes/marcos
        const largo = Math.abs(s.x2 - s.x1);
        if (largo < 30 || largo > 420) continue; // ni ridículo ni regla a todo el ancho
        const x = Math.min(s.x1, s.x2);
        const y = (s.y1 + s.y2) / 2;
        if (x < 0 || y < 0 || x > vp.width + 2 || y > vp.height + 2) continue;
        const clave = `${Math.round(x)}|${Math.round(y)}|${Math.round(largo)}`;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        lineas.push({ pagina: n, x, y, ancho: largo, grueso: s.grueso });
      }
    } catch {
      // operator list ilegible: esa página no aporta líneas (solo texto)
    }
  }
  return { paginas, lineas };
}

// ---------------------------------------------------------------------------
// F. Estampado y verificación
// ---------------------------------------------------------------------------

/** Estampa el plan de ristras estándar sobre el PDF (pdf-lib). Devuelve los
 *  bytes nuevos, o null si no se pudo estampar (no es bloqueante). */
async function estamparPlan(bytes: Uint8Array, plan: EstampadoRistra[]): Promise<Uint8Array | null> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const paginas = doc.getPages();
  for (const e of plan) {
    const page = paginas[e.pagina - 1];
    if (!page) continue;
    if (e.ocultar) {
      // tapa la línea/puntos originales antes de escribir la ristra estándar
      page.drawRectangle({
        x: e.ocultar.x,
        y: e.ocultar.y,
        width: Math.max(1, e.ocultar.ancho),
        height: Math.max(1, e.ocultar.alto),
        color: rgb(1, 1, 1),
      });
    }
    page.drawText(e.texto, {
      x: e.x,
      y: e.y,
      size: e.tamano,
      font: fuente,
      color: COLOR_RISTRA,
    });
  }
  const guardado = new Uint8Array(await doc.save());
  return guardado.length ? guardado : null;
}

/** Verifica que cada ristra estampada esté en el PDF final EXACTAMENTE donde
 *  se pidió (relectura con pdf.js): la prueba de que la app «comprende» los
 *  huecos del documento guardado. */
async function verificarRistras(
  bytes: Uint8Array,
  plan: EstampadoRistra[]
): Promise<{ ok: number; total: number }> {
  let ok = 0;
  try {
    const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
      getDocument: (o: { data: Uint8Array }) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }>;
        }>;
      };
    };
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    for (let n = 1; n <= doc.numPages; n++) {
      const p = await doc.getPage(n);
      const tc = await p.getTextContent();
      const items = (tc.items || []) as ItemTextoPdf[];
      for (const e of plan.filter((x) => x.pagina === n)) {
        const hallado = items.some(
          (it) =>
            it &&
            typeof it.str === 'string' &&
            /_{6,}/.test(it.str) &&
            Array.isArray(it.transform) &&
            Math.abs(it.transform[4] - e.x) <= 3.5 &&
            Math.abs(it.transform[5] - e.y) <= 3.5
        );
        if (hallado) ok++;
      }
    }
  } catch {
    // relectura imposible: se informa de 0 verificaciones (aviso en el informe)
  }
  return { ok, total: plan.length };
}

/** Corridas de ristra «____» DENTRO de un item de texto (el CI clásico pega
 *  etiqueta y ristra en un solo item «D./Dña.__________»): posición horizontal
 *  estimada repartiendo el ancho del item entre sus caracteres, el mismo
 *  reparto que usa la detección al proponer el hueco. */
function ristrasDeItem(it: ItemTextoPdf): { x: number; y: number }[] {
  const str = String(it.str || '');
  const re = /_{3,}/g; // 3+: el día de la línea «__, _de_ de ____» es corto
  if (!re.test(str)) return [];
  re.lastIndex = 0;
  const x = it.transform[4];
  const y = it.transform[5];
  const ancho = Number.isFinite(it.width) && it.width > 0 ? it.width : str.length * 11 * 0.5;
  const salida: { x: number; y: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(str))) {
    salida.push({ x: x + (m.index / str.length) * ancho, y });
  }
  return salida;
}

/** Verificación BARATA y EN MEMORIA para documentos con ristras NATIVAS ya
 *  impresas (nada que estampar: plan vacío): cuenta cuántas propuestas caen
 *  de verdad sobre una ristra del texto (o sobre un blanco del documento) en
 *  su misma página, con ±5 pt de tolerancia. La firma no cuenta: su hueco es
 *  una imagen colgada del renglón, nunca texto sobre una ristra. */
function contarPropuestasSobreRistras(
  propuestas: HuecoMapeo[],
  paginasTexto: PaginaTexto[],
  blancos: BlancoDocumento[]
): { ok: number; total: number } {
  let ok = 0;
  let total = 0;
  for (const h of propuestas) {
    if (h.clave === 'firma') continue;
    total++;
    const pag = paginasTexto.find((p) => p.pagina === h.pagina);
    const sobreRistra = (pag?.items || []).some((it) =>
      ristrasDeItem(it).some(
        (r) => Math.abs(r.x - h.x) <= 5 && Math.abs(r.y - h.y) <= 5
      )
    );
    const sobreBlanco = blancos.some(
      (b) => b.pagina === h.pagina && Math.abs(b.x - h.x) <= 5 && Math.abs(b.y - h.y) <= 5
    );
    if (sobreRistra || sobreBlanco) ok++;
  }
  return { ok, total };
}

// ---------------------------------------------------------------------------
// Pipeline completo
// ---------------------------------------------------------------------------

/** Trata el PDF subido (aplanado + blancos a ristra estándar + detección +
 *  verificación). */
export async function preprocesarPdfPlantilla(
  bytesEntrada: Uint8Array,
  camposClinicos?: CampoClinicoDeteccion[]
): Promise<ResultadoPreprocesado> {
  const avisos: string[] = [];
  let bytes = bytesEntrada;
  let aplanados = 0;
  let blancosFormulario: BlancoDocumento[] = [];
  let paginas = 1;

  // --- A+B) pdf-lib: cosecha del formulario, aplanado y normalización ------
  try {
    const doc = await PDFDocument.load(bytesEntrada, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    paginas = doc.getPageCount();

    // A) cosecha ANTES de aplanar: los rectángulos de los campos vacíos
    blancosFormulario = cosecharBlancosFormulario(doc);

    const form = doc.getForm();
    const campos = form.getFields();
    if (campos.length > 0) {
      try {
        form.flatten();
        aplanados = campos.length;
        avisos.push(
          `El PDF traía ${campos.length} campo(s) de formulario interactivo: se han aplanado (el documento queda plano y el relleno de la app no compite con ellos).`
        );
      } catch {
        try {
          retirarWidgetsVacios(doc);
          aplanados = campos.length;
          avisos.push(
            `El PDF traía ${campos.length} campo(s) de formulario interactivo que no se pudieron aplanar: sus casillas vacías se han retirado del documento.`
          );
        } catch {
          avisos.push(
            `El PDF traía ${campos.length} campo(s) de formulario interactivo que no se han podido tratar; se recomienda exportarlo de nuevo como PDF plano.`
          );
        }
      }
    }

    const guardado = new Uint8Array(await doc.save());
    if (guardado.length > 0) {
      // verificación de relectura: garantiza que el relleno futuro funcionará
      const relectura = await PDFDocument.load(guardado, { ignoreEncryption: true });
      if (relectura.getPageCount() !== paginas) {
        throw new Error('páginas cambian al re-guardar');
      }
      bytes = guardado;
    }
  } catch (error) {
    // pdf-lib no pudo procesarlo: el PDF se guardará tal cual se subió.
    console.error('preprocesarPdfPlantilla: normalización fallida:', error);
    avisos.push(
      'El PDF se ha guardado tal cual: no se ha podido normalizar (se recomienda exportarlo de nuevo).'
    );
  }

  // --- C) análisis pdf.js: texto + líneas vectoriales ----------------------
  let paginasTexto: PaginaTexto[] = [];
  let lineas: LineaVectorial[] = [];
  try {
    const analisis = await analizarPdfjs(bytes);
    paginasTexto = analisis.paginas;
    lineas = analisis.lineas;
  } catch (error) {
    console.error('preprocesarPdfPlantilla: análisis de texto fallido:', error);
    avisos.push('No se ha podido analizar el texto del PDF; los huecos se marcan a mano.');
  }

  const sinCapaTexto = !paginasTexto.some((p) => (p.items || []).length > 0);

  // --- D) blancos del documento --------------------------------------------
  const firmasLinea = deduplicarFirmas(firmasSobreLineas(lineas, paginasTexto));
  const lineasDeFirma = new Set(firmasLinea.map((f) => f.linea));
  const blancosLinea: BlancoDocumento[] = lineas
    .filter((l) => !lineasDeFirma.has(l))
    .map<BlancoDocumento>((l) => ({
      pagina: l.pagina,
      x: l.x + 1,
      y: l.y + 2,
      ancho: Math.max(24, l.ancho - 2),
      tamano: 10,
      origen: 'linea',
      ocultar: { x: l.x - 1, y: l.y - 1.5, ancho: l.ancho + 2, alto: 3 },
    }))
    .filter((b) => tieneEtiquetaAlLado(b, paginasTexto)); // solo líneas que acompañan a una etiqueta

  const blancos = filtrarBlancosSobreImpreso([...blancosFormulario, ...blancosLinea], paginasTexto);
  const ristras = ristrasNormalizables(paginasTexto);

  // --- E) detección con las ristras virtuales inyectadas -------------------
  let propuestas: HuecoMapeo[] = [];
  let informe: InformeDeteccion = {
    sinCapaTexto,
    lineas: 0,
    colocados: 0,
    etiquetasColocadas: [],
    faltan: HUECOS_DATOS.map((h) => h.etiqueta),
    camposClinicosColocados: [],
  };

  if (paginasTexto.length) {
    const virtuales = itemsVirtualesDeBlancos(blancos, paginasTexto);
    const inyectadas: PaginaTexto[] = paginasTexto.map((p) => ({
      ...p,
      items: [
        ...p.items,
        ...(virtuales.find((v) => v.pagina === p.pagina)?.items || []),
      ],
    }));
    const deteccion = detectarHuecos(inyectadas, camposClinicos);
    propuestas = deteccion.propuestas;
    informe = { ...deteccion.informe, sinCapaTexto }; // el «sin texto» se mide sin las virtuales

    // la línea de firma clásica: propuesta directa sobre el trazo (la línea
    // se conserva intacta; la imagen de la firma va justo encima). Si la
    // detección ya propuso una firma en esa página por su etiqueta, la
    // propuesta sobre la LÍNEA real es más precisa y la sustituye.
    if (firmasLinea.length) {
      propuestas = propuestas.filter(
        (h) => h.clave !== 'firma' || !firmasLinea.some((f) => f.propuesta.pagina === h.pagina)
      );
      propuestas.push(...firmasLinea.map((f) => f.propuesta));
    }
    propuestas = propuestas
      .sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x)
      .slice(0, MAX_HUECOS_PLANTILLA);

    if (sinCapaTexto) {
      avisos.push(
        'El PDF no tiene texto seleccionable (parece un escaneo): los huecos se marcarán a mano desde «Huecos».'
      );
    }
  }

  // --- F) estandarización: blancos → ristras «____» + verificación ---------
  let verificados: { ok: number; total: number } | undefined;
  const plan = planEstampado(blancos, ristras);
  if (plan.length > 0) {
    try {
      const estampado = await estamparPlan(bytes, plan);
      if (estampado) {
        const ver = await verificarRistras(estampado, plan);
        bytes = estampado;
        verificados = ver;
        if (ver.ok < ver.total) {
          avisos.push(
            `Verificación de ristras: ${ver.ok} de ${ver.total} confirmadas al releer el PDF; las demás quedan como estaban.`
          );
        }
      }
    } catch (error) {
      console.error('preprocesarPdfPlantilla: estandarización fallida:', error);
      avisos.push(
        'No se han podido estandarizar algunos blancos del documento; los huecos detectados se guardan igualmente.'
      );
    }
  } else if (propuestas.length > 0) {
    // Documento con ristras NATIVAS ya impresas (nada que estampar): se
    // verifica en memoria que las propuestas caen sobre esas ristras, para
    // que el informe y el distintivo «ristras verificadas» también existan
    // con esta clase de documentos.
    verificados = contarPropuestasSobreRistras(propuestas, paginasTexto, blancos);
    if (verificados.ok < verificados.total) {
      avisos.push(
        `Verificación de ristras: ${verificados.ok} de ${verificados.total} propuestas caen sobre una ristra del documento; las demás se revisan en el editor de huecos.`
      );
    }
  }

  // informe final con el origen de cada propuesta y la verificación
  informe = {
    ...informe,
    origenes: atribuirOrigenes(propuestas, blancos),
    ...(ristras.length ? { normalizados: ristras.length } : {}),
    ...(verificados ? { verificados } : {}),
  };

  return { bytes, paginas, propuestas, informe, aplanados, avisos };
}
