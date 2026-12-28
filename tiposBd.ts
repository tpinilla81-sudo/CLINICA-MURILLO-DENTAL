'use client';

/**
 * Tipos compartidos por la UI de la sección «Consentimientos»: el panel
 * principal (SeccionConsentimientos) y su ventana de edición
 * (ModalEditarConsentimiento). Reflejan lo que devuelven las rutas
 * /api/consentimientos/bd — sin los bytes del archivo original.
 */

import type {
  CambioIdentidad,
  ClinicaHabilitada,
  EstadoConsentimientoBd,
  IdentidadEmpresa,
  PropuestaReemplazo,
  TratamientoEnlazado,
  VinculoPreparado,
} from '@/lib/consentimientosBd';

export type {
  CambioIdentidad,
  ClinicaHabilitada,
  EstadoConsentimientoBd,
  IdentidadEmpresa,
  PropuestaReemplazo,
  TratamientoEnlazado,
  VinculoPreparado,
};

export interface DocumentoUI {
  id: string;
  nombre: string;
  descripcion?: string | null;
  version: number;
  estado: EstadoConsentimientoBd;
  archivoNombre: string;
  archivoTipo: string;
  textoOriginal?: string | null;
  textoAdaptado?: string | null;
  cambiosIdentidad?: CambioIdentidad[] | null;
  tratamientos?: TratamientoEnlazado[] | null;
  /** TICKS por clínica: en qué clínicas de la empresa sirve esta versión. */
  clinicas?: ClinicaHabilitada[] | null;
  adaptadoPorId?: string | null;
  adaptadoAt?: string | null;
  vinculoPreparado?: VinculoPreparado | null;
  createdAt: string;
  updatedAt: string;
  adaptadoPor?: { id: string; nombre: string; apellidos: string } | null;
}

export interface TratamientoUI {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
}

/** Clínica de la empresa (para los tics de «dónde sirve»). */
export interface ClinicaUI {
  id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
}

export interface AnalisisUI {
  archivo: {
    nombre: string;
    tipo: string;
    mime: string;
    etiqueta: string;
    bytes: number;
    paginas: number | null;
  };
  textoOriginal: string;
  propuestas: PropuestaReemplazo[];
  avisos: string[];
  identidad: IdentidadEmpresa;
}

export interface CitaVinculoUI {
  id: string;
  fecha: string;
  motivo: string;
  estado: string;
  clinica: string;
}

export interface PacienteBusquedaUI {
  id: string;
  nombre: string;
  apellidos: string;
  numHistoria?: string;
  telefono: string;
}
