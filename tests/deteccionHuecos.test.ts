import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  detectarHuecos,
  type ItemTextoPdf,
  type PaginaTexto,
} from '../src/lib/deteccionHuecos';
import { HUECOS_DATOS, normalizarMapeoHuecos, type HuecoMapeo } from '../src/lib/huecos';
import { rellenarPdfPlantilla } from '../src/lib/consentimientosPdf';
import type { PatientSnapshot } from '../src/lib/consentimientos';

// ---------------------------------------------------------------------------
// Helpers: items sintéticos con la misma forma que devuelve pdf.js
// ---------------------------------------------------------------------------

const ANCHO = 595.28;
const ALTO = 841.89;

const item = (str: string, x: number, y: number, fs = 11): ItemTextoPdf => ({
  str,
  transform: [fs, 0, 0, fs, x, y],
  width: str.length * fs * 0.55,
  height: fs,
});

const RISTRA = (n: number) => '_'.repeat(n);

function buscar(propuestas: HuecoMapeo[], clave: string): HuecoMapeo | undefined {
  return propuestas.find((h) => h.clave === clave);
}

function casi(v: number, esperado: number, tolerancia = 3) {
  expect(Math.abs(v - esperado)).toBeLessThanOrEqual(tolerancia);
}

// ---------------------------------------------------------------------------
// Página de consentimiento "realista" con items sintéticos
// ---------------------------------------------------------------------------

function paginaConsentimiento(): PaginaTexto {
  return {
    pagina: 1,
    ancho: ANCHO,
    alto: ALTO,
    items: [
item('CONSENTIMIENTO INFORMADO - CORONA DENTAL', 60, 790, 16),
item('Clínica Murillo Dental - Zaragoza - fecha de actualización: enero 2024', 60, 770, 9),
      // bloque de datos del paciente
item('Nombre y apellidos: ', 60, 745),
item(RISTRA(24), 190, 745),
item('DNI: ', 345, 745),
item(RISTRA(12), 385, 745),
item('Fecha de nacimiento: ', 60, 720),
item(RISTRA(12), 200, 720),
item('Edad: ', 290, 720),
item(RISTRA(4), 340, 720),
item('Domicilio: ', 60, 695),
item(RISTRA(20), 140, 695),
item('Población: ', 300, 695),
item(RISTRA(12), 380, 695),
item('Teléfono: ', 60, 670),
item(RISTRA(12), 135, 670),
item('Email: ', 250, 670),
item(RISTRA(14), 310, 670),
item('Nº de historia clínica: ', 60, 645),
item(RISTRA(8), 220, 645),
item('Tutor legal: ', 60, 620),
item(RISTRA(20), 155, 620),
item('DNI del tutor: ', 330, 620),
item(RISTRA(10), 440, 620),
      // el dentista NO es el paciente
item('Nombre del dentista que realizará el tratamiento: Dr. Murillo', 60, 595),
      // fecha de la visita (agenda) y párrafos informativos
item('Fecha de la visita: ', 60, 580),
item(RISTRA(12), 190, 580),
item('El paciente ha sido informado sobre el tratamiento, sus riesgos y sus alternativas.', 60, 570, 10),
item('El paciente ha sido informado sobre el tratamiento, sus riesgos y sus alternativas.', 60, 555, 10),
      // bloque de firma
item('Fecha: ', 60, 460, 12),
item(RISTRA(12), 110, 460, 12),
item('Firma del paciente: ', 300, 460, 12),
item(RISTRA(16), 440, 460, 12),
      // la firma del dentista NO se estampa
item('Firma del dentista: ', 300, 430, 10),
item(RISTRA(14), 410, 430, 10),
    ],
  };
}

