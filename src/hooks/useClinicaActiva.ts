'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSesion } from './useSesion';

/**
 * Clínica activa: preferencia de UI guardada en localStorage (sin valor de
 * seguridad) y validada contra las clínicas que el servidor devuelve.
 */

export const STORAGE_CLINICA_ACTIVA_KEY = 'murillo_clinica_activa_v1';
export const EVENTO_CLINICA_CAMBIADA = 'murillo-clinica-changed';

export interface ClinicaResumen {
  id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
  direccion: string;
  telefono: string;
  activa: boolean;
  horaInicio: number;
  horaFin: number;
  /** Horario semanal [{ dia: 0-6, tramos: [{ desde, hasta }] }] (seguido o partido, 15 min). */
  horarioSemanal: unknown;
  profesionales: { id: string; nombre: string; especialidad?: string; color?: string }[];
  despachos: { id: string; nombre: string; tipo?: string }[];
}

export function useClinicaActiva() {
  const { sesion } = useSesion();
  const [clinicas, setClinicas] = useState<ClinicaResumen[]>([]);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>('');
  const [cargando, setCargando] = useState(true);

  const cargarClinicas = useCallback(async () => {
    try {
      const res = await fetch('/api/clinicas', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok: boolean; clinicas?: ClinicaResumen[] };
        if (data.ok && Array.isArray(data.clinicas)) {
          const lista = data.clinicas.filter(
            (c) => sesion?.rol === 'GESTOR' || c.activa !== false
          );
          setClinicas(lista);

          setClinicaActivaId((prev) => {
            const guardada =
              typeof window !== 'undefined'
                ? localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) || ''
                : '';
            if (lista.some((c) => c.id === prev)) return prev;
            if (guardada && lista.some((c) => c.id === guardada)) return guardada;
            return lista[0]?.id || '';
          });
        }
      }
    } catch {
      // La UI seguirá con las clínicas ya cargadas.
    } finally {
      setCargando(false);
    }
  }, [sesion?.rol]);

  useEffect(() => {
    if (sesion) {
      void cargarClinicas();
    }
  }, [sesion, cargarClinicas]);

  useEffect(() => {
    const onCambio = () => {
      void cargarClinicas();
    };
    window.addEventListener(EVENTO_CLINICA_CAMBIADA, onCambio);
    window.addEventListener('storage', onCambio);
    return () => {
      window.removeEventListener(EVENTO_CLINICA_CAMBIADA, onCambio);
      window.removeEventListener('storage', onCambio);
    };
  }, [cargarClinicas]);

  const seleccionarClinica = useCallback((id: string) => {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      window.dispatchEvent(new Event(EVENTO_CLINICA_CAMBIADA));
    } catch {
      // sin localStorage seguimos funcionando en memoria
    }
  }, []);

  const clinicaActiva =
    clinicas.find((c) => c.id === clinicaActivaId) || clinicas[0] || null;

  return {
    clinicas,
    clinicaActiva,
    clinicaActivaId,
    seleccionarClinica,
    cargando,
    recargar: cargarClinicas,
  };
}
