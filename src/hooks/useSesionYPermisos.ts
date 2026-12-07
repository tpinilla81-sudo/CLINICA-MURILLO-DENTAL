'use client';

import { useCallback, useEffect, useState } from 'react';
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

export interface SesionActivaData {
  cuentaId: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  nombre: string;
  clinicaId: string;
}

export function useSesionYPermisos() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [sesion, setSesion] = useState<SesionActivaData>({
    cuentaId: CUENTAS_INICIALES[0].id,
    rol: CUENTAS_INICIALES[0].rol,
    nombre: CUENTAS_INICIALES[0].nombre,
    clinicaId: CLINICAS_INICIALES[0].id,
  });
  const [clinicaActivaId, setClinicaActivaIdState] = useState<string>(
    CLINICAS_INICIALES[0].id
  );

  const syncAll = useCallback(() => {
    try {
      const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const listCli: ClinicaItem[] = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
      const validCli =
        Array.isArray(listCli) && listCli.length ? listCli : CLINICAS_INICIALES;
      setClinicas(validCli);

      const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listCta: CuentaAcceso[] = rawCta ? JSON.parse(rawCta) : CUENTAS_INICIALES;
      const validCta =
        Array.isArray(listCta) && listCta.length ? listCta : CUENTAS_INICIALES;
      setCuentas(validCta);

      const savedCliId = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      const parsedSes: Partial<SesionActivaData> = rawSes ? JSON.parse(rawSes) : {};

      const cuentaMatch =
        validCta.find((c) => c.id === parsedSes.cuentaId) || validCta[0];

      const activeId =
        (savedCliId && validCli.some((c) => c.id === savedCliId) && savedCliId) ||
        (parsedSes.clinicaId &&
          validCli.some((c) => c.id === parsedSes.clinicaId) &&
          parsedSes.clinicaId) ||
        validCli[0].id;

      setClinicaActivaIdState(activeId);
      setSesion({
        cuentaId: cuentaMatch.id,
        rol: cuentaMatch.rol,
        nombre: cuentaMatch.nombre,
        clinicaId: activeId,
      });
    } catch {}
  }, []);

  useEffect(() => {
    syncAll();
    window.addEventListener('storage', syncAll);
    window.addEventListener('murillo-clinica-changed', syncAll);
    window.addEventListener('murillo-sesion-changed', syncAll);
    return () => {
      window.removeEventListener('storage', syncAll);
      window.removeEventListener('murillo-clinica-changed', syncAll);
      window.removeEventListener('murillo-sesion-changed', syncAll);
    };
  }, [syncAll]);

  const setClinicaActivaId = useCallback((nextId: string) => {
    setClinicaActivaIdState(nextId);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
      const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (rawSes) {
        const parsed = JSON.parse(rawSes);
        localStorage.setItem(
          STORAGE_SESION_ACTIVA_KEY,
          JSON.stringify({ ...parsed, clinicaId: nextId })
        );
      }
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }, []);

  const cuentaActual =
    cuentas.find((c) => c.id === sesion.cuentaId) || cuentas[0];

  const clinicaActiva =
    clinicas.find((c) => c.id === clinicaActivaId) || clinicas[0] || null;

  const tienePermisoSeccion = useCallback(
    (seccion: SeccionIndice) => {
      if (cuentaActual?.rol === 'GESTOR') return true;
      return Boolean(cuentaActual?.seccionesPermitidas?.includes(seccion));
    },
    [cuentaActual]
  );

  return {
    clinicas,
    cuentas,
    sesion,
    cuentaActual,
    clinicaActiva,
    clinicaActivaId: clinicaActiva?.id || '',
    setClinicaActivaId,
    tienePermisoSeccion,
  };
}
