'use client';

import { STORAGE_CLINICA_ACTIVA_KEY } from '@/components/ClinicasManager';
import { STORAGE_SESION_ACTIVA_KEY } from '@/components/LoginPortal';

export const STORAGE_AUDITORIA_KEY = 'murillo_auditoria_seguridad_v1';
const MAX_EVENTOS_AUDITORIA = 500;

export type TipoEventoAuditoria =
  | 'LOGIN_EXITOSO'
  | 'LOGIN_FALLIDO'
  | 'LOGOUT_MANUAL'
  | 'BLOQUEO_INACTIVIDAD'
  | 'ACCESO_DENEGADO'
  | 'CAMBIO_CLINICA'
  | 'ACTUALIZACION_CUENTA_PASSWORD'
  | 'CONSULTA_HISTORIA_CLINICA'
  | 'EDICION_DATOS_CLINICOS'
  | 'ACCION_SISTEMA';

export interface EventoAuditoria {
  id: string;
  fechaHoraIso: string;
  tipo: TipoEventoAuditoria;
  cuentaId: string;
  usuarioNombre: string;
  rol: 'GESTOR' | 'PROFESIONAL' | 'ANONIMO';
  clinicaId: string;
  ruta?: string;
  detalle: string;
}

export interface RegistrarEventoInput {
  tipo: TipoEventoAuditoria;
  detalle: string;
  ruta?: string;
  cuentaId?: string;
  usuarioNombre?: string;
  rol?: 'GESTOR' | 'PROFESIONAL' | 'ANONIMO';
  clinicaId?: string;
}

function leerSesionActual(): {
  cuentaId: string;
  usuarioNombre: string;
  rol: 'GESTOR' | 'PROFESIONAL' | 'ANONIMO';
  clinicaId: string;
} {
  try {
    const rawSesion = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
    const clinicaStorage = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) || '';
    if (!rawSesion) {
      return {
        cuentaId: 'sin-sesion',
        usuarioNombre: 'Sin sesión activa',
        rol: 'ANONIMO',
        clinicaId: clinicaStorage,
      };
    }

    const sesion = JSON.parse(rawSesion) as {
      cuentaId?: string;
      nombre?: string;
      rol?: 'GESTOR' | 'PROFESIONAL';
      clinicaId?: string;
    };

    return {
      cuentaId: sesion.cuentaId || 'desconocida',
      usuarioNombre: sesion.nombre || 'Usuario sin nombre',
      rol: sesion.rol === 'GESTOR' || sesion.rol === 'PROFESIONAL' ? sesion.rol : 'ANONIMO',
      clinicaId: sesion.clinicaId || clinicaStorage,
    };
  } catch {
    return {
      cuentaId: 'error-sesion',
      usuarioNombre: 'No disponible',
      rol: 'ANONIMO',
      clinicaId: '',
    };
  }
}

export function obtenerEventosAuditoria(): EventoAuditoria[] {
  try {
    const raw = localStorage.getItem(STORAGE_AUDITORIA_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EventoAuditoria[]) : [];
  } catch {
    return [];
  }
}

export function registrarEventoAuditoria(input: RegistrarEventoInput): EventoAuditoria {
  const base = leerSesionActual();
  const evento: EventoAuditoria = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fechaHoraIso: new Date().toISOString(),
    tipo: input.tipo,
    cuentaId: input.cuentaId ?? base.cuentaId,
    usuarioNombre: input.usuarioNombre ?? base.usuarioNombre,
    rol: input.rol ?? base.rol,
    clinicaId: input.clinicaId ?? base.clinicaId,
    ruta: input.ruta ?? (typeof window !== 'undefined' ? window.location.pathname : undefined),
    detalle: input.detalle,
  };

  try {
    const actual = obtenerEventosAuditoria();
    const actualizado = [evento, ...actual].slice(0, MAX_EVENTOS_AUDITORIA);
    localStorage.setItem(STORAGE_AUDITORIA_KEY, JSON.stringify(actualizado));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('murillo-auditoria-changed'));
    }
  } catch {}

  return evento;
}

export function limpiarEventosAuditoria(): void {
  try {
    localStorage.removeItem(STORAGE_AUDITORIA_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('murillo-auditoria-changed'));
    }
  } catch {}
}

export function exportarAuditoriaJSON(): string {
  return JSON.stringify(obtenerEventosAuditoria(), null, 2);
}

export function exportarAuditoriaCSV(): string {
  const eventos = obtenerEventosAuditoria();
  const cabeceras = [
    'id',
    'fechaHoraIso',
    'tipo',
    'cuentaId',
    'usuarioNombre',
    'rol',
    'clinicaId',
    'ruta',
    'detalle',
  ];

  const escapar = (val: unknown) => {
    const texto = String(val ?? '').replaceAll('"', '""');
    return `"${texto}"`;
  };

  const filas = eventos.map((ev) =>
    [
      escapar(ev.id),
      escapar(ev.fechaHoraIso),
      escapar(ev.tipo),
      escapar(ev.cuentaId),
      escapar(ev.usuarioNombre),
      escapar(ev.rol),
      escapar(ev.clinicaId),
      escapar(ev.ruta ?? ''),
      escapar(ev.detalle),
    ].join(';')
  );

  return [cabeceras.join(';'), ...filas].join('\n');
}
