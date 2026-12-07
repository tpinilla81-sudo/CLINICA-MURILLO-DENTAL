'use client';

import {
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';
import {
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/components/LoginPortal';
import { STORAGE_AUDITORIA_KEY } from '@/lib/auditoriaSeguridad';

export interface ContratoSesionBackend {
  usuarioId: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  expiraEnIso: string;
}

export interface ElementoPreparacionBackend {
  id: string;
  area: string;
  estadoActual: string;
  requisitoProduccion: string;
  listo: boolean;
}

const CLAVES_SENSIBLES_SESION = [
  STORAGE_SESION_ACTIVA_KEY,
  'murillo_motivo_salida',
];

const PREFIJOS_VOLATILES_AGENDA = [
  'murillo_agenda_horario_',
  'murillo_agenda_profesionales_',
];

export function limpiarDatosSensiblesSesionLocal(): void {
  try {
    for (const clave of CLAVES_SENSIBLES_SESION) {
      localStorage.removeItem(clave);
      sessionStorage.removeItem(clave);
    }
  } catch {}
}

export function purgarCacheLocalClinica(incluirAuditoria = false): void {
  try {
    limpiarDatosSensiblesSesionLocal();
    localStorage.removeItem(STORAGE_CLINICA_ACTIVA_KEY);

    const clavesAEliminar: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const clave = localStorage.key(i);
      if (!clave) continue;
      if (PREFIJOS_VOLATILES_AGENDA.some((prefijo) => clave.startsWith(prefijo))) {
        clavesAEliminar.push(clave);
      }
    }

    for (const clave of clavesAEliminar) {
      localStorage.removeItem(clave);
    }

    if (incluirAuditoria) {
      localStorage.removeItem(STORAGE_AUDITORIA_KEY);
    }
  } catch {}
}

export function evaluarPreparacionBackend(): ElementoPreparacionBackend[] {
  let tieneCuentasConfiguradas = false;
  let tieneClinicasConfiguradas = false;

  try {
    tieneCuentasConfiguradas = Boolean(localStorage.getItem(STORAGE_CUENTAS_KEY));
    tieneClinicasConfiguradas = Boolean(localStorage.getItem(STORAGE_CLINICAS_KEY));
  } catch {}

  return [
    {
      id: 'auth-servidor',
      area: 'Autenticación y contraseñas',
      estadoActual: tieneCuentasConfiguradas
        ? 'Cuentas y contraseñas en localStorage (modo transición)'
        : 'Sin cuentas cargadas en localStorage',
      requisitoProduccion:
        'Verificar credenciales en backend con hash seguro (Argon2id/bcrypt) y cookies HttpOnly + Secure + SameSite.',
      listo: false,
    },
    {
      id: 'autorizacion-api',
      area: 'Autorización y aislamiento por clínica',
      estadoActual: tieneClinicasConfiguradas
        ? 'Guardias de ruta y filtros de clínica en cliente'
        : 'Sin clínicas configuradas en localStorage',
      requisitoProduccion:
        'Validar rol, clinicasPermitidas y seccionesPermitidas en cada endpoint de API y consulta a base de datos.',
      listo: false,
    },
    {
      id: 'auditoria-inmutable',
      area: 'Registro de auditoría',
      estadoActual: 'Eventos almacenados localmente en navegador',
      requisitoProduccion:
        'Enviar eventos críticos de acceso y consulta de historia clínica a un log centralizado en servidor.',
      listo: false,
    },
    {
      id: 'minimización-datos',
      area: 'Minimización de datos clínicos',
      estadoActual: 'Evitar persistir fichas clínicas completas en localStorage',
      requisitoProduccion:
        'Servir datos de pacientes bajo demanda desde la API tras comprobar sesión y clínica activa.',
      listo: true,
    },
  ];
}
