import { describe, expect, it } from 'vitest';
import type { HuecoMapeo } from '../src/lib/huecos';
import type { ItemTextoPdf, PaginaTexto } from '../src/lib/deteccionHuecos';
import {
  atribuirOrigenes,
  construirRistra,
  deduplicarFirmas,
  esRistraPuntos,
  filtrarBlancosSobreImpreso,
  firmasSobreLineas,
  itemsVirtualesDeBlancos,
  planEstampado,
  ristrasNormalizables,
  tieneEtiquetaAlLado,
  type BlancoDocumento,
  type LineaVectorial,
} from '../src/lib/blancosPdf';

/**
 * BLANCOS DEL DOCUMENTO (módulo puro del tratamiento de plantillas):
 * ristras de puntos, filtrado contra texto impreso, inyección virtual,
 * línea de firma clásica, plan de estampado y atribución de orígenes.
 */

function item(str: string, x: number, y: number, tam = 11, ancho?: number): ItemTextoPdf {
  return {
    str,
    transform: [tam, 0, 0, tam, x, y],
    width: ancho ?? str.length * tam * 0.5,
    height: tam,
  };
}

function pagina(items: ItemTextoPdf[]): PaginaTexto[] {
  return [{ pagina: 1, ancho: 595.28, alto: 841.89, items }];
}

function blanco(over: Partial<BlancoDocumento>): BlancoDocumento {
  return {
    pagina: 1,
    x: 150,
    y: 700,
    ancho: 200,
    tamano: 10,
    origen: 'formulario',
    ...over,
  };
}

describe('ristras', () => {
  it('detecta ristras de puntos/rayas (nunca subrayados ni textos cortos)', () => {
    expect(esRistraPuntos('...........')).toBe(true);
    expect(esRistraPuntos('———————————')).toBe(true);
    expect(esRistraPuntos('----------')).toBe(true);
    expect(esRistraPuntos('____________')).toBe(false); // ya es estándar
    expect(esRistraPuntos('...')).toBe(false); // demasiado corta
    expect(esRistraPuntos('Hola.......')).toBe(false); // texto con puntos
  });

  it('construye una ristra que quepa en el ancho', () => {
    const ristra = construirRistra(100, 10);
    expect(ristra.length).toBe(17); // 100 / (10 × 0.556)
    expect(ristra).toBe('_'.repeat(17));
    // mínima ristra razonable aunque el ancho sea ridículo
    expect(construirRistra(10, 10).length).toBeGreaterThanOrEqual(4);
  });

  it('ristrasNormalizables encuentra las de puntos con su geometría', () => {
    const pags = pagina([item('Nombre: ', 60, 700), item('............', 120, 700, 11, 66)]);
    const ristras = ristrasNormalizables(pags);
    expect(ristras).toHaveLength(1);
    expect(ristras[0]).toMatchObject({ pagina: 1, x: 120, y: 700, ancho: 66 });
  });
});

describe('filtrado contra texto impreso', () => {
  it('descarta el blanco que pisa una ristra impresa (campo redundante de Word)', () => {
    const pags = pagina([item('D./Dña.____________________', 31, 659, 10, 220)]);
    const campo = blanco({ x: 65, y: 645, ancho: 100 }); // debajo, desalineado ±14 pt
    expect(filtrarBlancosSobreImpreso([campo], pags)).toHaveLength(0);
  });

  it('descarta el blanco que pisa texto con letras', () => {
    const pags = pagina([item('El tratamiento requiere consentimiento expreso.', 60, 700, 11, 250)]);
    const campo = blanco({ x: 100, y: 700, ancho: 120 });
    expect(filtrarBlancosSobreImpreso([campo], pags)).toHaveLength(0);
  });

  it('conserva el blanco limpio y deduplica campo+línea solapados', () => {
    const pags = pagina([item('Nombre: ', 60, 700)]);
    const campo = blanco({ x: 120, y: 700, ancho: 200, origen: 'formulario' });
    const linea = blanco({ x: 121, y: 701, ancho: 198, origen: 'linea' });
    const salen = filtrarBlancosSobreImpreso([campo, linea], pags);
    expect(salen).toHaveLength(1);
    expect(salen[0].origen).toBe('formulario'); // gana el campo (rectángulo exacto)
  });
});

