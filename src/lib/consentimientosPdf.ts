import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  DefinicionCampo,
  HuecoMapeo,
  MESES_ES,
  PatientSnapshot,
  fechaEsDeISO,
  formatoFechaHoraEs,
  resolverValorHueco,
  sanearTextoWinAnsi,
} from '@/lib/consentimientos';

/**
 * Generador del PDF CONSOLIDADO final de un consentimiento informado.
 *
 * Toma la plantilla base (PDF limpio, sin datos del paciente), conserva todas
 * sus páginas y añade al final una página de constancia con:
 *   - datos del paciente (snapshot JSONB de la sesión),
 *   - campos clínicos que rellena recepción (piezas, motivo, condiciones...),
 *   - la imagen de la firma manuscrita,
 *   - fecha/hora y código de verificación (el hash SHA-256 se guarda en la
 *     base de datos y se muestra en la ficha, porque un fichero no puede
 *     contener el hash de sí mismo).
 *
 * La página se diseña para A4 vertical; si la plantilla es horizontal la
 * constancia mantiene su propio formato A4 vertical (válido y legible).
 *
 * Además, si la plantilla tiene HUECOS marcados (mapeoHuecos), los datos del
 * paciente y los campos clínicos de recepción se estampan DENTRO de las
 * páginas del documento original (junto a sus «Nombre: ______»), y la firma
 * manuscrita en su hueco si se marcó. La página de constancia se añade
 * siempre (constancia legal independiente del relleno).
 */

const ANCHO_A4 = 595.28;
const ALTO_A4 = 841.89;

const COLOR_TEAL = rgb(0.055, 0.518, 0.553); // #0e848d de la identidad de la clínica
const COLOR_TEXTO = rgb(0.06, 0.09, 0.16);
const COLOR_SUAVE = rgb(0.42, 0.47, 0.55);
const COLOR_LINEA = rgb(0.78, 0.84, 0.87);

export interface EntradaPdfConsolidado {
  plantillaPdf: Uint8Array; // PDF base limpio
  plantillaNombre: string;
  plantillaVersion: number;
  patientData: PatientSnapshot;
  definicionCampos: DefinicionCampo[];
  camposClinicos: Record<string, string>;
  firmaPng: Uint8Array;
  firmadoAt: Date;
  codigoVerificacion: string; // código corto del ítem (mostrado en el PDF)
  mapeoHuecos?: HuecoMapeo[]; // huecos a rellenar dentro del documento
}

/** Trocea un texto en líneas que quepan en maxWidth con la fuente indicada. */
export function trocearLineas(
  texto: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const limpio = sanearTextoWinAnsi(texto);
  if (!limpio) return [''];
  const palabras = limpio.split(/(\s+)/); // conserva separadores para no pegar palabras
  const lineas: string[] = [];
  let linea = '';
  for (const trozo of palabras) {
    if (linea && font.widthOfTextAtSize(linea + trozo, size) > maxWidth) {
      lineas.push(linea.trimEnd());
      linea = trozo.trimStart();
    } else {
      linea += trozo;
    }
  }
  if (linea.trim()) lineas.push(linea.trimEnd());

  // Seguridad: una palabra más larga que el ancho se corta por caracteres.
  const finales: string[] = [];
  for (let l of lineas) {
    while (l && font.widthOfTextAtSize(l, size) > maxWidth) {
      let corte = Math.max(1, l.length - 1);
      while (corte > 1 && font.widthOfTextAtSize(l.slice(0, corte), size) > maxWidth) {
        corte--;
      }
      finales.push(l.slice(0, corte));
      l = l.slice(corte).trimStart();
    }
    if (l.trim()) finales.push(l.trim());
  }
  return finales.length ? finales : [''];
}

export function calcularHashSha256(bytes: Uint8Array): string {
  const h = crypto.createHash('sha256');
  h.update(Buffer.from(bytes));
  return h.digest('hex');
}

interface Bloque {
  titulo: string;
  filas: { etiqueta: string; valor: string }[];
}

