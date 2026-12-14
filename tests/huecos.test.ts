import { describe, expect, it } from 'vitest';
import {
  EJEMPLO_HUECOS,
  HUECOS_DATOS,
  fechaEsDeISO,
  normalizarMapeoHuecos,
  resolverValorHueco,
} from '../src/lib/huecos';

const PACIENTE = {
  nombre: 'Antonia',
  apellidos: 'García Ruiz',
  dniNie: '48129765X',
  fechaNacimiento: '1985-03-14',
  edad: 41,
  direccion: 'C/ Mayor 12',
  poblacion: 'Zaragoza',
  telefono: '612345678',
  email: 'antonia@ejemplo.es',
  numHistoria: 'H-0001',
  tutorNombre: 'Carlos García',
  tutorDni: '48129760Y',
  doctorNombre: 'Dr. Javier Murillo',
  fechaVisita: '14/12/2026',
};

describe('huecos del PDF · fechaEsDeISO', () => {
  it('convierte ISO a dd/mm/yyyy', () => {
    expect(fechaEsDeISO('1985-03-14')).toBe('14/03/1985');
  });
  it('cadenas vacías o basura → cadena vacía', () => {
    expect(fechaEsDeISO('')).toBe('');
    expect(fechaEsDeISO(null)).toBe('');
    expect(fechaEsDeISO('no-fecha')).toBe('');
  });
});

describe('huecos del PDF · normalizarMapeoHuecos', () => {
  const clavesClinicas = ['piezas', 'motivo'];

  it('acepta huecos válidos de datos y de campos clínicos', () => {
    const r = normalizarMapeoHuecos(
      [
        { clave: 'nombreCompleto', pagina: 1, x: 120, y: 700 },
        { clave: 'piezas', pagina: 1, x: 320, y: 640, tamano: 9 },
      ],
      { pdfPaginas: 2, clavesClinicas }
    );
    expect(r.ok).toBe(true);
    expect(r.huecos).toHaveLength(2);
    expect(r.huecos[0]).toEqual({ clave: 'nombreCompleto', pagina: 1, x: 120, y: 700 });
    expect(r.huecos[1].tamano).toBe(9);
  });

  it('null / vacío / [] → lista vacía (sin huecos)', () => {
    for (const vacio of [null, undefined, '', []]) {
      const r = normalizarMapeoHuecos(vacio, { pdfPaginas: 1 });
      expect(r.ok).toBe(true);
      expect(r.huecos).toEqual([]);
    }
  });

  it('acepta un JSON en texto', () => {
    const r = normalizarMapeoHuecos('[{"clave":"dniNie","pagina":1,"x":10,"y":20}]', {
      pdfPaginas: 1,
    });
    expect(r.ok).toBe(true);
    expect(r.huecos[0].clave).toBe('dniNie');
  });

  it('rechaza claves desconocidas', () => {
    const r = normalizarMapeoHuecos([{ clave: 'noExiste', pagina: 1, x: 1, y: 1 }], {
      pdfPaginas: 1,
      clavesClinicas,
    });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('noExiste');
  });

  it('rechaza páginas fuera de rango y coordenadas/tamaños imposibles', () => {
    expect(
      normalizarMapeoHuecos([{ clave: 'dniNie', pagina: 3, x: 1, y: 1 }], { pdfPaginas: 2 }).ok
    ).toBe(false);
    expect(
      normalizarMapeoHuecos([{ clave: 'dniNie', pagina: 1, x: -5, y: 1 }], { pdfPaginas: 2 }).ok
    ).toBe(false);
    expect(
      normalizarMapeoHuecos([{ clave: 'dniNie', pagina: 1, x: 1, y: 1, tamano: 40 }], {
        pdfPaginas: 1,
      }).ok
    ).toBe(false);
  });

  it('limita el número de huecos', () => {
    const muchos = Array.from({ length: 41 }, () => ({ clave: 'dniNie', pagina: 1, x: 1, y: 1 }));
    expect(normalizarMapeoHuecos(muchos, { pdfPaginas: 1 }).ok).toBe(false);
  });

  it('todos los datos del catálogo son claves válidas', () => {
    for (const h of HUECOS_DATOS) {
      const r = normalizarMapeoHuecos([{ clave: h.clave, pagina: 1, x: 10, y: 10 }], {
        pdfPaginas: 1,
      });
      expect(r.ok, h.clave).toBe(true);
    }
  });
});

describe('huecos del PDF · resolverValorHueco', () => {
  const campos = { piezas: '36 y 46', motivo: '  Extracción cordales  ' };

  it('resuelve cada dato del snapshot del paciente', () => {
    expect(resolverValorHueco('nombreCompleto', PACIENTE, campos)).toBe('Antonia García Ruiz');
    expect(resolverValorHueco('dniNie', PACIENTE, campos)).toBe('48129765X');
    expect(resolverValorHueco('fechaNacimiento', PACIENTE, campos)).toBe('14/03/1985');
    expect(resolverValorHueco('edad', PACIENTE, campos)).toBe('41');
    expect(resolverValorHueco('numHistoria', PACIENTE, campos)).toBe('H-0001');
    expect(resolverValorHueco('tutorNombre', PACIENTE, campos)).toBe('Carlos García');
    // contexto de la visita (tandas nacidas de la agenda)
    expect(resolverValorHueco('doctorNombre', PACIENTE, campos)).toBe('Dr. Javier Murillo');
    expect(resolverValorHueco('fechaVisita', PACIENTE, campos)).toBe('14/12/2026');
  });

  it('resuelve campos clínicos de recepción (recortados)', () => {
    expect(resolverValorHueco('piezas', PACIENTE, campos)).toBe('36 y 46');
    expect(resolverValorHueco('motivo', PACIENTE, campos)).toBe('Extracción cordales');
  });

  it('huecos vacíos devuelven cadena vacía (no se estampa nada)', () => {
    expect(resolverValorHueco('direccion', { ...PACIENTE, direccion: '' }, campos)).toBe('');
    expect(resolverValorHueco('edad', { ...PACIENTE, edad: null }, campos)).toBe('');
    // tanda sin agenda (o cita sin doctor): no hay nada que estampar
    expect(resolverValorHueco('doctorNombre', { ...PACIENTE, doctorNombre: undefined }, campos)).toBe('');
    expect(resolverValorHueco('fechaVisita', { ...PACIENTE, fechaVisita: undefined }, campos)).toBe('');
  });

  it('fechaFirma y firma se calculan aparte (aquí van vacíos)', () => {
    expect(resolverValorHueco('fechaFirma', PACIENTE, campos)).toBe('');
    expect(resolverValorHueco('firma', PACIENTE, campos)).toBe('');
  });

  it('los ejemplos del editor existen para todos los datos del catálogo', () => {
    for (const h of HUECOS_DATOS) {
      expect(EJEMPLO_HUECOS[h.clave], h.clave).toBeTruthy();
    }
  });
});
