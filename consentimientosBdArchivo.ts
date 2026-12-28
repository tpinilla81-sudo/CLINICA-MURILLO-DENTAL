import zlib from 'node:zlib';

/**
 * EXTRACCIÓN DE TEXTO DE LOS ARCHIVOS ORIGEN del conversor de
 * consentimientos (solo SERVIDOR: la subida viaja en base64 a
 * /api/consentimientos/bd/analizar y aquí se lee).
 *
 *   PDF   → capa de texto con pdf.js (pdfjs-dist/legacy), igual que el
 *           lector de plantillas: los items se unen respetando los saltos
 *           de línea (hasEOL) para conservar la lectura del documento.
 *   DOCX  → un .docx es un ZIP: se localiza word/document.xml leyendo el
 *           central directory del ZIP (sin librerías extra), se descomprime
 *           con inflateRaw y se convierte el XML de Word a texto plano
 *           respetando párrafos (</w:p>), tabuladores y saltos.
 *   IMAGEN→ se guarda como original pero NO se puede extraer el texto sin
 *           OCR: la app lo avisa y el gestor pega/escribe el texto a mano
 *           en la vista previa editable.
 */

export type TipoArchivoConsentimiento = 'pdf' | 'docx' | 'png' | 'jpeg' | 'webp';

export const MIME_ARCHIVO: Record<TipoArchivoConsentimiento, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export const ETIQUETA_TIPO: Record<TipoArchivoConsentimiento, string> = {
  pdf: 'PDF',
  docx: 'Word (DOCX)',
  png: 'Imagen PNG',
  jpeg: 'Imagen JPG',
  webp: 'Imagen WebP',
};

export interface ArchivoDetectado {
  tipo: TipoArchivoConsentimiento;
  mime: string;
}

/** Detecta el tipo real del archivo por MAGIC BYTES (no por la extensión). */
export function detectarTipoArchivo(bytes: Uint8Array, nombre: string): { ok: true; archivo: ArchivoDetectado } | { ok: false; error: string } {
  const b = bytes;
  const empieza = (sig: number[], offset = 0) =>
    sig.every((v, i) => b[offset + i] === v);

  if (empieza([0x25, 0x50, 0x44, 0x46])) {
    return { ok: true, archivo: { tipo: 'pdf', mime: MIME_ARCHIVO.pdf } };
  }
  if (empieza([0x50, 0x4b, 0x03, 0x04]) && /\.docx$/i.test(nombre || '')) {
    return { ok: true, archivo: { tipo: 'docx', mime: MIME_ARCHIVO.docx } };
  }
  if (empieza([0x89, 0x50, 0x4e, 0x47])) {
    return { ok: true, archivo: { tipo: 'png', mime: MIME_ARCHIVO.png } };
  }
  if (empieza([0xff, 0xd8, 0xff])) {
    return { ok: true, archivo: { tipo: 'jpeg', mime: MIME_ARCHIVO.jpeg } };
  }
  if (empieza([0x52, 0x49, 0x46, 0x46]) && empieza([0x57, 0x45, 0x42, 0x50], 8)) {
    return { ok: true, archivo: { tipo: 'webp', mime: MIME_ARCHIVO.webp } };
  }
  return {
    ok: false,
    error:
      'El archivo no es un PDF, DOCX o imagen (PNG/JPG/WebP) reconocible. Exporta de nuevo el consentimiento y vuelve a subirlo.',
  };
}

// ---------------------------------------------------------------------------
// PDF — capa de texto con pdf.js
// ---------------------------------------------------------------------------

type PdfjsItem = { str?: string; hasEOL?: boolean };

/** Extrae el texto de todas las páginas del PDF (líneas con hasEOL de pdf.js). */
export async function extraerTextoPdf(bytes: Uint8Array): Promise<{ texto: string; paginas: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
    getDocument: (o: { data: Uint8Array }) => {
      promise: Promise<{
        numPages: number;
        getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }>;
      }>;
    };
  };
  // pdf.js se apropia del buffer (lo transfiere): se le da una copia.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const partes: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    let linea = '';
    const lineas: string[] = [];
    for (const item of (tc.items || []) as PdfjsItem[]) {
      if (!item || typeof item.str !== 'string') continue;
      linea += item.str;
      if (item.hasEOL) {
        lineas.push(linea.replace(/[ \t]+$/g, ''));
        linea = '';
      }
    }
    if (linea) lineas.push(linea.replace(/[ \t]+$/g, ''));
    partes.push(lineas.join('\n'));
  }
  return { texto: partes.join('\n\n'), paginas: doc.numPages };
}

// ---------------------------------------------------------------------------
// DOCX — lectura del ZIP y de word/document.xml sin dependencias extra
// ---------------------------------------------------------------------------

interface EntradaZip {
  nombre: string;
  metodo: number; // 0 = almacenado, 8 = deflate
  bytesComprimidos: number;
  offsetDatos: number;
}

/**
 * Lee el central directory de un ZIP (formato PKWARE) y devuelve sus
 * entradas. Bastante para un .docx generado por Word/LibreOffice/Google.
 */
