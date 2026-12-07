'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';
import { STORAGE_SESION_ACTIVA_KEY } from '@/components/LoginPortal';

export function useClinicaActiva() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaIdState] = useState<string>(
    CLINICAS_INICIALES[0].id
  );

  useEffect(() => {
    const sync = () => {
      try {
        const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
        const list: ClinicaItem[] = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
        const validList =
          Array.isArray(list) && list.length ? list : CLINICAS_INICIALES;
        setClinicas(validList);

        const savedId = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
        const targetId =
          savedId && validList.some((c) => c.id === savedId)
            ? savedId
            : validList[0].id;
        setClinicaActivaIdState(targetId);
      } catch {
        setClinicas(CLINICAS_INICIALES);
        setClinicaActivaIdState(CLINICAS_INICIALES[0].id);
      }
    };

    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('murillo-clinica-changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('murillo-clinica-changed', sync);
    };
  }, []);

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

  const clinicaActiva =
    clinicas.find((c) => c.id === clinicaActivaId) || clinicas[0] || null;

  return {
    clinicas,
    clinicaActiva,
    clinicaActivaId: clinicaActiva?.id || '',
    setClinicaActivaId,
  };
}