describe('detección automática de huecos · página sintética', () => {
  const res = detectarHuecos([
    paginaConsentimiento(),
    { pagina: 2, ancho: ANCHO, alto: ALTO, items: [item('DNI: ', 60, 700), item(RISTRA(8), 100, 700)] },
  ]);

    it('detecta todos los datos del catálogo (paciente + visita)', () => {
    expect(res.informe.colocados).toBe(HUECOS_DATOS.length);
    expect(res.informe.faltan).toEqual([]);
    expect(res.informe.sinCapaTexto).toBe(false);
    expect(res.informe.lineas).toBeGreaterThan(10);
  });

    it('coloca cada hueco al inicio de su línea en blanco, sobre la línea base', () => {
    casi(buscar(res.propuestas, 'nombreCompleto')!.x, 191);
    expect(buscar(res.propuestas, 'nombreCompleto')!.y).toBe(745);
    casi(buscar(res.propuestas, 'dniNie')!.x, 386);
    expect(buscar(res.propuestas, 'dniNie')!.y).toBe(745);
    casi(buscar(res.propuestas, 'fechaNacimiento')!.x, 201);
    casi(buscar(res.propuestas, 'edad')!.x, 341);
    casi(buscar(res.propuestas, 'direccion')!.x, 141);
    casi(buscar(res.propuestas, 'poblacion')!.x, 381);
    casi(buscar(res.propuestas, 'telefono')!.x, 136);
    casi(buscar(res.propuestas, 'email')!.x, 311);
    casi(buscar(res.propuestas, 'numHistoria')!.x, 221);
    casi(buscar(res.propuestas, 'tutorNombre')!.x, 156);
    casi(buscar(res.propuestas, 'tutorDni')!.x, 441);
    // fecha de la visita: la ristra que sigue a «Fecha de la visita:»
    casi(buscar(res.propuestas, 'fechaVisita')!.x, 191);
    expect(buscar(res.propuestas, 'fechaVisita')!.y).toBe(580);
  });

    it('respeta el tamaño de letra de la etiqueta (12 en el bloque de firma)', () => {
    const fecha = buscar(res.propuestas, 'fechaFirma');
    const firma = buscar(res.propuestas, 'firma');
    casi(fecha!.x, 111);
    expect(fecha!.y).toBe(460);
    expect(fecha!.tamano).toBe(12);
    casi(firma!.x, 441);
    expect(firma!.y).toBe(434); // cuelga del renglón de «Firma del paciente:»
    expect(firma!.tamano).toBe(12);
  });

    it('el nombre del dentista alimenta el hueco del profesional; su firma se ignora', () => {
    // «Nombre del dentista que…» (y=595) ahora SÍ produce hueco: es el
    // profesional que atiende, se rellena con el doctor de la cita.
    expect(buscar(res.propuestas, 'doctorNombre')!.y).toBe(595);
    // pero «Firma del dentista:» (y=430) sigue SIN producir hueco de paciente
    for (const h of res.propuestas) {
      expect(h.y).not.toBe(430);
    }
    expect(buscar(res.propuestas, 'nombreCompleto')!.y).toBe(745);
    expect(buscar(res.propuestas, 'firma')!.y).toBe(434);
  });

    it('la «Fecha:» del bloque de firma gana a la de la cabecera (última del documento)', () => {
    // la cabecera (y=770) también contiene «fecha»; la del final (y=460) es la que vale
    expect(buscar(res.propuestas, 'fechaFirma')!.y).toBe(460);
  });

    it('«Fecha de nacimiento» no se confunde con la de la firma ni con la de la visita', () => {
    // choca: en esa línea ya se propuso fechaNacimiento → fechaFirma no la usa
    const fecha = buscar(res.propuestas, 'fechaFirma')!;
    expect(fecha.y).not.toBe(720);
    // «Fecha de la visita:» (y=580) tampoco la dispara: es su propio hueco
    expect(fecha.y).not.toBe(580);
    expect(buscar(res.propuestas, 'fechaVisita')!.y).toBe(580);
  });

    it('con varias páginas se queda con la PRIMERA aparición de cada dato', () => {
    // la página 2 también tiene «DNI: ___» (y=700): gana la del paciente (página 1, y=745)
    const dni = buscar(res.propuestas, 'dniNie')!;
    expect(dni.pagina).toBe(1);
    expect(dni.y).toBe(745);
  });

    it('el mapeo propuesto pasa la validación de guardado tal cual', () => {
    const r = normalizarMapeoHuecos(res.propuestas, { pdfPaginas: 2 });
    expect(r.ok).toBe(true);
    expect(r.huecos).toHaveLength(res.propuestas.length);
  });
});

