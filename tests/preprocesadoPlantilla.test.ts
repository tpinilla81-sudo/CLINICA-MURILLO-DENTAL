import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { preprocesarPdfPlantilla } from '../src/lib/preprocesadoPlantilla';
import type { HuecoMapeo } from '../src/lib/huecos';

/**
 * TRATAMIENTO DEL PDF AL SUBIRLO (servidor):
 *  - cosecha los campos del formulario ANTES de aplanarlos y los convierte en
 *    ristras estándar «____» (el documento queda correcto para la app),
 *  - aplana/retira el AcroForm y re-guarda normalizado (verifica la relectura),
 *  - convierte las LÍNEAS DE RELLENO vectoriales en ristras estándar,
 *  - reescribe las ristras impresas de puntos/rayas como «____»,
 *  - reconoce la línea de firma clásica (etiqueta «Firma…» debajo) sin tocarla,
 *  - detecta los huecos sobre todo lo anterior y VERIFICA cada ristra
 *    estampada releyendo el PDF final.
 */

const ANCHO = 595.28;
const ALTO = 841.89;

function buscar(propuestas: HuecoMapeo[], clave: string): HuecoMapeo | undefined {
  return propuestas.find((h) => h.clave === clave);
}

describe('pre-procesado de plantillas al subirlas', () => {
  it('un PDF sin formulario se normaliza y se analiza igual (aplanados: 0)', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText('Nombre y apellidos: ', { x: 60, y: 745, size: 11, font: helv });
    page.drawText('________________________', { x: 190, y: 745, size: 11, font: helv });
    page.drawText('Firma del paciente: ', { x: 300, y: 460, size: 12, font: helv });
    page.drawText('________________', { x: 440, y: 460, size: 12, font: helv });
    const entrada = new Uint8Array(await pdf.save());

    const res = await preprocesarPdfPlantilla(entrada);
    expect(res.paginas).toBe(1);
    expect(res.aplanados).toBe(0);
    expect(res.informe.sinCapaTexto).toBe(false);
    expect(buscar(res.propuestas, 'nombreCompleto')).toBeTruthy();
    expect(buscar(res.propuestas, 'firma')).toBeTruthy();
    // el PDF normalizado sigue siendo válido y con una página
    const relectura = await PDFDocument.load(res.bytes, { ignoreEncryption: true });
    expect(relectura.getPageCount()).toBe(1);
    expect(relectura.getForm().getFields().length).toBe(0);
    // las ristras impresas (ya estándar) no se tocan: nada que estampar, pero
    // las propuestas nativas SÍ se verifican en memoria contra el texto
    expect(res.informe.verificados).toEqual({ ok: 1, total: 1 });
    expect(res.informe.origenes?.ristra).toBeGreaterThan(0);
  });

  it('un PDF con formulario AcroForm se APLANA antes de guardarse', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    // texto impreso del consentimiento (lo que ve el gestor)
    page.drawText('D./Dña.____________________ de ____ años', { x: 31, y: 659, size: 10, font: helv });
    page.drawText('Firma del Paciente', { x: 31, y: 129, size: 10, font: helv });
    // campos de formulario ENCIMA (como el CI-CORDALES real que llega del cliente)
    const form = pdf.getForm();
    const campoNombre = form.createTextField('DDña');
    campoNombre.setText('');
    campoNombre.addToPage(page, { x: 64, y: 640, width: 100, height: 17 });

    const entrada = new Uint8Array(await pdf.save());
    // el PDF de entrada SÍ tiene formulario interactivo
    const antes = await PDFDocument.load(entrada, { ignoreEncryption: true });
    expect(antes.getForm().getFields().length).toBe(1);

    const res = await preprocesarPdfPlantilla(entrada);
    expect(res.aplanados).toBe(1);
    expect(res.avisos.some((a) => a.includes('aplanado'))).toBe(true);
    // tras el pre-procesado el formulario HA DESAPARECIDO (no compite con el
    // texto estampado al rellenar)
    const despues = await PDFDocument.load(res.bytes, { ignoreEncryption: true });
    expect(despues.getForm().getFields().length).toBe(0);
    // y el texto impreso sigue intacto: el análisis detecta sus huecos
    expect(buscar(res.propuestas, 'nombreCompleto')).toBeTruthy();
    expect(buscar(res.propuestas, 'edad')).toBeTruthy();
    expect(buscar(res.propuestas, 'firma')).toBeTruthy();
    // el campo caía sobre la ristra impresa: es redundante y NO se convierte
    expect(res.informe.origenes?.formulario).toBe(0);
  });

  it('un PDF sin capa de texto (imagen escaneada) avisa y no propone nada', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    // solo un rectángulo dibujado: sin texto seleccionable
    page.drawRectangle({ x: 60, y: 700, width: 300, height: 30 });
    const entrada = new Uint8Array(await pdf.save());

    const res = await preprocesarPdfPlantilla(entrada);
    expect(res.informe.sinCapaTexto).toBe(true);
    expect(res.propuestas).toEqual([]);
    expect(res.avisos.some((a) => a.includes('escaneo'))).toBe(true);
  });

  it('convierte los CAMPOS de formulario vacíos (sin ristra impresa) en ristras estándar verificadas', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    // etiquetas impresas, pero SIN ristras: los blancos son los campos
    page.drawText('Nombre: ', { x: 60, y: 700, size: 11, font: helv });
    page.drawText('DNI: ', { x: 60, y: 660, size: 11, font: helv });
    const form = pdf.getForm();
    const cNombre = form.createTextField('NombrePaciente');
    cNombre.setText('');
    cNombre.addToPage(page, { x: 120, y: 694, width: 200, height: 18 });
    const cDni = form.createTextField('DniPaciente');
    cDni.setText('');
    cDni.addToPage(page, { x: 120, y: 654, width: 120, height: 18 });

    const res = await preprocesarPdfPlantilla(new Uint8Array(await pdf.save()));

    expect(res.aplanados).toBe(2);
    // los huecos se proponen sobre los campos convertidos
    const nombre = buscar(res.propuestas, 'nombreCompleto');
    const dni = buscar(res.propuestas, 'dniNie');
    expect(nombre).toBeTruthy();
    expect(dni).toBeTruthy();
    expect(nombre!.x).toBeGreaterThan(115);
    expect(nombre!.x).toBeLessThan(140);
    expect(dni!.x).toBeGreaterThan(115);
    // el informe atribuye las propuestas al formulario y verifica las ristras
    expect(res.informe.origenes?.formulario).toBe(2);
    expect(res.informe.verificados).toEqual({ ok: 2, total: 2 });
    // el documento guardado ya NO tiene formulario: quedan las ristras
    const despues = await PDFDocument.load(res.bytes, { ignoreEncryption: true });
    expect(despues.getForm().getFields().length).toBe(0);
  });

  it('convierte las LÍNEAS de relleno vectoriales y reconoce la línea de firma', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    // «Nombre y apellidos: ______________» con la ristra dibujada como LÍNEA
    page.drawText('Nombre y apellidos: ', { x: 60, y: 700, size: 11, font: helv });
    page.drawLine({ start: { x: 190, y: 699 }, end: { x: 420, y: 699 }, thickness: 0.7 });
    // línea de firma clásica: el trazo con la etiqueta DEBAJO
    page.drawLine({ start: { x: 180, y: 140 }, end: { x: 400, y: 140 }, thickness: 0.8 });
    page.drawText('Firma del Paciente', { x: 200, y: 120, size: 11, font: helv });
    // separador suelto (sin etiqueta al lado): NO se convierte
    page.drawLine({ start: { x: 60, y: 400 }, end: { x: 400, y: 400 }, thickness: 0.8 });

    const res = await preprocesarPdfPlantilla(new Uint8Array(await pdf.save()));

    // el hueco de nombre cae sobre la línea convertida
    const nombre = buscar(res.propuestas, 'nombreCompleto');
    expect(nombre).toBeTruthy();
    expect(nombre!.x).toBeGreaterThan(185);
    expect(nombre!.y).toBeGreaterThan(695);
    expect(res.informe.origenes?.linea).toBe(1);
    // solo se estampa la línea con etiqueta (la de firma se conserva, el
    // separador ni se toca): 1 ristra verificada
    expect(res.informe.verificados).toEqual({ ok: 1, total: 1 });
    // la firma se propone SOBRE la línea real, no desplazada bajo la etiqueta
    const firma = buscar(res.propuestas, 'firma');
    expect(firma).toBeTruthy();
    expect(firma!.y).toBeGreaterThan(138);
    expect(firma!.y).toBeLessThan(148);
  });

  it('normaliza las ristras impresas de puntos como «____» estándar', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText('Nombre: ', { x: 60, y: 700, size: 11, font: helv });
    page.drawText('......................', { x: 130, y: 700, size: 11, font: helv });

    const res = await preprocesarPdfPlantilla(new Uint8Array(await pdf.save()));

    // la detección coloca el hueco sobre los puntos…
    expect(buscar(res.propuestas, 'nombreCompleto')).toBeTruthy();
    // …que quedan reescritos como ristra estándar y verificados al releer
    expect(res.informe.normalizados).toBe(1);
    expect(res.informe.verificados).toEqual({ ok: 1, total: 1 });
  });
});