function leerEntradasZip(b: Uint8Array): EntradaZip[] {
  // End Of Central Directory: firma 50 4B 05 06; se busca desde el final.
  let eocd = -1;
  const desde = Math.max(0, b.length - 66_000);
  for (let i = b.length - 22; i >= desde; i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('ZIP sin directorio central (¿archivo corrupto?).');

  const u16 = (o: number) => b[o] | (b[o + 1] << 8);
  const u32 = (o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  const total = u16(eocd + 10);
  let offset = u32(eocd + 16);

  const entradas: EntradaZip[] = [];
  for (let i = 0; i < total; i++) {
    if (offset + 46 > b.length) break;
    if (!(b[offset] === 0x50 && b[offset + 1] === 0x4b && b[offset + 2] === 0x01 && b[offset + 3] === 0x02)) {
      break; // firma de central directory no encontrada: fin
    }
    const metodo = u16(offset + 10);
    const comprimido = u32(offset + 20);
    const largoNombre = u16(offset + 28);
    const largoExtra = u16(offset + 30);
    const largoComentario = u16(offset + 32);
    const offsetLocal = u32(offset + 42);
    const nombre = Buffer.from(b.buffer, b.byteOffset + offset + 46, largoNombre).toString('latin1');
    entradas.push({ nombre, metodo, bytesComprimidos: comprimido, offsetDatos: offsetLocal });
    offset += 46 + largoNombre + largoExtra + largoComentario;
  }
  return entradas;
}

/** Descomprime una entrada del ZIP (almacenada o deflate crudo). */
function leerEntradaZip(b: Uint8Array, entrada: EntradaZip): Buffer {
  const o = entrada.offsetDatos;
  if (!(b[o] === 0x50 && b[o + 1] === 0x4b && b[o + 2] === 0x03 && b[o + 3] === 0x04)) {
    throw new Error('Cabecera local del ZIP ilegible.');
  }
  const largoNombre = b[o + 26] | (b[o + 27] << 8);
  const largoExtra = b[o + 28] | (b[o + 29] << 8);
  const inicio = o + 30 + largoNombre + largoExtra;
  const crudo = Buffer.from(b.buffer, b.byteOffset + inicio, entrada.bytesComprimidos);
  if (entrada.metodo === 0) return crudo;
  if (entrada.metodo === 8) return zlib.inflateRawSync(crudo);
  throw new Error(`Compresión ZIP no soportada (método ${entrada.metodo}).`);
}

function decodificarEntidades(xml: string): string {
  return xml
    .replace(/&#(\d+);/g, (_, d) => {
      try {
        return String.fromCodePoint(Number(d));
      } catch {
        return '';
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      try {
        return String.fromCodePoint(parseInt(h, 16));
      } catch {
        return '';
      }
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Convierte el XML de Word (word/document.xml) en texto plano legible. */
export function xmlWordATexto(xml: string): string {
  return decodificarEntidades(
    xml
      .replace(/<w:tab[^>]*\/>/g, '\t')
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      // párrafos autocontenidos <w:p ... /> también son salto de línea
      .replace(/<w:p [^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Extrae el texto de un .docx (word/document.xml). */
export function extraerTextoDocx(bytes: Uint8Array): { texto: string } {
  const entradas = leerEntradasZip(bytes);
  const documento = entradas.find((e) => e.nombre === 'word/document.xml');
  if (!documento) {
    throw new Error('El DOCX no contiene word/document.xml (¿es un .doc antiguo?). Guárdalo como .docx.');
  }
  const xml = leerEntradaZip(bytes, documento).toString('utf8');
  return { texto: xmlWordATexto(xml) };
}

// ---------------------------------------------------------------------------
// Punto de entrada común del conversor
// ---------------------------------------------------------------------------

export interface ResultadoExtraccion {
  tipo: TipoArchivoConsentimiento;
  texto: string;
  paginas?: number;
  /** Avisos no bloqueantes (imagen sin OCR, escaneo sin capa de texto...). */
  avisos: string[];
}

/** Extrae el texto del archivo subido según su tipo real. */
export async function extraerTextoArchivo(
  bytes: Uint8Array,
  archivo: ArchivoDetectado
): Promise<ResultadoExtraccion> {
  if (archivo.tipo === 'pdf') {
    const { texto, paginas } = await extraerTextoPdf(bytes);
    const avisos: string[] = [];
    if (!texto.replace(/\s/g, '')) {
      avisos.push(
        'El PDF no tiene capa de texto (parece un escaneo): pega o escribe el texto en el siguiente paso.'
      );
    }
    return { tipo: 'pdf', texto, paginas, avisos };
  }
  if (archivo.tipo === 'docx') {
    const { texto } = extraerTextoDocx(bytes);
    return { tipo: 'docx', texto, avisos: [] };
  }
  // Imagen: sin OCR en la app; el original se guarda y el texto se mete a mano.
  return {
    tipo: archivo.tipo,
    texto: '',
    avisos: [
      'La imagen se guarda como documento original, pero la app no tiene OCR: pega o escribe el texto del consentimiento en el siguiente paso.',
    ],
  };
}