describe('detección automática de huecos · casos límite', () => {
    it('PDF sin capa de texto (escaneo): lo informa y no propone nada', () => {
    const res = detectarHuecos([{ pagina: 1, ancho: ANCHO, alto: ALTO, items: [] }]);
    expect(res.informe.sinCapaTexto).toBe(true);
    expect(res.propuestas).toEqual([]);
    expect(res.informe.faltan.length).toBe(HUECOS_DATOS.length);
  });

    it('formulario mínimo: distingue lo que falta de lo que el documento no pide', () => {
    const res = detectarHuecos([
      {
        pagina: 1,
        ancho: ANCHO,
        alto: ALTO,
        items: [item('Nombre: ', 60, 700), item(RISTRA(20), 120, 700), item('Firma: ', 60, 640), item(RISTRA(16), 110, 640)],
      },
    ]);
    expect(res.informe.colocados).toBe(2);
    // el documento solo pide nombre y firma: lo demás NO lo solicita
    expect(res.informe.faltan).toEqual([]);
    expect(res.informe.noSolicitados).toContain('DNI / NIE');
    expect(res.informe.noSolicitados).toContain('Tutor legal (nombre)');
    expect(res.informe.noSolicitados).toContain('Email');
  });

    it('dos etiquetas sobre el mismo blanco: gana la regla más específica', () => {
    const res = detectarHuecos([
      {
        pagina: 1,
        ancho: ANCHO,
        alto: ALTO,
        items: [item('En calidad de tutor, con DNI: ', 60, 700), item(RISTRA(20), 250, 700)],
      },
    ]);
    // la línea casa «tutorNombre» (en calidad de) y «tutorDni» (tutor…DNI) sobre el
    // MISMO blanco: se queda solo con la de mayor prioridad, nunca dos solapadas
    const xs = res.propuestas.filter((h) => h.y === 700).map((h) => h.x);
    const unicos = new Set(xs.map((x) => Math.round(x / 30)));
    expect(unicos.size).toBe(xs.length);
    expect(buscar(res.propuestas, 'tutorDni') || buscar(res.propuestas, 'tutorNombre')).toBeTruthy();
  });

    it('DNI del tutor no dispara el DNI del paciente', () => {
    const res = detectarHuecos([
      {
        pagina: 1,
        ancho: ANCHO,
        alto: ALTO,
        items: [item('Tutor legal: ', 60, 700), item(RISTRA(20), 140, 700), item('DNI: ', 340, 700), item(RISTRA(12), 380, 700)],
      },
    ]);
    // «DNI:» de esa línea es del tutor (patrón tutor…DNI); dniNie está excluido
    const dni = buscar(res.propuestas, 'dniNie');
    const dniTutor = buscar(res.propuestas, 'tutorDni');
    expect(dniTutor).toBeTruthy();
    casi(dniTutor!.x, 381);
    expect(dni).toBeUndefined();
  });
});

