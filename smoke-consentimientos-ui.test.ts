/**
 * SMOKE TEST (SSR) — verifica que la versión esencial de la sección
 * Consentimientos renderiza con datos de ejemplo:
 *   · ModalEditarConsentimiento: nombre + TEXTO del consentimiento
 *     (editable en la ventana emergente) y la DESCARGA del original.
 *   · ModalConfirmarBorrado: pregunta de seguridad antes de borrar.
 *   · SeccionConsentimientos: carga del original + botón Convertir +
 *     listado de consentimientos subidos.
 */
import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  ModalConfirmarBorrado,
  ModalEditarConsentimiento,
} from '@/components/consentimientos/ModalEditarConsentimiento';
import { SeccionConsentimientos } from '@/components/SeccionConsentimientos';

const doc = {
  id: 'doc1',
  nombre: 'Consentimiento Endodoncia',
  descripcion: 'Tratamiento de conductos',
  version: 2,
  estado: 'VIGENTE' as const,
  archivoNombre: 'endo.pdf',
  archivoTipo: 'application/pdf',
  textoOriginal: 'Dr. Pérez de Zaragoza',
  textoAdaptado: 'Dr. Murillo de Madrid',
  cambiosIdentidad: [],
  tratamientos: [{ id: 't1', codigo: 'END1', nombre: 'Endodoncia' }],
  clinicas: [{ id: 'c1', codigo: 'MAD', nombre: 'Clínica Madrid' }],
  adaptadoAt: '2026-12-01T10:00:00.000Z',
  vinculoPreparado: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  adaptadoPor: { id: 'u1', nombre: 'Ana', apellidos: 'Gestora' },
};

const cadena = {
  nombre: 'Consentimiento Endodoncia',
  versiones: [doc],
};

describe('SMOKE · Consentimientos UI (SSR)', () => {
  it('ModalEditarConsentimiento muestra nombre, texto editable y descarga', () => {
    const html = renderToString(
      React.createElement(ModalEditarConsentimiento, {
        cadena,
        cerrar: () => {},
        guardado: () => {},
      })
    );
    expect(html).toContain('EDITAR CONSENTIMIENTO');
    expect(html).toContain('Nombre');
    expect(html).toContain('Texto del consentimiento');
    // El textarea llega con el texto adaptado ya cargado.
    expect(html).toContain('Dr. Murillo de Madrid');
    expect(html).toContain('Descargar original');
    expect(html).toContain('Guardar cambios');
    expect(html).toContain('endo.pdf');
  });

  it('ModalConfirmarBorrado pide confirmación antes de borrar', () => {
    const html = renderToString(
      React.createElement(ModalConfirmarBorrado, {
        cadena,
        cerrar: () => {},
        borrado: () => {},
      })
    );
    expect(html).toContain('BORRAR CONSENTIMIENTO');
    expect(html).toContain('¿Seguro que quieres borrar');
    expect(html).toContain('Sí, borrar');
    expect(html).toContain('Cancelar');
  });

  it('SeccionConsentimientos pinta carga del original, Convertir y listado', () => {
    const html = renderToString(React.createElement(SeccionConsentimientos));
    expect(html).toContain('Consentimientos');
    expect(html).toContain('CARGA DEL ORIGINAL');
    expect(html).toContain('Convertir');
    expect(html).toContain('CONSENTIMIENTOS SUBIDOS');
  });
});