/** Genera el PDF consolidado (bytes) de un consentimiento firmado. */
export async function generarPdfConsolidado(
  entrada: EntradaPdfConsolidado
): Promise<Uint8Array> {
  const plantilla = await PDFDocument.load(entrada.plantillaPdf, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const doc = await PDFDocument.create();
  doc.setTitle(
    sanearTextoWinAnsi(
      `Consentimiento ${entrada.plantillaNombre} - ${entrada.patientData.nombre} ${entrada.patientData.apellidos}`
    )
  );
  doc.setProducer('Clinica Murillo Dental');
  doc.setCreator('Clinica Murillo Dental - Gestor de consentimientos');

  // 1) Copiar todas las páginas de la plantilla (el documento legal íntegro).
  const indices = plantilla.getPageIndices();
  if (indices.length > 0) {
    const copiadas = await doc.copyPages(plantilla, indices);
    for (const p of copiadas) doc.addPage(p);
  } else {
    doc.addPage([ANCHO_A4, ALTO_A4]);
  }

  // 1b) RELLENAR LOS HUECOS del documento con los datos del paciente, los
  // campos clínicos de recepción, la fecha y la firma manuscrita.
  await estamparHuecos(doc, entrada, await doc.embedFont(StandardFonts.Helvetica));

  // 2) Página de constancia: datos + campos clínicos + firma + fecha/hora.
  const page = doc.addPage([ANCHO_A4, ALTO_A4]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);

  const margenX = 48;
  let y = ALTO_A4 - 52;

  const titulo = (texto: string, size: number) => {
    page.drawText(sanearTextoWinAnsi(texto), {
      x: margenX,
      y,
      size,
      font: negrita,
      color: COLOR_TEAL,
    });
    y -= size + 8;
  };

  const parrafar = (
    texto: string,
    opts: { size?: number; color?: ReturnType<typeof rgb>; indent?: number; bold?: boolean } = {}
  ) => {
    const size = opts.size ?? 10.5;
    const font = opts.bold ? negrita : regular;
    const ancho = ANCHO_A4 - margenX * 2 - (opts.indent ?? 0);
    for (const linea of trocearLineas(texto, font, size, ancho)) {
      page.drawText(linea, {
        x: margenX + (opts.indent ?? 0),
        y,
        size,
        font,
        color: opts.color ?? COLOR_TEXTO,
      });
      y -= size + 5;
    }
  };

  const par = (etiqueta: string, valor: string, indent = 0) => {
    const size = 10.5;
    const anchoValor = ANCHO_A4 - margenX * 2 - indent - 150;
    const etiquetaW = negrita.widthOfTextAtSize(sanearTextoWinAnsi(etiqueta) + ': ', size);
    let yy = y;
    page.drawText(sanearTextoWinAnsi(etiqueta) + ': ', {
      x: margenX + indent,
      y: yy,
      size,
      font: negrita,
      color: COLOR_TEXTO,
    });
    const lineas = trocearLineas(valor || '—', regular, size, anchoValor);
    for (const linea of lineas) {
      page.drawText(linea, {
        x: margenX + indent + etiquetaW + 4,
        y: yy,
        size,
        font: regular,
        color: COLOR_TEXTO,
      });
      yy -= size + 4;
    }
    y = Math.min(yy, y - size - 6) - 2;
  };

  const separador = () => {
    page.drawLine({
      start: { x: margenX, y: y + 6 },
      end: { x: ANCHO_A4 - margenX, y: y + 6 },
      thickness: 0.8,
      color: COLOR_LINEA,
    });
    y -= 10;
  };

  titulo('CLÍNICA MURILLO DENTAL', 13);
  parrafar('CONSTANCIA DE CONSENTIMIENTO INFORMADO FIRMADO', {
    size: 15,
    bold: true,
    color: COLOR_TEXTO,
  });
  y -= 2;
  parrafar(
    `Documento: ${entrada.plantillaNombre} (versión ${entrada.plantillaVersion}). ` +
      'El paciente (o su representante) ha leído y firmado este documento en la tablet de la clínica; ' +
      'las páginas anteriores son el texto íntegro del consentimiento.',
    { size: 9.5, color: COLOR_SUAVE }
  );
  separador();

  const bloques: Bloque[] = [];

  bloques.push({
    titulo: 'Datos del paciente',
    filas: [
      { etiqueta: 'Nombre', valor: `${entrada.patientData.nombre} ${entrada.patientData.apellidos}`.trim() },
      { etiqueta: 'DNI / NIE', valor: entrada.patientData.dniNie || '—' },
      {
        etiqueta: 'Fecha de nacimiento',
        valor: entrada.patientData.fechaNacimiento
          ? `${entrada.patientData.fechaNacimiento}${entrada.patientData.edad !== null ? ` (${entrada.patientData.edad} años)` : ''}`
          : '—',
      },
      { etiqueta: 'Dirección', valor: entrada.patientData.direccion || '—' },
      { etiqueta: 'Población', valor: entrada.patientData.poblacion || '—' },
      { etiqueta: 'Nº de historia', valor: entrada.patientData.numHistoria || '—' },
      // contexto de la visita (tandas nacidas de la agenda): el profesional
      // que atiende y el día de la visita, congelados en el snapshot.
      ...(entrada.patientData.doctorNombre
        ? [{ etiqueta: 'Profesional', valor: entrada.patientData.doctorNombre }]
        : []),
      ...(entrada.patientData.fechaVisita
        ? [{ etiqueta: 'Fecha de la visita', valor: entrada.patientData.fechaVisita }]
        : []),
    ].filter((f) => f.valor !== '—' || ['DNI / NIE', 'Dirección', 'Población'].includes(f.etiqueta)),
  });

  const camposConValor = entrada.definicionCampos.filter((c) => (entrada.camposClinicos[c.clave] || '').trim());
  if (camposConValor.length > 0) {
    bloques.push({
      titulo: 'Datos clínicos aplicados',
      filas: camposConValor.map((c) => ({
        etiqueta: c.etiqueta,
        valor: entrada.camposClinicos[c.clave] || '',
      })),
    });
  }

  const esTutor = entrada.patientData.firmanteRol === 'TUTOR_LEGAL';
  bloques.push({
    titulo: esTutor ? 'Firma del representante legal' : 'Firma del paciente',
    filas: [
      {
        etiqueta: esTutor ? 'Tutor / representante' : 'Firmante',
        valor: entrada.patientData.firmanteNombre || `${entrada.patientData.nombre} ${entrada.patientData.apellidos}`.trim(),
      },
      ...(esTutor
        ? [{ etiqueta: 'DNI del tutor', valor: entrada.patientData.tutorDni || '—' }]
        : []),
      { etiqueta: 'Fecha y hora de la firma', valor: formatoFechaHoraEs(entrada.firmadoAt) },
      { etiqueta: 'Código de verificación', valor: entrada.codigoVerificacion },
    ],
  });

  for (const bloque of bloques) {
    if (y < 260 && bloque.titulo.includes('Firma')) {
      // evita partir la zona de firma: sube un salto limpio
      y -= 6;
    }
    page.drawText(sanearTextoWinAnsi(bloque.titulo.toUpperCase()), {
      x: margenX,
      y,
      size: 11,
      font: negrita,
      color: COLOR_TEAL,
    });
    y -= 18;
    for (const fila of bloque.filas) {
      par(fila.etiqueta, fila.valor);
    }
    y -= 4;
    separador();
  }

  // Recuadro de firma manuscrita
  let altoCaja = Math.max(120, y - 56);
  if (altoCaja > 200) altoCaja = 200;
  const yCaja = y - altoCaja;
  page.drawRectangle({
    x: margenX,
    y: yCaja,
    width: ANCHO_A4 - margenX * 2,
    height: altoCaja,
    borderColor: COLOR_LINEA,
    borderWidth: 1.2,
  });
  try {
    const firma = await doc.embedPng(entrada.firmaPng);
    const maxW = ANCHO_A4 - margenX * 2 - 40;
    const maxH = altoCaja - 24;
    const escala = Math.min(maxW / firma.width, maxH / firma.height, 1);
    const w = firma.width * escala;
    const h = firma.height * escala;
    page.drawImage(firma, {
      x: margenX + (ANCHO_A4 - margenX * 2 - w) / 2,
      y: yCaja + (altoCaja - h) / 2,
      width: w,
      height: h,
    });
  } catch (error) {
    console.error('No se pudo incrustar la firma en el PDF:', error);
    page.drawText('(firma no disponible)', {
      x: margenX + 16,
      y: yCaja + altoCaja / 2 - 6,
      size: 10,
      font: regular,
      color: COLOR_SUAVE,
    });
  }
  page.drawText(sanearTextoWinAnsi('Firma manuscrita recogida en tablet'), {
    x: margenX,
    y: yCaja - 16,
    size: 8.5,
    font: regular,
    color: COLOR_SUAVE,
  });

  page.drawText(
    sanearTextoWinAnsi(
      'Integridad: cada consentimiento firmado guarda en la base de datos su hash SHA-256, ' +
        'verificable desde la ficha del paciente.'
    ),
    {
      x: margenX,
      y: 28,
      size: 8,
      font: regular,
      color: COLOR_SUAVE,
    }
  );

  const bytes = await doc.save();
  return bytes;
}

/** Cuenta las páginas de un PDF base (para "pdfPaginas" de la plantilla). */
export async function contarPaginasPdf(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

/** ¿Parece un PDF válido y dentro del límite de tamaño? */
export function validarBytesPdf(bytes: Uint8Array, maxBytes: number): { ok: boolean; error?: string } {
  if (!bytes || bytes.length < 500) {
    return { ok: false, error: 'El archivo PDF está vacío o es demasiado pequeño.' };
  }
  const cabecera = Buffer.from(bytes.slice(0, 5)).toString('latin1');
  if (cabecera !== '%PDF-') {
    return { ok: false, error: 'El archivo no tiene formato PDF (cabecera %PDF no encontrada).' };
  }
  if (bytes.length > maxBytes) {
    return {
      ok: false,
      error: `El PDF supera el máximo de ${(maxBytes / (1024 * 1024)).toFixed(0)} MB permitido.`,
    };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// HUECOS: estampar los datos del paciente DENTRO de las páginas del documento
// ---------------------------------------------------------------------------

/** Color de la "tinta" con que se rellenan los huecos: negro azulado que se
 *  distingue sutilmente del texto impreso de la plantilla. */
const COLOR_RELLENO = rgb(0.10, 0.13, 0.24);

/** Ancho de la firma estampada en el hueco (puntos PDF). */
const ANCHO_FIRMA_HUECO = 150;

interface EntradaEstampado {
  patientData: PatientSnapshot | null | undefined;
  camposClinicos: Record<string, string> | null | undefined;
  mapeoHuecos?: HuecoMapeo[] | null;
  firmadoAt: Date;
  firmaPng?: Uint8Array | null; // solo en el consolidado final
}

/** Escribe el valor de cada hueco en la página correspondiente del documento.
 *  A prueba de fallos: un hueco mal coordenado nunca rompe la firma (se
 *  salta ese hueco y sigue). Los huecos vacíos no se estampan. */
async function estamparHuecos(
  doc: PDFDocument,
  entrada: EntradaEstampado,
  fuente: PDFFont
): Promise<void> {
  const huecos = entrada.mapeoHuecos || [];
  if (!huecos.length) return;
  const paginas = doc.getPages();

  for (const h of huecos) {
    try {
      const page: PDFPage | undefined = paginas[h.pagina - 1];
      if (!page) continue; // plantilla con menos páginas: se ignora el hueco
      const tam = h.tamano ?? 11;

      // Firma manuscrita: imagen en su hueco (solo en el PDF consolidado).
      if (h.clave === 'firma') {
        if (entrada.firmaPng) {
          const img = await doc.embedPng(entrada.firmaPng);
          const w = Math.min(ANCHO_FIRMA_HUECO, img.width);
          const escala = w / img.width;
          page.drawImage(img, { x: h.x, y: h.y, width: w, height: img.height * escala });
        }
        continue;
      }

      // Valor a escribir: datos del paciente, campo clínico o fecha de firma
      // (entera «14/12/2026» o partida en día / mes / año cuando la detección
      // marcó los blancos por separado de la línea «____, __de____de ____»).
      let valor: string;
      if (h.clave === 'fechaFirma') {
        valor = fechaEsDeISO(entrada.firmadoAt.toISOString().slice(0, 10));
      } else if (h.clave === 'fechaFirmaDia') {
        valor = String(entrada.firmadoAt.getDate());
      } else if (h.clave === 'fechaFirmaMes') {
        valor = MESES_ES[entrada.firmadoAt.getMonth()];
      } else if (h.clave === 'fechaFirmaAnio') {
        valor = String(entrada.firmadoAt.getFullYear());
      } else {
        valor = resolverValorHueco(h.clave, entrada.patientData, entrada.camposClinicos);
      }
      valor = sanearTextoWinAnsi(valor || '');
      if (!valor.trim()) continue; // sin dato → el hueco queda como está

      // Ajustar al ancho disponible hasta el margen derecho (máx. 3 líneas).
      const anchoDisp = Math.max(60, page.getWidth() - h.x - 24);
      const lineas = trocearLineas(valor, fuente, tam, anchoDisp).slice(0, 3);
      let y = h.y;
      for (const linea of lineas) {
        page.drawText(linea, { x: h.x, y, size: tam, font: fuente, color: COLOR_RELLENO });
        y -= tam + 3;
      }
    } catch (error) {
      console.error(`estamparHuecos: hueco «${h.clave}» omitido:`, error);
    }
  }
}

/** PDF de la plantilla CON LOS HUECOS YA RELLENADOS (el que el paciente VE y
 *  lee en la tablet antes de firmar: sus datos ya puestos). Sin firma ni
 *  constancia: eso queda para el consolidado final. */
export async function rellenarPdfPlantilla(
  plantillaPdf: Uint8Array,
  opts: {
    patientData: PatientSnapshot | null | undefined;
    camposClinicos: Record<string, string> | null | undefined;
    mapeoHuecos?: HuecoMapeo[] | null;
    fecha?: Date;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(plantillaPdf, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  await estamparHuecos(
    doc,
    {
      patientData: opts.patientData,
      camposClinicos: opts.camposClinicos,
      mapeoHuecos: opts.mapeoHuecos,
      firmadoAt: opts.fecha || new Date(),
    },
    await doc.embedFont(StandardFonts.Helvetica)
  );
  return doc.save();
}
