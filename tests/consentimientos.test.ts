import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  CADUCIDAD_SESION_MS,
  calcularEdad,
  esMenorDeEdad,
  fechaNacimientoISO,
  formatoFechaHoraEs,
  generarCodigoSesion,
  generarTokenSesion,
  nombreArchivoConsentimiento,
  normalizarDefinicionCampos,
  normalizarPalabrasClave,
  normalizarTextoVisita,
  normalizarValoresCampos,
  plantillaCoincideVisita,
  rolFirmanteValido,
  sanearTextoWinAnsi,
  sesionViva,
} from '@/lib/consentimientos';
import { calcularHashSha256, generarPdfConsolidado } from '@/lib/consentimientosPdf';

// ---------------------------------------------------------------------------
// Definición de campos clínicos de plantillas
// ---------------------------------------------------------------------------

describe('normalizarDefinicionCampos', () => {
  it('acepta una lista válida y normaliza tipos', () => {
    const r = normalizarDefinicionCampos([
      { clave: 'piezas', etiqueta: 'Pieza/s dental/es', tipo: 'texto', opcional: true },
      { clave: 'motivo', etiqueta: 'Motivo', tipo: 'textoLargo', opcional: false },
      { clave: 'tipo_anestesia', etiqueta: 'Tipo', tipo: 'lista', opcional: false, opciones: ['Infiltrativa', 'Troncular'] },
    ]);
    expect(r.ok).toBe(true);
    expect(r.campos).toHaveLength(3);
    expect(r.campos[2].opciones).toEqual(['Infiltrativa', 'Troncular']);
  });

  it('acepta la definición como string JSON (la envía el textarea del gestor)', () => {
    const r = normalizarDefinicionCampos(
      '[{ "clave": "piezas", "etiqueta": "Piezas", "tipo": "texto", "opcional": true }]'
    );
    expect(r.ok).toBe(true);
    expect(r.campos[0].clave).toBe('piezas');
  });

  it('rechaza claves con caracteres raros', () => {
    const r = normalizarDefinicionCampos([{ clave: 'piezas 1!', etiqueta: 'X', tipo: 'texto', opcional: true }]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/clave/);
  });

  it('rechaza claves duplicadas', () => {
    const r = normalizarDefinicionCampos([
      { clave: 'motivo', etiqueta: 'A', tipo: 'texto', opcional: true },
      { clave: 'motivo', etiqueta: 'B', tipo: 'texto', opcional: true },
    ]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/repetida/);
  });

  it('rechaza tipos no válidos', () => {
    const r = normalizarDefinicionCampos([{ clave: 'x', etiqueta: 'X', tipo: 'numero', opcional: true }]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/tipo/i);
  });

  it('rechaza listas sin opciones', () => {
    const r = normalizarDefinicionCampos([{ clave: 'x', etiqueta: 'X', tipo: 'lista', opcional: false, opciones: [] }]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/lista/);
  });

  it('vacio y null significan "sin campos clínicos"', () => {
    expect(normalizarDefinicionCampos(null).ok).toBe(true);
    expect(normalizarDefinicionCampos([]).ok).toBe(true);
    expect(normalizarDefinicionCampos('  ').ok).toBe(true);
  });
});