describe('detección automática de huecos · formulario clásico (D./Dña., D.N.I., «____ años»)', () => {
  // Reproduce la estructura de la plantilla real «CI-CORDALES» del cliente:
  // formularios antiguos de mecanografía con «D./Dña.______ de ____ años»,
  // «D.N.I.______» (con puntos, sin dos puntos) y «Firma del Paciente» al
  // final de la página sin línea en blanco en su propio renglón.
  const item1 = (str: string, x: number, y: number, fs = 10): ItemTextoPdf => ({
    str,
    transform: [fs, 0, 0, fs, x, y],
    width: str.length * fs * 0.6,
    height: fs,
  });
  const R = (n: number) => '_'.repeat(n);

  const paginaClasica = (): PaginaTexto => ({
    pagina: 1,
    ancho: ANCHO,
    alto: ALTO,
    items: [
      // «D./Dña.____(41)_ de ____ años y» — el nombre y la edad en el MISMO renglón
      item1(`D./Dña.${R(41)}de`, 31, 659),
      item1(R(4), 424, 659),
      item1('años', 482, 659),
      item1('y', 538, 659),
      // «D.N.I.______ en calidad de (paciente/responsable de D./Dña.»
      item1(`D.N.I.${R(14)}`, 31, 640),
      item1('en calidad de (paciente/responsable de D./Dña.', 185, 640),
      // el renglón del dentista: su nombre NO se rellena con datos del paciente
      item1(`${R(18)}) del Dr./Dra. D./Dña. ${R(24)}`, 31, 622),
      item1('Que el Dr. ______________ me ha explicado de manera comprensible lo siguiente:', 67, 570),
      // «En ____, __de____de ___» (fecha partida)
      item1(`${R(12)}, ${R(3)}de${R(12)}de ${R(5)}`, 31, 202),
      item1('Firma del Paciente', 31, 129),
    ],
  });

  it('detecta nombre, edad, DNI y firma en el estilo clásico', () => {
    const res = detectarHuecos([paginaClasica()]);
    expect(res.informe.etiquetasColocadas).toEqual(
      expect.arrayContaining(['Nombre y apellidos', 'Edad', 'DNI / NIE', 'Tutor legal (nombre)', 'Firma manuscrita'])
    );
    // nombre: al principio de la ristra grande que sigue a «D./Dña.»
    casi(buscar(res.propuestas, 'nombreCompleto')!.x, 31 + 8 * 6, 8);
    expect(buscar(res.propuestas, 'nombreCompleto')!.y).toBe(659);
    // edad: la ristra «____» justo antes de «años» (mismo renglón que el nombre)
    casi(buscar(res.propuestas, 'edad')!.x, 425, 3);
    expect(buscar(res.propuestas, 'edad')!.y).toBe(659);
    // DNI: la ristra que sigue a «D.N.I.» (con puntos, sin dos puntos)
    casi(buscar(res.propuestas, 'dniNie')!.x, 31 + 6 * 6, 8);
    expect(buscar(res.propuestas, 'dniNie')!.y).toBe(640);
  });

  it('informe honesto: colocados 8 (con la fecha de firma), nada pendiente y 7 no solicitados', () => {
    const res = detectarHuecos([paginaClasica()]);
    // la fecha de firma está cubierta por sus sub-claves (día/mes/año)
    expect(res.informe.colocados).toBe(8);
    expect(res.informe.etiquetasColocadas).toContain('Fecha de la firma');
    // este documento clásico no pide más datos de paciente: nada «falta»
    expect(res.informe.faltan).toEqual([]);
    expect(res.informe.noSolicitados).toEqual([
      'Fecha de nacimiento',
      'Dirección',
      'Móvil / teléfono',
      'Email',
      'Nº de historia',
      'DNI del tutor',
      'Fecha de la visita',
    ]);
  });

  it('la firma va DEBAJO del renglón «Firma del Paciente» (sin blanco en línea)', () => {
    const res = detectarHuecos([paginaClasica()]);
    const f = buscar(res.propuestas, 'firma')!;
    // x: al final del renglón; y: la imagen completa por debajo de la etiqueta
    casi(f.x, 31 + 17 * 6 + 4, 8);
    expect(f.y).toBe(129 - 62);
  });

  it('el nombre del DOCTOR se propone en sus dos blancos (cabecera y cuerpo)', () => {
    const res = detectarHuecos([paginaClasica()]);
    const doctores = res.propuestas.filter((h) => h.clave === 'doctorNombre');
    // «____) del Dr./Dra. D./Dña. ____»: el blanco del dentista de la cabecera
    // (la ristra final; la inicial es del «responsable de D./Dña.»).
    expect(doctores.length).toBe(2);
    casi(doctores[0].x, 31 + 42 * 6, 12); // tras «____) del Dr./Dra. D./Dña. »
    expect(doctores[0].y).toBe(622);
    // «Que el Dr. ________ me ha explicado…»: el blanco del cuerpo
    casi(doctores[1].x, 67 + 11 * 6, 8);
    expect(doctores[1].y).toBe(570);
    // en esos renglones solo viven el doctor y (en el 622) el blanco del
    // «responsable de D./Dña.» que cayó al renglón siguiente
    for (const h of res.propuestas) {
      if (h.y === 570) expect(h.clave).toBe('doctorNombre');
      if (h.y === 622) expect(['doctorNombre', 'tutorNombre']).toContain(h.clave);
    }
  });

  it('el blanco del «responsable de D./Dña.» cae en el renglón SIGUIENTE', () => {
    const res = detectarHuecos([paginaClasica()]);
    // «…en calidad de (paciente/responsable de D./Dña.» no deja sitio y el
    // blanco (__________________)  abre el renglón siguiente: ahí va el tutor.
    const t = buscar(res.propuestas, 'tutorNombre')!;
    casi(t.x, 31, 4);
    expect(t.y).toBe(622);
  });

  it('la fecha partida «____, __de____de ___» se propone por separado', () => {
    const res = detectarHuecos([paginaClasica()]);
    // población → primer blanco; día/mes/año → sus tres blancos
    const pob = buscar(res.propuestas, 'poblacion')!;
    casi(pob.x, 31, 4);
    expect(pob.y).toBe(202);
    casi(buscar(res.propuestas, 'fechaFirmaDia')!.x, 31 + 14 * 6, 8);
    casi(buscar(res.propuestas, 'fechaFirmaMes')!.x, 31 + 19 * 6, 8);
    casi(buscar(res.propuestas, 'fechaFirmaAnio')!.x, 31 + 34 * 6, 8);
    // las sub-claves pasan la validación de guardado
    const r = normalizarMapeoHuecos(res.propuestas, { pdfPaginas: 1 });
    expect(r.ok).toBe(true);
  });

  it('detecta el campo clínico por su etiqueta («Pieza/s» → blanco de «pieza___»)', () => {
    const pagina: PaginaTexto = {
      pagina: 1,
      ancho: ANCHO,
      alto: ALTO,
      items: [
        item1('1.- Considera indicada la extracción de la pieza', 31, 551),
        item1(`${R(10)},`, 297, 551),
        item1('siendo el motivo de la extracción', 31, 533),
        item1(`${R(14)}.`, 208, 533),
      ],
    };
    const res = detectarHuecos([pagina], [
      { clave: 'piezas', etiqueta: 'Pieza/s dental/es' },
      { clave: 'motivo', etiqueta: 'Motivo de la extracción' },
    ]);
    // «pieza__________»: el blanco de las piezas
    const p = res.propuestas.find((h) => h.clave === 'piezas');
    expect(p).toBeTruthy();
    casi(p!.x, 298, 6);
    expect(p!.y).toBe(551);
    // «extracción__________» (el motivo, con acento en el texto y sin él en
    // la etiqueta): también se coloca
    const mo = res.propuestas.find((h) => h.clave === 'motivo');
    expect(mo).toBeTruthy();
    casi(mo!.x, 209, 6);
    expect(mo!.y).toBe(533);
    expect(res.informe.camposClinicosColocados).toEqual([
      'Pieza/s dental/es',
      'Motivo de la extracción',
    ]);
    // sin ristra detrás, la palabra no dispara falsos blancos
    const paginaSinBlancos: PaginaTexto = {
      pagina: 1,
      ancho: ANCHO,
      alto: ALTO,
      items: [
        item1('1.- Considera indicada la extracción de la pieza 36 y 46', 31, 551),
        item1('siendo el motivo de la extracción la caries.', 31, 533),
      ],
    };
    const res2 = detectarHuecos([paginaSinBlancos], [
      { clave: 'piezas', etiqueta: 'Pieza/s dental/es' },
      { clave: 'motivo', etiqueta: 'Motivo de la extracción' },
    ]);
    expect(res2.propuestas).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Integración: PDF REAL dibujado con pdf-lib, leído con pdf.js (igual que el
// editor del gestor), detectado, rellenado y vuelto a leer para comprobar que
// cada dato quedó en su hueco exacto.
// ---------------------------------------------------------------------------

type DocPdfNode = {
  numPages: number;
  getPage: (n: number) => Promise<{
    getViewport: (o: { scale: number }) => { width: number; height: number };
    getTextContent: () => Promise<{ items: unknown[] }>;
  }>;
};

async function extraerConPdfjs(bytes: Uint8Array): Promise<PaginaTexto[]> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
    getDocument: (o: { data: Uint8Array }) => { promise: Promise<DocPdfNode> };
  };
  // copia de trabajo: pdf.js se apropia del buffer que recibe
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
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
  return paginas;
}

const PACIENTE: PatientSnapshot = {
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
  // contexto de la visita: tanda nacida de la AGENDA
  doctorNombre: 'Dra. Lucía Navarro',
  fechaVisita: '14/12/2026',
  firmanteRol: 'PACIENTE',
  firmanteNombre: 'Antonia García Ruiz',
};

describe('detección automática · integración con PDF real (pdf-lib → pdf.js → relleno)', () => {
    it('detecta en un PDF real y rellena cada dato en su hueco exacto', async () => {
    // 1) dibujar el consentimiento como lo haría un procesador de textos
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    const w = (s: string, size = 11) => helv.widthOfTextAtSize(s, size);
    const linea = (y: number, fs = 11, ...trs: [string, number][]) => {
      for (const [s, x] of trs) page.drawText(s, { x, y, size: fs, font: helv });
    };
    linea(745, 11, ['Nombre y apellidos: ', 60], [RISTRA(24), 190], ['DNI: ', 345], [RISTRA(12), 385]);
    linea(720, 11, ['Fecha de nacimiento: ', 60], [RISTRA(12), 200], ['Edad: ', 290], [RISTRA(4), 340]);
    linea(695, 11, ['Domicilio: ', 60], [RISTRA(20), 140], ['Población: ', 300], [RISTRA(12), 380]);
    linea(670, 11, ['Teléfono: ', 60], [RISTRA(12), 135], ['Email: ', 250], [RISTRA(14), 310]);
    linea(645, 11, ['Nº de historia clínica: ', 60], [RISTRA(8), 220]);
    linea(620, 11, ['Tutor legal: ', 60], [RISTRA(20), 155], ['DNI del tutor: ', 330], [RISTRA(10), 440]);
    linea(595, 11, ['Nombre del dentista que realizará el tratamiento: Dr. Murillo', 60]);
    linea(580, 11, ['Fecha de la visita: ', 60], [RISTRA(12), 190]);
    linea(460, 12, ['Fecha: ', 60], [RISTRA(12), 110], ['Firma del paciente: ', 300], [RISTRA(16), 440]);
    const plantilla = new Uint8Array(await pdf.save());

    // 2) extraer el texto con pdf.js (lo mismo que hace el editor en el navegador)
    const paginas = await extraerConPdfjs(plantilla);
    const { propuestas, informe } = detectarHuecos(paginas);
    expect(informe.colocados).toBe(HUECOS_DATOS.length);
    expect(informe.faltan).toEqual([]);

    // las propuestas caen dentro de las líneas en blanco dibujadas
    const nombre = buscar(propuestas, 'nombreCompleto')!;
    casi(nombre.x, 190 + 2, 4);
    expect(nombre.y).toBe(745);
    const finEtiquetaReal = 60 + w('Nombre y apellidos: ');
    expect(nombre.x).toBeGreaterThan(finEtiquetaReal); // no pisa la etiqueta

    // 3) rellenar la plantilla como en la tablet (rellenarPdfPlantilla del servidor)
    const relleno = await rellenarPdfPlantilla(plantilla, {
      patientData: PACIENTE,
      camposClinicos: {},
      mapeoHuecos: propuestas,
      fecha: new Date('2026-12-13T10:30:00Z'),
    });

    // 4) releer el PDF relleno y comprobar que cada dato está EN SU HUECO
    const paginasRelleno = await extraerConPdfjs(relleno);
    const items = paginasRelleno[0].items;
    const itemCon = (s: string) => items.find((x) => x.str.includes(s));
    const enHueco = (clave: string, texto: string) => {
      const h = buscar(propuestas, clave)!;
      const item = itemCon(texto);
      expect(item, `${texto} debe estar en el PDF relleno`).toBeTruthy();
      casi(item!.transform[4], h.x, 2.5); // misma x que el hueco
      expect(item!.transform[5]).toBe(h.y); // misma línea base
    };
    enHueco('nombreCompleto', 'Antonia García Ruiz');
    enHueco('dniNie', '48129765X');
    enHueco('fechaNacimiento', '14/03/1985');
    enHueco('edad', '41');
    enHueco('direccion', 'C/ Mayor 12');
    enHueco('poblacion', 'Zaragoza');
    enHueco('telefono', '612 345 678');
    enHueco('email', 'antonia@ejemplo.es');
    enHueco('numHistoria', 'H-0001');
    enHueco('tutorNombre', 'Carlos García Ruiz');
    enHueco('tutorDni', '48129760Y');
    // contexto de la visita (tanda nacida de la agenda)
    enHueco('doctorNombre', 'Dra. Lucía Navarro');
    enHueco('fechaVisita', '14/12/2026');
    enHueco('fechaFirma', '13/12/2026');

    // el nombre del dentista NO se rellenó con datos del paciente
    expect(itemCon('Dr. Murillo')).toBeTruthy();
    expect(items.some((x) => x.str.includes('Dr. Antonia'))).toBe(false);
  });
});

describe('detección + relleno · CI clásico estilo CI-CORDALES (pdf-lib → pdf.js)', () => {
  it('detecta doctor (×2), tutor en el renglón siguiente, pieza clínica y fecha partida, y lo rellena', async () => {
    // 1) dibujar el consentimiento clásico como el real del cliente
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([ANCHO, ALTO]);
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    const w = (s: string, size = 10) => helv.widthOfTextAtSize(s, size);
    const R10 = RISTRA;

    // «D./Dña._______________________de ____ años y»
    page.drawText(`D./Dña.${R10(43)}de`, { x: 31, y: 659, size: 10, font: helv });
    page.drawText(R10(4), { x: 424, y: 659, size: 10, font: helv });
    page.drawText('años y', { x: 482, y: 659, size: 10, font: helv });
    // «D.N.I.______________ en calidad de (paciente/responsable de D./Dña.»
    page.drawText(`D.N.I.${R10(14)}`, { x: 31, y: 640, size: 10, font: helv });
    page.drawText('en calidad de (paciente/responsable de D./Dña.', { x: 185, y: 640, size: 10, font: helv });
    // «__________________) del Dr./Dra. D./Dña. _________________________»
    page.drawText(`${R10(18)}) del Dr./Dra. D./Dña. ${R10(24)}`, { x: 31, y: 622, size: 10, font: helv });
    // «Que el Dr. ________ me ha explicado…»
    page.drawText('Que el Dr. ______________ me ha explicado de manera comprensible lo siguiente:', {
      x: 67,
      y: 570,
      size: 10,
      font: helv,
    });
    // «…extracción de la pieza__________,» (campo clínico)
    page.drawText('1.- Considera indicada la extracción de la pieza', { x: 31, y: 552, size: 10, font: helv });
    page.drawText(`${R10(10)},`, { x: 321, y: 552, size: 10, font: helv });
    // «____________, ___de____________de _____»
    page.drawText(`${R10(12)}, ${R10(3)}de${R10(12)}de ${R10(5)}`, { x: 31, y: 202, size: 10, font: helv });
    page.drawText('Firma del Paciente', { x: 31, y: 129, size: 10, font: helv });
    const plantilla = new Uint8Array(await pdf.save());

    // 2) extraer el texto con pdf.js y detectar CON el campo clínico
    const paginas = await extraerConPdfjs(plantilla);
    const { propuestas, informe } = detectarHuecos(paginas, [
      { clave: 'piezas', etiqueta: 'Pieza/s dental/es' },
    ]);

    const doctores = propuestas.filter((h) => h.clave === 'doctorNombre');
    expect(doctores.length).toBe(2);
    // cabecera: la ristra que cierra «del Dr./Dra. D./Dña. ___» (la posición
    // exacta se reparte por caracteres del renglón: tolerancia de propuesto)
    const xDoctorCabecera = 31 + w(`${R10(18)}) del Dr./Dra. D./Dña. `);
    casi(doctores[0].x, xDoctorCabecera, 25);
    expect(doctores[0].y).toBe(622);
    // cuerpo: «Que el Dr. ___»
    const xDoctorCuerpo = 67 + w('Que el Dr. ');
    casi(doctores[1].x, xDoctorCuerpo, 8);
    expect(doctores[1].y).toBe(570);

    // tutor: el blanco que abre el renglón siguiente al «…responsable de D./Dña.»
    const tutor = buscar(propuestas, 'tutorNombre')!;
    casi(tutor.x, 31, 4);
    expect(tutor.y).toBe(622);

    // pieza clínica detectada por su etiqueta (la ristra es un ítem aparte
    // en este PDF dibujado: su x exacta es 321, +1 del ajuste de blanco)
    const piezas = buscar(propuestas, 'piezas')!;
    casi(piezas.x, 322, 4);
    expect(piezas.y).toBe(552);
    expect(informe.camposClinicosColocados).toEqual(['Pieza/s dental/es']);

    // fecha partida: población + día + mes + año en sus blancos
    casi(buscar(propuestas, 'poblacion')!.x, 31, 4);
    casi(buscar(propuestas, 'fechaFirmaDia')!.x, 31 + w(`${R10(12)}, `), 15);
    casi(buscar(propuestas, 'fechaFirmaMes')!.x, 31 + w(`${R10(12)}, ${R10(3)}de`), 15);
    casi(buscar(propuestas, 'fechaFirmaAnio')!.x, 31 + w(`${R10(12)}, ${R10(3)}de${R10(12)}de `), 15);
    expect(buscar(propuestas, 'poblacion')!.y).toBe(202);

    // 3) rellenar y releer: cada valor quedó en su blanco exacto
    const relleno = await rellenarPdfPlantilla(plantilla, {
      patientData: { ...PACIENTE, doctorNombre: 'Dra. Lucía Navarro', poblacion: 'Zaragoza' },
      camposClinicos: { piezas: '36 y 46' },
      mapeoHuecos: propuestas,
      fecha: new Date('2026-12-14T11:00:00Z'),
    });
    const items = (await extraerConPdfjs(relleno))[0].items;
    const itemCon = (s: string) => items.find((x) => x.str.includes(s));
    const en = (clave: string, texto: string) => {
      const h = buscar(propuestas, clave)!;
      const it = itemCon(texto);
      expect(it, `${texto} debe estar en el PDF relleno`).toBeTruthy();
      casi(it!.transform[4], h.x, 2.5);
      expect(it!.transform[5]).toBe(h.y);
    };
    // los DOS blancos del doctor llevan el mismo profesional
    const dra = items.filter((x) => x.str.includes('Dra. Lucía Navarro'));
    expect(dra.length).toBe(2);
    casi(dra[0].transform[4], doctores[0].x, 2.5);
    casi(dra[1].transform[4], doctores[1].x, 2.5);
    en('tutorNombre', 'Carlos García Ruiz');
    en('piezas', '36 y 46');
    en('poblacion', 'Zaragoza');
    // fecha partida: día, mes (en español) y año por separado
    en('fechaFirmaDia', '14');
    en('fechaFirmaMes', 'diciembre');
    en('fechaFirmaAnio', '2026');
  });
});
