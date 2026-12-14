import { describe, expect, it } from 'vitest';
import {
  CATALOGO_ACCIONES,
  CATEGORIAS_AUDITABLES,
  accionesDeCategoria,
  categoriaAuditable,
  catalogoOrdenado,
  claveDia,
  construirCsvAuditoria,
  definirAccion,
  esCategoriaAuditable,
  formatearFecha,
  formatearFechaHora,
} from '../src/lib/auditoriaVista';
import { esAccionAuditable } from '../src/lib/auditoria';

describe('catálogo de acciones de auditoría', () => {
  it('traduce acciones conocidas a etiqueta y categoría', () => {
    expect(definirAccion('FICHA_CONSULTADA')).toEqual({
      etiqueta: 'Ficha del paciente consultada',
      categoria: 'pacientes',
    });
    expect(definirAccion('LOGIN_ERROR').categoria).toBe('seguridad');
    expect(definirAccion('ACCESO_DENEGADO').categoria).toBe('seguridad');
    expect(definirAccion('AUDITORIA_EXPORTADA').categoria).toBe('auditoria');
  });

  it('las acciones desconocidas caen en «sistema» sin romper nada', () => {
    expect(definirAccion('ACCION_FUTURA')).toEqual({
      etiqueta: 'ACCION_FUTURA',
      categoria: 'sistema',
    });
  });

  it('todo el catálogo está declarado como acción auditable (consistencia con auditoria.ts)', () => {
    for (const codigo of Object.keys(CATALOGO_ACCIONES)) {
      expect(esAccionAuditable(codigo), `la acción ${codigo} falta en ACCIONES_AUDITABLES`).toBe(true);
    }
  });

  it('las acciones que las rutas ya registraban hoy tienen etiqueta y categoría', () => {
    // Acciones usadas por la API que antes faltaban en la lista oficial.
    for (const codigo of [
      'PACIENTE_EDITADO',
      'PACIENTE_ELIMINADO',
      'PACIENTE_CLINICA_PRINCIPAL',
      'FESTIVO_CREADO',
      'FESTIVO_ELIMINADO',
      'PRESUPUESTO_TRASPASADO',
      'AUSENCIA_ELIMINADA',
      'MIGRACION_APLICADA',
      'RECORDATORIO_CRON',
      'ACCESO_DENEGADO',
      'AUDITORIA_CONSULTADA',
      'AUDITORIA_EXPORTADA',
    ]) {
      expect(esAccionAuditable(codigo), `${codigo} debe ser auditable`).toBe(true);
      expect(CATALOGO_ACCIONES[codigo], `${codigo} debe tener etiqueta`).toBeTruthy();
    }
  });

  it('cada categoría declara sus tres colores y su etiqueta', () => {
    expect(CATEGORIAS_AUDITABLES.length).toBeGreaterThanOrEqual(9);
    for (const cat of CATEGORIAS_AUDITABLES) {
      expect(cat.etiqueta.length).toBeGreaterThan(2);
      expect(cat.fondo).toMatch(/^#[0-9a-f]{6}$/i);
      expect(cat.texto).toMatch(/^#[0-9a-f]{6}$/i);
      expect(cat.borde).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('accionesDeCategoria agrupa correctamente', () => {
    const seguridad = accionesDeCategoria('seguridad');
    expect(seguridad).toContain('LOGIN_ERROR');
    expect(seguridad).toContain('ACCESO_DENEGADO');
    expect(seguridad).toContain('BLOQUEO_INACTIVIDAD');
    expect(accionesDeCategoria('pacientes')).toContain('FICHA_CONSULTADA');
    expect(accionesDeCategoria('inexistente')).toEqual([]);
  });

  it('categoriaAuditable y esCategoriaAuditable degradan con elegancia', () => {
    expect(esCategoriaAuditable('seguridad')).toBe(true);
    expect(esCategoriaAuditable('no-existe')).toBe(false);
    expect(categoriaAuditable('no-existe').clave).toBe('sistema');
  });

  it('el catálogo ordenado incluye las acciones de meta-auditoría', () => {
    const codigos = catalogoOrdenado().map((a) => a.codigo);
    expect(codigos).toContain('AUDITORIA_CONSULTADA');
    expect(codigos).toContain('AUDITORIA_EXPORTADA');
  });
});

describe('fechas del registro de auditoría', () => {
  it('formatea fecha y hora en formato español', () => {
    expect(formatearFechaHora('2026-12-13T09:05:00.000Z')).toBe('13/12/2026 09:05');
    expect(formatearFechaHora('2026-01-02T23:59:00.000Z')).toBe('02/01/2026 23:59');
  });

  it('formatea solo la fecha', () => {
    expect(formatearFecha('2026-12-13T09:05:00.000Z')).toBe('13/12/2026');
  });

  it('deja pasar valores no válidos sin lanzar error', () => {
    expect(formatearFechaHora('no-fecha')).toBe('no-fecha');
  });

  it('extrae la clave de día (agrupación porDia)', () => {
    expect(claveDia('2026-12-13T09:05:00.000Z')).toBe('2026-12-13');
  });
});

describe('exportación CSV del registro', () => {
  it('genera la cabecera y las filas con separador «;»', () => {
    const csv = construirCsvAuditoria([
      {
        fecha: '13/12/2026 09:05',
        usuario: 'Gestor General',
        accion: 'Ficha del paciente consultada',
        entidad: 'Paciente',
        sujeto: 'Toño Cliente',
        detalle: 'Ficha de Toño Cliente consultada.',
      },
    ]);
    const lineas = csv.split('\r\n');
    expect(lineas[0]).toBe('Fecha;Usuario;Acción;Entidad;Sujeto;Detalle');
    expect(lineas[1]).toBe(
      '13/12/2026 09:05;Gestor General;Ficha del paciente consultada;Paciente;Toño Cliente;Ficha de Toño Cliente consultada.'
    );
    expect(csv.startsWith('Fecha;')).toBe(true);
  });

  it('escapa punto y coma, comillas y saltos de línea', () => {
    const csv = construirCsvAuditoria([
      {
        fecha: '13/12/2026 09:05',
        usuario: 'Dra. "Patricia"',
        accion: 'Nota clínica registrada',
        entidad: 'Paciente',
        sujeto: 'Ana; prueba',
        detalle: 'línea1\nlínea2',
      },
    ]);
    const fila = csv.split('\r\n')[1];
    expect(fila).toBe(
      '13/12/2026 09:05;"Dra. ""Patricia""";Nota clínica registrada;Paciente;"Ana; prueba";línea1 línea2'
    );
  });

  it('sin filas devuelve solo la cabecera', () => {
    expect(construirCsvAuditoria([])).toBe('Fecha;Usuario;Acción;Entidad;Sujeto;Detalle');
  });

  it('trata los valores vacíos sin undefined/null', () => {
    const csv = construirCsvAuditoria([
      { fecha: '13/12/2026 09:05', usuario: '', accion: 'A', entidad: '', sujeto: '', detalle: '' },
    ]);
    expect(csv.split('\r\n')[1]).toBe('13/12/2026 09:05;;A;;;');
  });
});