describe('normalizarValoresCampos', () => {
  const def = normalizarDefinicionCampos([
    { clave: 'piezas', etiqueta: 'Pieza/s dental/es', tipo: 'texto', opcional: true },
    { clave: 'motivo', etiqueta: 'Motivo', tipo: 'textoLargo', opcional: false },
    { clave: 'tipo', etiqueta: 'Tipo de anestesia', tipo: 'lista', opcional: false, opciones: ['Infiltrativa', 'Troncular'] },
    { clave: 'fecha_revision', etiqueta: 'Fecha de revisión', tipo: 'fecha', opcional: true },
  ]).campos;

  it('acepta valores válidos y recorta los espacios', () => {
    const r = normalizarValoresCampos(def, {
      piezas: ' 16 y 26 ',
      motivo: 'Endodoncia por caries profunda',
      tipo: 'Infiltrativa',
    });
    expect(r.ok).toBe(true);
    expect(r.valores.piezas).toBe('16 y 26');
    expect(r.valores.motivo).toBe('Endodoncia por caries profunda');
  });

  it('exige los campos obligatorios', () => {
    const r = normalizarValoresCampos(def, { piezas: '16' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Motivo/);
  });

  it('rechaza valores fuera de las opciones de la lista', () => {
    const r = normalizarValoresCampos(def, { motivo: 'x', tipo: 'General' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/opciones/);
  });

  it('rechaza fechas mal formadas', () => {
    const r = normalizarValoresCampos(def, { motivo: 'x', tipo: 'Troncular', fecha_revision: '12/03/2027' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/fecha/i);
  });

  it('descarta claves que no están en la definición', () => {
    const r = normalizarValoresCampos(def, { motivo: 'x', tipo: 'Troncular', campo_intruso: 'SÍ' });
    expect(r.ok).toBe(true);
    expect(r.valores).not.toHaveProperty('campo_intruso');
  });
});

// ---------------------------------------------------------------------------
// Paciente: edad, menor, rol firmante
// ---------------------------------------------------------------------------

describe('calcularEdad y esMenorDeEdad', () => {
  const hoy = new Date(2026, 11, 11); // 11/12/2026

  it('calcula la edad con cumpleaños ya pasado y pendiente', () => {
    expect(calcularEdad(new Date(1990, 3, 15), hoy)).toBe(36);
    expect(calcularEdad(new Date(1990, 11, 20), hoy)).toBe(35);
  });

  it('devuelve null sin fecha o con fecha absurda', () => {
    expect(calcularEdad(null, hoy)).toBeNull();
    expect(calcularEdad('no-fecha', hoy)).toBeNull();
  });

  it('menor de edad → true solo bajo 18', () => {
    expect(esMenorDeEdad(calcularEdad(new Date(2015, 0, 1), hoy))).toBe(true);
    // Nacido el 11/12/2008: cumple 18 JUSTO hoy (11/12/2026) → ya no es menor.
    expect(esMenorDeEdad(calcularEdad(new Date(2008, 11, 11), hoy))).toBe(false);
  });

  it('fechaNacimientoISO produce YYYY-MM-DD', () => {
    expect(fechaNacimientoISO(new Date(2015, 0, 5))).toBe('2015-01-05');
    expect(fechaNacimientoISO(null)).toBe('');
  });

  it('rolFirmanteValido solo admite PACIENTE / TUTOR_LEGAL', () => {
    expect(rolFirmanteValido('PACIENTE')).toBe(true);
    expect(rolFirmanteValido('TUTOR_LEGAL')).toBe(true);
    expect(rolFirmanteValido('ADMIN')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Token, código de sesión y caducidad
// ---------------------------------------------------------------------------

describe('token y código de sesión', () => {
  it('el token son 48 hex deterministas a partir de los bytes', () => {
    const bytes = new Uint8Array(24).fill(0xab);
    expect(generarTokenSesion(bytes)).toBe('ab'.repeat(24));
    expect(generarTokenSesion()).toMatch(/^[0-9a-f]{48}$/);
  });

  it('el código corto tiene formato XXXX-XXXX sin caracteres confusos', () => {
    const codigo = generarCodigoSesion(new Uint8Array([0, 0, 0, 0]));
    expect(codigo).toMatch(/^[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$/);
    expect(codigo).toBe('AAAA-AAAA');
    const aleatorio = generarCodigoSesion();
    expect(aleatorio).not.toContain('O');
    expect(aleatorio).not.toContain('0');
    expect(aleatorio).not.toContain('1');
  });

  it('las sesiones caducan a las 24 h y solo si estaban abiertas', () => {
    const creada = new Date(2026, 11, 10, 10, 0, 0);
    const dentro = new Date(creada.getTime() + CADUCIDAD_SESION_MS - 60_000);
    const fuera = new Date(creada.getTime() + CADUCIDAD_SESION_MS + 60_000);
    expect(sesionViva('PENDIENTE', creada, dentro)).toBe(true);
    expect(sesionViva('EN_CURSO', creada, dentro)).toBe(true);
    expect(sesionViva('PENDIENTE', creada, fuera)).toBe(false);
    expect(sesionViva('COMPLETADA', creada, dentro)).toBe(false);
    expect(sesionViva('ANULADA', creada, dentro)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Texto y nombres de archivo
// ---------------------------------------------------------------------------

describe('sanearTextoWinAnsi y nombreArchivoConsentimiento', () => {
  it('conserva acentos, ñ y ·; sustituye guiones largos y flechas', () => {
    expect(sanearTextoWinAnsi('Anestesia infiltrativa · pieza 16 — endodoncia')).toBe(
      'Anestesia infiltrativa · pieza 16 - endodoncia'
    );
    expect(sanearTextoWinAnsi('año «dos» … ' + '→')).toBe('año «dos» ... ->');
    expect(sanearTextoWinAnsi('nº1')).toContain('nº1');
  });

  it('elimina caracteres fuera de WinAnsi sin romper la codificación', () => {
    const salida = sanearTextoWinAnsi('привет ' + String.fromCodePoint(0x1F600));
    expect(salida).not.toContain('п');
  });

  it('el nombre de archivo es ASCII seguro con fecha-hora', () => {
    const nombre = nombreArchivoConsentimiento(
      'Anestesia local',
      { nombre: 'María', apellidos: 'Ñúñez García' },
      new Date(2026, 11, 11, 16, 32)
    );
    expect(nombre).toBe('Consentimiento_Anestesia_local_Maria_Nunez_Garcia_20261211-1632.pdf');
    expect(nombre).not.toMatch(/[^A-Za-z0-9_.-]/);
  });

  it('formatoFechaHoraEs es dd/MM/yyyy HH:mm', () => {
    expect(formatoFechaHoraEs(new Date(2026, 11, 11, 9, 5))).toBe('11/12/2026 09:05');
  });
});

// ---------------------------------------------------------------------------
// PDF consolidado
// ---------------------------------------------------------------------------

describe('generarPdfConsolidado', () => {
  const PNG_1PX =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  async function plantillaDePrueba(paginas = 2): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 0; i < paginas; i++) {
      const page = doc.addPage([595.28, 841.89]);
      page.drawText(`Consentimiento de prueba — página ${i + 1}`, {
        x: 50,
        y: 750,
        size: 14,
        font,
      });
    }
    return doc.save();
  }

  it('genera un PDF válido: plantilla + página de constancia con firma', async () => {
    const plantillaPdf = await plantillaDePrueba(2);
    const firmaPng = new Uint8Array(Buffer.from(PNG_1PX, 'base64'));
    const firmadoAt = new Date(2026, 11, 11, 16, 32);

    const bytes = await generarPdfConsolidado({
      plantillaPdf,
      plantillaNombre: 'Anestesia local',
      plantillaVersion: 3,
      patientData: {
        nombre: 'María',
        apellidos: 'García López',
        dniNie: '12345678Z',
        fechaNacimiento: '1990-04-15',
        edad: 36,
        direccion: 'Calle Mayor 1',
        poblacion: 'Murcia',
        telefono: '600000000',
        email: 'maria@example.com',
        numHistoria: 'H-0001',
        tutorNombre: '',
        tutorDni: '',
        firmanteRol: 'PACIENTE',
        firmanteNombre: 'María García López',
      },
      definicionCampos: [
        { clave: 'piezas', etiqueta: 'Pieza/s dental/es', tipo: 'texto', opcional: true },
      ],
      camposClinicos: { piezas: '16 y 26' },
      firmaPng,
      firmadoAt,
      codigoVerificacion: 'AB2C-3D4E-1',
    });

    expect(Buffer.from(bytes.slice(0, 5)).toString('latin1')).toBe('%PDF-');

    const resultado = await PDFDocument.load(bytes);
    expect(resultado.getPageCount()).toBe(3); // 2 plantilla + 1 constancia

    // El hash es el de los bytes guardados (SHA-256).
    const hash = calcularHashSha256(bytes);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('el mismo PDF produce siempre el mismo hash y uno distinto otro hash', async () => {
    const plantillaPdf = await plantillaDePrueba(1);
    const firmaPng = new Uint8Array(Buffer.from(PNG_1PX, 'base64'));
    const base = {
      plantillaPdf,
      plantillaNombre: 'Endodoncia',
      plantillaVersion: 1,
      patientData: {
        nombre: 'Juan',
        apellidos: 'Pérez',
        dniNie: '',
        fechaNacimiento: '',
        edad: null,
        direccion: '',
        poblacion: '',
        telefono: '',
        email: '',
        numHistoria: '',
        tutorNombre: '',
        tutorDni: '',
        firmanteRol: 'PACIENTE',
        firmanteNombre: 'Juan Pérez',
      },
      definicionCampos: [],
      camposClinicos: {},
      firmaPng,
      firmadoAt: new Date(2026, 11, 11, 10, 0),
      codigoVerificacion: 'AAAA-BBBB-1',
    };
    const a = calcularHashSha256(await generarPdfConsolidado(base));
    const b = calcularHashSha256(await generarPdfConsolidado(base));
    const c = calcularHashSha256(new Uint8Array([1, 2, 3]));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

// ---------------------------------------------------------------------------
// Sugerencias de plantillas por VISITA (agenda → tablet)
// ---------------------------------------------------------------------------

describe('palabras clave y sugerencias por visita', () => {
  it('normalizarTextoVisita quita acentos, mayúsculas y espacios dobles', () => {
    expect(normalizarTextoVisita('  Endodoncia   PIEZA  36 ')).toBe('endodoncia pieza 36');
    expect(normalizarTextoVisita('LIMPIEZA con anestesia')).toBe('limpieza con anestesia');
    expect(normalizarTextoVisita('Ortodoncia brackets')).toBe('ortodoncia brackets');
  });

  it('normalizarPalabrasClave acepta CSV, lista JSON y quita duplicados', () => {
    const a = normalizarPalabrasClave(' Endodoncia , endodoncia, conducto');
    expect(a.ok).toBe(true);
    expect(a.palabras).toEqual(['endodoncia', 'conducto']);
    const b = normalizarPalabrasClave(['Ortodoncia', ' brackets ']);
    expect(b.ok).toBe(true);
    expect(b.palabras).toEqual(['ortodoncia', 'brackets']);
    const vacio = normalizarPalabrasClave('');
    expect(vacio.ok).toBe(true);
    expect(vacio.palabras).toEqual([]);
  });

  it('normalizarPalabrasClave rechaza más de 10 términos y valores no textuales', () => {
    const muchas = Array.from({ length: 11 }, (_, i) => `palabra${i}`);
    expect(normalizarPalabrasClave(muchas).ok).toBe(false);
    expect(normalizarPalabrasClave(42).ok).toBe(false);
  });

  it('la sugerencia casa sin acentos ni mayúsculas con el texto de la visita', () => {
    const texto = normalizarTextoVisita('Endodoncia pieza 36 con ANESTESIA local');
    expect(plantillaCoincideVisita(['endodoncia', 'conducto'], texto)).toBe(true);
    expect(plantillaCoincideVisita(['ortodoncia'], texto)).toBe(false);
    expect(plantillaCoincideVisita([], texto)).toBe(false);
    expect(plantillaCoincideVisita(['anestesia'], texto)).toBe(true);
  });

  it('una pieza dental numérica en el motivo puede activar la plantilla', () => {
    const texto = normalizarTextoVisita('Revisión y 36');
    expect(plantillaCoincideVisita(['36'], texto)).toBe(true);
    expect(plantillaCoincideVisita(['37'], texto)).toBe(false);
  });
});
