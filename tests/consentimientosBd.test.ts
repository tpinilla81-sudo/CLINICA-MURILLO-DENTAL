import { describe, expect, it } from 'vitest';
import zlib from 'node:zlib';
import {
  aplicarReemplazos,
  calcularDiff,
  detectarIdentidad,
  esEstadoConsentimiento,
  normalizarClinicas,
  normalizarTratamientos,
  resaltarCambio,
  transicionEstadoValida,
  validarConsentimiento,
  type IdentidadEmpresa,
  type PropuestaReemplazo,
} from '@/lib/consentimientosBd';
import {
  detectarTipoArchivo,
  extraerTextoDocx,
  xmlWordATexto,
} from '@/lib/consentimientosBdArchivo';

// ---------------------------------------------------------------------------
// Utilidades del test
// ---------------------------------------------------------------------------

const EMPRESA: IdentidadEmpresa = {
  nombre: 'Clínica Dental Dr. Pablo Murillo',
  razonSocial: 'Murillo Dental Zaragoza S.L.P.',
  cif: 'B-99123456',
  direccion: 'Calle Mayor 12',
  ciudad: 'Zaragoza',
  telefono: '976 111 222',
  email: 'clinica@murillo.es',
  logoUrl: '/logo-clinica.svg',
};

const TEXTO_ORIGEN = [
  'Clínica Dental Sonrisa Feliz S.L.',
  'CIF: B-87654321',
  'Calle del Sol 45, 28001 Madrid',
  'Teléfono: 915 555 666 · www.clinicasonrisa.es',
  'Email: info@clinicasonrisa.es',
  '',
  'CONSENTIMIENTO INFORMADO: EXODONCIA DE CORDALES',
  '',
  'El/la paciente D./Dña. ____________, con DNI 12345678Z,',
  'ha sido informado/a de los riesgos de la extracción quirúrgica',
  'de las muelas del juicio: infección, lesión nerviosa, sangrado.',
  'Firma del paciente: ____________',
].join('\n');

// ---------------------------------------------------------------------------
// Detección de identidad de la clínica de origen
// ---------------------------------------------------------------------------

