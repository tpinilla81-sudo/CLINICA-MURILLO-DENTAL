/**
 * Revisión de los HUECOS propuestos automáticamente para la plantilla real
 * CI-CORDALES (14-dic-2026).
 *
 * Pasos:
 *  1. Lee el PDF real de la plantilla (descargado de producción).
 *  2. Extrae su capa de texto con pdf.js (idéntico al editor del gestor).
 *  3. Ejecuta detectarHuecos() — las mismas propuestas que ve el gestor al
 *     abrir el botón «Huecos».
 *  4. Estampa los valores de MUESTRA con rellenarPdfPlantilla() (el mismo
 *     camino de código que el PDF que lee el paciente en la tablet) y guarda
 *     el PDF relleno para revisión visual.
 *
 * Si se pasa un JSON con el mapeo FINAL (argv[4]), se estampa ese en lugar de
 * las propuestas automáticas y se imprime listo para el PATCH.
 *
 * Uso:
 *   npx tsx scripts/revisar_huecos_ci_cordales.ts <pdf> <pdf-salida> [mapeo.json]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { StandardFonts, PDFDocument } from 'pdf-lib';
import { detectarHuecos, type ItemTextoPdf, type PaginaTexto } from '../src/lib/deteccionHuecos';
import { rellenarPdfPlantilla } from '../src/lib/consentimientosPdf';
import type { PatientSnapshot } from '../src/lib/consentimientos';
import type { HuecoMapeo } from '../src/lib/huecos';

const entrada = process.argv[2] || '/tmp/ci_cordales_prod.pdf';
const salida = process.argv[3] || '/tmp/ci_cordales_relleno.pdf';
const ficheroMapeoFinal = process.argv[4] && existsSync(process.argv[4]) ? process.argv[4] : null;

const PACIENTE_MUESTRA: PatientSnapshot = {
  nombre: 'Antonia',
  apellidos: 'García Ruiz',
  dniNie: '48129765X',
  fechaNacimiento: '1985-03-14',
  edad: 41,
  direccion: 'C/ Mayor 12, 2ºB',
  poblacion: 'Zaragoza',
  telefono: '612 345 678',
  email: 'antonia@ejemplo.es',
  numHistoria: 'H-0001',
  tutorNombre: 'Carlos García Ruiz',
  tutorDni: '48129760Y',
  doctorNombre: 'Dr. Javier Murillo',
  fechaVisita: '14/12/2026',
  firmanteRol: 'PACIENTE',
  firmanteNombre: 'Antonia García Ruiz',
};

async function main() {
  const bytes = new Uint8Array(readFileSync(entrada));

  // --- 1) capa de texto con pdf.js (misma vía que el editor del gestor) ---
  // pdf.js se apropia del buffer (lo transfiere): se relee para el estampado.
  const bytesParaEstampar = new Uint8Array(readFileSync(entrada));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  type DocPdf = {
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (o: { scale: number }) => { width: number; height: number };
      getTextContent: () => Promise<{ items: unknown[] }>;
    }>;
  };
  const doc = (await pdfjs.getDocument({ data: bytes }).promise) as unknown as DocPdf;

  const paginas: PaginaTexto[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n);
    const vp = p.getViewport({ scale: 1 });
    const tc = await p.getTextContent();
    const items = (tc.items || []).filter(
      (x): x is ItemTextoPdf =>
        !!x && typeof (x as ItemTextoPdf).str === 'string' && Array.isArray((x as ItemTextoPdf).transform)
    );
    paginas.push({ pagina: n, ancho: vp.width, alto: vp.height, items });
  }

  // Volcado de las líneas del documento (para revisar qué etiquetas existen).
  console.log('== LÍNEAS DEL DOCUMENTO (pdf.js) ==');
  for (const pag of paginas) {
    const items = [...pag.items].sort(
      (a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]
    );
    let linea: string[] = [];
    let basePrev: number | null = null;
    const vaciar = () => {
      if (linea.length) console.log(`  p${pag.pagina} y=${basePrev}: ${linea.join(' ')}`);
      linea = [];
    };
    for (const it of items) {
      if (basePrev !== null && Math.abs(it.transform[5] - basePrev) > 3) vaciar();
      linea.push(
        `[x=${Math.round(it.transform[4] * 10) / 10}…${Math.round((it.transform[4] + (it.width || 0)) * 10) / 10} t=${Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10}]${JSON.stringify(it.str)}`
      );
      basePrev = it.transform[5];
    }
    vaciar();
  }

  // --- 2) propuestas automáticas (lo que el gestor ve al abrir «Huecos») ---
  const { propuestas, informe } = detectarHuecos(paginas);
  console.log('\n== INFORME DE DETECCIÓN ==');
  console.log(`sinCapaTexto: ${informe.sinCapaTexto} · líneas leídas: ${informe.lineas}`);
  console.log(`colocados: ${informe.colocados} de 15`);
  if (informe.faltan.length) console.log('faltan:', informe.faltan.join(', '));
  console.log('\n== PROPUESTAS (puntos PDF, origen abajo-izquierda) ==');
  for (const h of propuestas) {
    console.log(
      `  ${h.clave.padEnd(16)} página ${h.pagina} · x=${h.x} · y=${h.y}${h.tamano ? ` · tamaño ${h.tamano}` : ''}`
    );
  }

  // --- 2b) mapeo FINAL: el de argv[4] o, si no, las propuestas automáticas ---
  let mapeoFinal: HuecoMapeo[];
  if (ficheroMapeoFinal) {
    mapeoFinal = JSON.parse(readFileSync(ficheroMapeoFinal, 'utf-8')) as HuecoMapeo[];
    console.log(`\n== MAPEO FINAL (${mapeoFinal.length} huecos, de ${ficheroMapeoFinal}) ==`);
  } else {
    mapeoFinal = propuestas;
  }
  for (const h of mapeoFinal) {
    console.log(
      `  ${h.clave.padEnd(16)} página ${h.pagina} · x=${h.x} · y=${h.y}${h.tamano ? ` · tamaño ${h.tamano}` : ''}`
    );
  }
  console.log(
    '\nJSON para PATCH:\n' +
      JSON.stringify(mapeoFinal.map((h) => (h.tamano === 11 || h.tamano === undefined ? { clave: h.clave, pagina: h.pagina, x: h.x, y: h.y } : h)))
  );

  // --- 3) estampar valores de muestra con el código de producción ---
  const relleno = await rellenarPdfPlantilla(bytesParaEstampar, {
    patientData: PACIENTE_MUESTRA,
    camposClinicos: { piezas: '36 y 46' },
    mapeoHuecos: mapeoFinal,
    fecha: new Date('2026-12-14T10:30:00Z'),
  });
  writeFileSync(salida, relleno);
  console.log(`\nPDF relleno de muestra guardado en ${salida} (${relleno.length} bytes)`);

  // --- 4) métricas Helvetica para las etiquetas que se marcan a mano ------
  const docPdfLib = await PDFDocument.load(bytesParaEstampar, { ignoreEncryption: true });
  const font = await docPdfLib.embedFont(StandardFonts.Helvetica);
  const w = (s: string) => Math.round(font.widthOfTextAtSize(s, 10) * 10) / 10;
  console.log('\n== ANCHOS HELVETICA 10pt (para posicionar marcas a mano) ==');
  console.log(`  "__________________) del Dr./Dra. D./Dña. " = ${w('__________________) del Dr./Dra. D./Dña. ')} → doctorNombre p1 x ≈ ${Math.round((31.2 + w('__________________) del Dr./Dra. D./Dña. ')) * 10) / 10}`);
  console.log(`  "Que el Dr. " = ${w('Que el Dr. ')} → doctorNombre p1 x ≈ ${Math.round((66.6 + w('Que el Dr. ')) * 10) / 10}`);
  console.log(`  "pieza" = ${w('pieza')} → piezas p1 x ≈ ${Math.round((297.2 + w('pieza')) * 10) / 10}`);
  console.log(`  "____________, " = ${w('____________, ')} → fechaFirma p1 x ≈ ${Math.round((31.2 + w('____________, ')) * 10) / 10}`);
  console.log(`  "D./Dña." = ${w('D./Dña.')} · "D.N.I." = ${w('D.N.I.')}`);
}

main().catch((e) => {
  console.error('ERROR:', e);
  process.exit(1);
});