describe('etiqueta al lado (líneas de relleno)', () => {
  it('hay etiqueta a la izquierda en la misma fila', () => {
    const pags = pagina([item('Nombre y apellidos: ', 60, 700, 11, 105)]);
    expect(tieneEtiquetaAlLado({ pagina: 1, x: 190, y: 701 }, pags)).toBe(true);
    // en otra fila (±8 pt) o a cientos de puntos: no
    expect(tieneEtiquetaAlLado({ pagina: 1, x: 190, y: 730 }, pags)).toBe(false);
    expect(tieneEtiquetaAlLado({ pagina: 1, x: 520, y: 700 }, pags)).toBe(false);
  });
});

describe('inyección de ristras virtuales', () => {
  it('inyecta la ristra del blanco (y etiqueta virtual si el nombre insinúa el dato)', () => {
    const pags = pagina([item('NOMBRE DEL PACIENTE', 60, 500)]); // lejos del blanco
    const campo = blanco({
      x: 120,
      y: 700,
      ancho: 200,
      tamano: 10,
      nombreCampo: 'DDña',
    });
    const grupos = itemsVirtualesDeBlancos([campo], pags);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].pagina).toBe(1);
    // ristra + etiqueta virtual «Nombre y apellidos: » (el nombre «DDña» insinúa el dato)
    expect(grupos[0].items.length).toBe(2);
    expect(grupos[0].items[0].str).toMatch(/^_{4,}$/);
    expect(grupos[0].items[1].str).toContain('Nombre y apellidos');
    // sin nombre de campo no hay etiqueta virtual
    const sinNombre = itemsVirtualesDeBlancos([blanco({ x: 120, y: 700 })], pags);
    expect(sinNombre[0].items).toHaveLength(1);
  });
});

describe('línea de firma clásica', () => {
  const lineas: LineaVectorial[] = [
    { pagina: 1, x: 180, y: 140, ancho: 220, grueso: 0.8 }, // firma (etiqueta debajo)
    { pagina: 1, x: 60, y: 400, ancho: 340, grueso: 0.8 }, // separador sin etiqueta
  ];

  it('reconoce el trazo con «Firma del Paciente» debajo y conserva la línea', () => {
    const pags = pagina([item('Firma del Paciente', 200, 120, 11, 95)]);
    const firmas = firmasSobreLineas(lineas, pags);
    expect(firmas).toHaveLength(1);
    expect(firmas[0].propuesta.clave).toBe('firma');
    expect(firmas[0].propuesta.x).toBeCloseTo(182, 1);
    expect(firmas[0].propuesta.y).toBeCloseTo(142, 1);
    expect(firmas[0].linea.y).toBe(140); // la línea NO se convierte: se firma encima
  });

  it('ignora la línea con «Firma del dentista» (el profesional no firma en PDF)', () => {
    const pags = pagina([item('Firma del dentista', 200, 120, 11, 95)]);
    expect(firmasSobreLineas(lineas, pags)).toHaveLength(0);
  });

  it('deduplicarFirmas deja una por página', () => {
    const pags = pagina([item('Firma del Paciente', 200, 120, 11, 95)]);
    const doble = [...firmasSobreLineas(lineas, pags), ...firmasSobreLineas(lineas, pags)];
    expect(deduplicarFirmas(doble)).toHaveLength(1);
  });
});

describe('plan de estampado y orígenes', () => {
  it('el plan tapa la línea original y estampa la ristra en el blanco', () => {
    const blancoLinea = blanco({ origen: 'linea', x: 191, y: 701, ancho: 228, ocultar: { x: 190, y: 699.5, ancho: 230, alto: 3 } });
    const plan = planEstampado([blancoLinea], []);
    expect(plan).toHaveLength(1);
    expect(plan[0].texto).toMatch(/^_{4,}$/);
    expect(plan[0].ocultar).toBeDefined();
  });

  it('atribuye cada propuesta a su origen', () => {
    const blancos: BlancoDocumento[] = [
      blanco({ x: 120, y: 700, origen: 'formulario' }),
      blanco({ x: 120, y: 600, origen: 'linea' }),
    ];
    const propuestas: HuecoMapeo[] = [
      { clave: 'nombreCompleto', pagina: 1, x: 121, y: 700 },
      { clave: 'dniNie', pagina: 1, x: 121, y: 600 },
      { clave: 'edad', pagina: 1, x: 400, y: 500 }, // impresa, no convertida
    ];
    expect(atribuirOrigenes(propuestas, blancos)).toEqual({
      ristra: 1,
      formulario: 1,
      linea: 1,
    });
  });
});