describe('detectarIdentidad', () => {
  it('detecta CIF, teléfono, dirección, email y razón social del documento', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    const campos = propuestas.map((p) => p.campo);

    expect(propuestas.some((p) => p.campo === 'cif' && p.original === 'B-87654321')).toBe(true);
    expect(propuestas.some((p) => p.campo === 'telefono' && p.original === '915 555 666')).toBe(true);
    expect(
      propuestas.some((p) => p.campo === 'direccion' && p.original === 'Calle del Sol 45, 28001 Madrid')
    ).toBe(true);
    expect(propuestas.some((p) => p.campo === 'email' && p.original === 'info@clinicasonrisa.es')).toBe(true);
    expect(propuestas.some((p) => p.campo === 'razonSocial')).toBe(true);
    expect(propuestas.some((p) => p.campo === 'web')).toBe(true);
    expect(campos).toContain('cif');
  });

  it('propone el dato de la empresa como reemplazo', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    const cif = propuestas.find((p) => p.campo === 'cif');
    const telefono = propuestas.find((p) => p.campo === 'telefono');
    const email = propuestas.find((p) => p.campo === 'email');

    expect(cif?.reemplazo).toBe(EMPRESA.cif);
    expect(cif?.activa).toBe(true);
    expect(telefono?.reemplazo).toBe(EMPRESA.telefono);
    expect(email?.reemplazo).toBe(EMPRESA.email);
  });

  it('NO propone el DNI del paciente como CIF (los NIF de persona se excluyen)', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    expect(propuestas.some((p) => p.original === '12345678Z')).toBe(false);
  });

  it('cuenta las ocurrencias de cada ristra', () => {
    const texto = 'Llame al 915 555 666 o al 915 555 666 para pedir cita.\nCIF B-87654321';
    const { propuestas } = detectarIdentidad(texto, EMPRESA);
    const telefono = propuestas.find((p) => p.campo === 'telefono');
    expect(telefono?.ocurrencias).toBe(2);
  });

  it('avisa cuando faltan datos de identidad de la empresa', () => {
    const sinDatos: IdentidadEmpresa = {
      ...EMPRESA,
      razonSocial: '',
      cif: '',
      email: '',
    };
    const { propuestas, avisos } = detectarIdentidad(TEXTO_ORIGEN, sinDatos);
    const cif = propuestas.find((p) => p.campo === 'cif');
    expect(cif?.activa).toBe(false); // sin CIF de empresa: propuesta desactivada
    expect(avisos.some((a) => a.includes('CIF'))).toBe(true);
    expect(avisos.some((a) => a.includes('razón social'))).toBe(true);
  });

  it('las propuestas de web quedan preparadas pero sin activar (no hay web de empresa)', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    const web = propuestas.find((p) => p.campo === 'web');
    expect(web).toBeDefined();
    expect(web?.activa).toBe(false);
    expect(web?.reemplazo).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Aplicación de reemplazos: SOLO identidad, el texto clínico intacto
// ---------------------------------------------------------------------------

describe('aplicarReemplazos', () => {
  it('sustituye solo las ristras marcadas y deja el resto idéntico', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    const { texto, cambios } = aplicarReemplazos(TEXTO_ORIGEN, propuestas);

    expect(texto).toContain(EMPRESA.cif);
    expect(texto).toContain(EMPRESA.telefono);
    expect(texto).toContain(EMPRESA.email);
    expect(texto).toContain('Murillo Dental Zaragoza S.L.P.');
    // El contenido clínico NO se reescribe: sigue palabra por palabra.
    expect(texto).toContain('CONSENTIMIENTO INFORMADO: EXODONCIA DE CORDALES');
    expect(texto).toContain('ha sido informado/a de los riesgos de la extracción quirúrgica');
    expect(texto).toContain('DNI 12345678Z');
    expect(texto).not.toContain('B-87654321');
    expect(texto).not.toContain('915 555 666');
    expect(cambios.length).toBeGreaterThan(0);
    expect(cambios.every((c) => c.ocurrencias >= 1)).toBe(true);
  });

  it('respeta las propuestas desmarcadas', () => {
    const { propuestas } = detectarIdentidad(TEXTO_ORIGEN, EMPRESA);
    const soloCif = propuestas.filter((p) => p.campo === 'cif');
    const { texto } = aplicarReemplazos(TEXTO_ORIGEN, [
      ...soloCif,
      { campo: 'telefono', original: '915 555 666', reemplazo: 'NO', ocurrencias: 2, activa: false },
    ]);
    expect(texto).toContain(EMPRESA.cif); // el CIF sí se reemplaza
    expect(texto).toContain('915 555 666'); // desmarcada: no se toca
  });

  it('ordena los reemplazos de la ristra más larga a la más corta', () => {
    const texto = 'Clínica Dental Sonrisa y Clínica Dental';
    const propuestas: PropuestaReemplazo[] = [
      { campo: 'nombre', original: 'Clínica Dental', reemplazo: 'A', ocurrencias: 2, activa: true },
      {
        campo: 'nombre',
        original: 'Clínica Dental Sonrisa',
        reemplazo: 'B',
        ocurrencias: 1,
        activa: true,
      },
    ];
    const { texto: salida, cambios } = aplicarReemplazos(texto, propuestas);
    // La ristra larga gana: «Clínica Dental Sonrisa» → B y no se rompe por dentro.
    expect(salida).toBe('B y A');
    expect(cambios).toHaveLength(2);
  });

  it('no registra cambios cuando la propuesta repite el mismo valor', () => {
    const { cambios } = aplicarReemplazos('abc', [
      { campo: 'personalizado', original: 'abc', reemplazo: 'abc', ocurrencias: 1, activa: true },
    ]);
    expect(cambios).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Diff y resaltado
// ---------------------------------------------------------------------------

describe('calcularDiff', () => {
  it('marca la línea cambiada (eliminada + nueva) y conserva las iguales', () => {
    const original = 'CIF: B-87654321\nRiesgos: infección.\nFirma: ______';
    const adaptado = 'CIF: B-99123456\nRiesgos: infección.\nFirma: ______';
    const diff = calcularDiff(original, adaptado);

    expect(diff).toHaveLength(4);
    expect(diff[0].tipo).toBe('eliminada');
    expect(diff[0].original).toBe('CIF: B-87654321');
    expect(diff[1].tipo).toBe('nueva');
    expect(diff[1].adaptada).toBe('CIF: B-99123456');
    expect(diff.filter((l) => l.tipo === 'igual')).toHaveLength(2);
  });

  it('detecta líneas nuevas', () => {
    const diff = calcularDiff('una línea', 'una línea\notra línea');
    expect(diff.some((l) => l.tipo === 'nueva' && l.adaptada === 'otra línea')).toBe(true);
  });

  it('devuelve todo igual con textos idénticos', () => {
    const diff = calcularDiff('a\nb', 'a\nb');
    expect(diff.every((l) => l.tipo === 'igual')).toBe(true);
  });
});

describe('resaltarCambio', () => {
  it('acota el tramo central que cambia', () => {
    const r = resaltarCambio('CIF: B-87654321', 'CIF: B-99123456');
    expect(r.prefijo).toBe('CIF: B-');
    expect(r.sufijo).toBe('');
    expect(r.cambioOriginal).toBe('87654321');
    expect(r.cambioAdaptado).toBe('99123456');
  });
});

// ---------------------------------------------------------------------------
// Estados y validaciones
// ---------------------------------------------------------------------------

describe('estados del consentimiento', () => {
  it('solo permite las transiciones del ciclo de vida', () => {
    expect(transicionEstadoValida('BORRADOR', 'VIGENTE')).toBe(true);
    expect(transicionEstadoValida('BORRADOR', 'ARCHIVADO')).toBe(true);
    expect(transicionEstadoValida('VIGENTE', 'ARCHIVADO')).toBe(true);
    expect(transicionEstadoValida('VIGENTE', 'BORRADOR')).toBe(true);
    expect(transicionEstadoValida('ARCHIVADO', 'BORRADOR')).toBe(true);
    expect(transicionEstadoValida('ARCHIVADO', 'VIGENTE')).toBe(false);
    expect(transicionEstadoValida('BORRADOR', 'BORRADOR')).toBe(false);
  });

  it('valida el texto del estado', () => {
    expect(esEstadoConsentimiento('VIGENTE')).toBe(true);
    expect(esEstadoConsentimiento('otra cosa')).toBe(false);
  });
});

describe('validarConsentimiento', () => {
  it('exige nombre y texto adaptado', () => {
    expect(validarConsentimiento({ nombre: '', textoAdaptado: 'x' }).ok).toBe(false);
    expect(validarConsentimiento({ nombre: 'X', textoAdaptado: '   ' }).ok).toBe(false);
    const ok = validarConsentimiento({
      nombre: '  Cordales  ',
      descripcion: ' prueba ',
      textoOriginal: 'a',
      textoAdaptado: 'b',
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.nombre).toBe('Cordales');
      expect(ok.descripcion).toBe('prueba');
    }
  });
});

// ---------------------------------------------------------------------------
// Tratamientos enlazados
// ---------------------------------------------------------------------------

describe('normalizarTratamientos', () => {
  const catalogo = [
    { id: 't1', codigo: 'CAT-0021', nombre: 'Extracción cordal incluido (quirúrgica)' },
    { id: 't2', codigo: 'CAT-0022', nombre: 'Extracción cordal simple (erupcionado)' },
  ];

  it('convierte ids en snapshot contra el catálogo y deduplica', () => {
    const r = normalizarTratamientos(['t2', 't1', 't2'], catalogo);
    expect(r.ok).toBe(true);
    expect(r.tratamientos).toHaveLength(2);
    // conserva el orden de marcado del usuario (t2 primero)
    expect(r.tratamientos[0].codigo).toBe('CAT-0022');
    expect(r.tratamientos[1].codigo).toBe('CAT-0021');
  });

  it('rechaza ids que ya no existen', () => {
    const r = normalizarTratamientos(['t1', 'x'], catalogo);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/catálogo/);
  });

  it('acepta lista vacía y JSON en texto', () => {
    expect(normalizarTratamientos([], catalogo).ok).toBe(true);
    expect(normalizarTratamientos('["t1"]', catalogo).tratamientos).toHaveLength(1);
    expect(normalizarTratamientos('no json', catalogo).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TICKS por clínica (en qué clínicas de la empresa sirve el consentimiento)
// ---------------------------------------------------------------------------

describe('normalizarClinicas', () => {
  const clinicas = [
    { id: 'clinica-zaragoza-madrid', codigo: 'ZGM', nombre: 'Clínica Zaragoza - Madrid' },
    { id: 'clinica-cortes-navarra', codigo: 'CRT', nombre: 'Clínica Cortés - Navarra' },
    { id: 'clinica-zaragoza-cadena', codigo: 'ZGC', nombre: 'Clínica Zaragoza - Cadena' },
  ];

  it('convierte los tics en snapshot contra las clínicas existentes y deduplica', () => {
    const r = normalizarClinicas(
      ['clinica-cortes-navarra', 'clinica-zaragoza-madrid', 'clinica-cortes-navarra'],
      clinicas
    );
    expect(r.ok).toBe(true);
    expect(r.clinicas).toHaveLength(2);
    expect(r.clinicas[0]).toEqual({
      id: 'clinica-cortes-navarra',
      codigo: 'CRT',
      nombre: 'Clínica Cortés - Navarra',
    });
  });

  it('rechaza clínicas que ya no existen', () => {
    const r = normalizarClinicas(['clinica-zaragoza-madrid', 'clinica-borrada'], clinicas);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/cl[ií]nica/);
  });

  it('acepta lista vacía (versión sin clínicas: solo la ve el gestor)', () => {
    const r = normalizarClinicas([], clinicas);
    expect(r.ok).toBe(true);
    expect(r.clinicas).toHaveLength(0);
  });

  it('acepta JSON en texto y rechaza texto no válido', () => {
    expect(normalizarClinicas('["clinica-zaragoza-cadena"]', clinicas).clinicas).toHaveLength(1);
    expect(normalizarClinicas('no json', clinicas).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Archivos: detección por magic bytes y extracción DOCX
// ---------------------------------------------------------------------------

describe('detectarTipoArchivo', () => {
  it('reconoce PDF, PNG, JPG, WebP y DOCX por su firma', () => {
    expect(detectarTipoArchivo(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), 'a.pdf').ok).toBe(true);
    expect(detectarTipoArchivo(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'a.png').ok).toBe(true);
    expect(detectarTipoArchivo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'a.jpg').ok).toBe(true);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectarTipoArchivo(webp, 'a.webp').ok).toBe(true);
    expect(detectarTipoArchivo(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'a.docx').ok).toBe(true);
  });

  it('rechaza formatos desconocidos', () => {
    const r = detectarTipoArchivo(new Uint8Array([0x00, 0x01, 0x02]), 'cosa.bin');
    expect(r.ok).toBe(false);
  });
});

describe('xmlWordATexto', () => {
  it('convierte párrafos, tabuladores y entidades', () => {
    const xml =
      '<w:document><w:body><w:p><w:r><w:t>Clínica</w:t></w:r><w:r><w:tab/><w:t>Dental</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>Riesgos &amp; beneficios</w:t></w:r></w:p></w:body></w:document>';
    expect(xmlWordATexto(xml)).toBe('Clínica\tDental\nRiesgos & beneficios');
  });
});

/** Construye un ZIP mínimo (una entrada, deflate) como el de un .docx real. */
function construirDocx(xml: string): Uint8Array {
  const contenido = Buffer.from(xml, 'utf8');
  const comprimido = zlib.deflateRawSync(contenido);
  const nombre = Buffer.from('word/document.xml', 'latin1');

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // versión
  local.writeUInt16LE(0, 6); // flags
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(0, 10); // hora
  local.writeUInt16LE(0x21, 12); // fecha
  local.writeUInt32LE(0, 14); // crc (no se comprueba)
  local.writeUInt32LE(comprimido.length, 18);
  local.writeUInt32LE(contenido.length, 22);
  local.writeUInt16LE(nombre.length, 26);
  local.writeUInt16LE(0, 28);

  const offsetDatos = local.length + nombre.length;
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10); // método
  central.writeUInt32LE(comprimido.length, 20);
  central.writeUInt32LE(contenido.length, 24);
  central.writeUInt16LE(nombre.length, 28);
  central.writeUInt32LE(0, 42); // offset local
  const offsetCentral = offsetDatos + comprimido.length;

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8); // nº entradas
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(offsetCentral, 16);

  return new Uint8Array(
    Buffer.concat([local, nombre, comprimido, central, nombre, eocd])
  );
}

describe('extraerTextoDocx', () => {
  it('lee word/document.xml de un ZIP real y devuelve el texto', () => {
    const xml =
      '<w:document xmlns:w="x"><w:body>' +
      '<w:p><w:r><w:t>Clínica Dental Ejemplo S.L.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>CIF: B-12345678</w:t></w:r></w:p>' +
      '</w:body></w:document>';
    const bytes = construirDocx(xml);
    const { texto } = extraerTextoDocx(bytes);
    expect(texto).toContain('Clínica Dental Ejemplo S.L.');
    expect(texto).toContain('CIF: B-12345678');
    expect(texto.split('\n')).toHaveLength(2);
  });

  it('falla con mensaje claro si no es un .docx válido', () => {
    expect(() => extraerTextoDocx(new Uint8Array([1, 2, 3]))).toThrow(/ZIP/);
  });
});
