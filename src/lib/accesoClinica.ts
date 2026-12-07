'use client';

import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/components/LoginPortal';

export interface SesionActivaInfo {
  cuentaId: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  nombre: string;
  clinicaId: string;
}

export interface ContextoAccesoClinica {
  sesion: SesionActivaInfo | null;
  cuenta: CuentaAcceso | null;
  esGestor: boolean;
  clinicasDisponibles: ClinicaItem[];
  clinicaActiva: ClinicaItem | null;
  clinicaActivaId: string;
  seccionesPermitidas: SeccionIndice[];
}

const TODAS_LAS_SECCIONES: SeccionIndice[] = [
  'agenda',
  'pacientes',
  'presupuestos',
  'operativa',
  'clinicas',
];

function leerClinicasStorage(): ClinicaItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed: ClinicaItem[] = raw ? JSON.parse(raw) : CLINICAS_INICIALES;
    return Array.isArray(parsed) && parsed.length ? parsed : CLINICAS_INICIALES;
  } catch {
    return CLINICAS_INICIALES;
  }
}

function leerCuentasStorage(): CuentaAcceso[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUENTAS_KEY);
    const parsed: CuentaAcceso[] = raw ? JSON.parse(raw) : CUENTAS_INICIALES;
    return Array.isArray(parsed) && parsed.length ? parsed : CUENTAS_INICIALES;
  } catch {
    return CUENTAS_INICIALES;
  }
}

export function obtenerContextoAccesoClinica(): ContextoAccesoClinica {
  const todasClinicas = leerClinicasStorage();
  const todasCuentas = leerCuentasStorage();

  try {
    const rawSesion = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
    if (!rawSesion) {
      return {
        sesion: null,
        cuenta: null,
        esGestor: false,
        clinicasDisponibles: [],
        clinicaActiva: null,
        clinicaActivaId: '',
        seccionesPermitidas: [],
      };
    }

    const sesionParseada = JSON.parse(rawSesion) as Partial<SesionActivaInfo>;
    const cuenta =
      todasCuentas.find((c) => c.id === sesionParseada.cuentaId) || null;

    if (!sesionParseada.cuentaId || !cuenta) {
      return {
        sesion: null,
        cuenta: null,
        esGestor: false,
        clinicasDisponibles: [],
        clinicaActiva: null,
        clinicaActivaId: '',
        seccionesPermitidas: [],
      };
    }

    const esGestor = cuenta.rol === 'GESTOR';
    const clinicasDisponibles = esGestor
      ? todasClinicas
      : todasClinicas.filter((cl) =>
          (cuenta.clinicasPermitidas || []).includes(cl.id)
        );

    const candidataId =
      sesionParseada.clinicaId ||
      localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
      '';

    const clinicaActiva =
      clinicasDisponibles.find((cl) => cl.id === candidataId) ||
      clinicasDisponibles[0] ||
      null;

    const clinicaActivaId = clinicaActiva?.id || '';
    const seccionesPermitidas: SeccionIndice[] = esGestor
      ? TODAS_LAS_SECCIONES
      : Array.isArray(cuenta.seccionesPermitidas)
        ? cuenta.seccionesPermitidas
        : [];

    const sesionNormalizada: SesionActivaInfo = {
      cuentaId: cuenta.id,
      rol: cuenta.rol,
      nombre: cuenta.nombre,
      clinicaId: clinicaActivaId,
    };

    return {
      sesion: sesionNormalizada,
      cuenta,
      esGestor,
      clinicasDisponibles,
      clinicaActiva,
      clinicaActivaId,
      seccionesPermitidas,
    };
  } catch {
    return {
      sesion: null,
      cuenta: null,
      esGestor: false,
      clinicasDisponibles: [],
      clinicaActiva: null,
      clinicaActivaId: '',
      seccionesPermitidas: [],
    };
  }
}

export function puedeAccederClinica(clinicaId: string | null | undefined): boolean {
  if (!clinicaId) return false;
  const ctx = obtenerContextoAccesoClinica();
  if (!ctx.cuenta) return false;
  if (ctx.esGestor) {
    return ctx.clinicasDisponibles.some((cl) => cl.id === clinicaId);
  }
  return ctx.clinicasDisponibles.some((cl) => cl.id === clinicaId);
}

export function puedeAccederSeccion(seccion: SeccionIndice): boolean {
  const ctx = obtenerContextoAccesoClinica();
  if (!ctx.cuenta) return false;
  return ctx.seccionesPermitidas.includes(seccion);
}

export function seleccionarClinicaPermitida(clinicaId: string): boolean {
  const ctx = obtenerContextoAccesoClinica();
  if (!ctx.cuenta || !ctx.sesion) return false;

  const permitida = ctx.clinicasDisponibles.find((cl) => cl.id === clinicaId);
  if (!permitida) return false;

  try {
    localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, permitida.id);
    const nuevaSesion: SesionActivaInfo = {
      ...ctx.sesion,
      clinicaId: permitida.id,
    };
    localStorage.setItem(STORAGE_SESION_ACTIVA_KEY, JSON.stringify(nuevaSesion));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
    window.dispatchEvent(new Event('murillo-sesion-changed'));
    return true;
  } catch {
    return false;
  }
}

export function filtrarPorClinicasPermitidas<
  T extends { clinicaId?: string | null; clinica_id?: string | null },
>(registros: T[], clinicaConcretaId?: string): T[] {
  const ctx = obtenerContextoAccesoClinica();
  if (!ctx.cuenta) return [];

  const idsPermitidos = new Set(ctx.clinicasDisponibles.map((cl) => cl.id));

  return registros.filter((item) => {
    const idRegistro = item.clinicaId ?? item.clinica_id ?? '';
    if (!idRegistro) return ctx.esGestor;
    if (!idsPermitidos.has(idRegistro)) return false;
    if (clinicaConcretaId && idRegistro !== clinicaConcretaId) return false;
    return true;
  });
}
