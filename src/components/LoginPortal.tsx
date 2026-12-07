'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from './ClinicasManager';

export type SeccionIndice = 'agenda' | 'pacientes' | 'presupuestos' | 'operativa' | 'clinicas';

export interface CuentaAcceso {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  especialidadOrCargo: string;
  clinicasPermitidas: string[]; // vacío si es GESTOR (acceso a todas)
  seccionesPermitidas: SeccionIndice[];
}

export const STORAGE_CUENTAS_KEY = 'murillo_cuentas_permisos_v1';
export const STORAGE_SESION_ACTIVA_KEY = 'murillo_sesion_activa_v1';

export const CUENTAS_INICIALES: CuentaAcceso[] = [
  {
    id: 'cuenta-gestor',
    nombre: 'Gestor General',
    rol: 'GESTOR',
    especialidadOrCargo: 'Dirección y Administración Multiclínica',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'cuenta-pablo',
    nombre: 'Dr. Pablo Murillo',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Implantología y Cirugía',
    clinicasPermitidas: ['clinica-zaragoza-madrid', 'clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-diego',
    nombre: 'Dr. Diego',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Ortodoncia e Invisalign',
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-patricia',
    nombre: 'Dra. Patricia',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Odontología Conservadora y Estética',
    clinicasPermitidas: ['clinica-zaragoza-cadena'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
  },
];

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  surface: '#ffffff',
  panelBg: '#f8fafc',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
};

export function LoginPortal() {
  const router = useRouter();
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [clinicaId, setClinicaId] = useState<string>(CLINICAS_INICIALES[0].id);

  useEffect(() => {
    try {
      const rawClinicas = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const listClinicas: ClinicaItem[] = rawClinicas
        ? JSON.parse(rawClinicas)
        : CLINICAS_INICIALES;
      const validClinicas =
        Array.isArray(listClinicas) && listClinicas.length
          ? listClinicas
          : CLINICAS_INICIALES;
      setClinicas(validClinicas);

      const rawCuentas = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listCuentas: CuentaAcceso[] = rawCuentas
        ? JSON.parse(rawCuentas)
        : CUENTAS_INICIALES;
      const validCuentas =
        Array.isArray(listCuentas) && listCuentas.length
          ? listCuentas
          : CUENTAS_INICIALES;
      setCuentas(validCuentas);

      const savedSession = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed.cuentaId && validCuentas.some((c) => c.id === parsed.cuentaId)) {
          setCuentaId(parsed.cuentaId);
        }
        if (parsed.clinicaId && validClinicas.some((cl) => cl.id === parsed.clinicaId)) {
          setClinicaId(parsed.clinicaId);
        }
      }
    } catch {}
  }, []);

  const cuentaSeleccionada =
    cuentas.find((c) => c.id === cuentaId) || cuentas[0];

  const clinicasDisponibles =
    cuentaSeleccionada?.rol === 'GESTOR'
      ? clinicas
      : clinicas.filter((cl) =>
          cuentaSeleccionada?.clinicasPermitidas.includes(cl.id)
        );

  useEffect(() => {
    if (!clinicasDisponibles.length) return;
    if (!clinicasDisponibles.some((cl) => cl.id === clinicaId)) {
      setClinicaId(clinicasDisponibles[0].id);
    }
  }, [clinicasDisponibles, clinicaId]);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const targetClinica =
      clinicasDisponibles.find((cl) => cl.id === clinicaId)?.id ||
      clinicas[0]?.id ||
      '';

    try {
      localStorage.setItem(
        STORAGE_SESION_ACTIVA_KEY,
        JSON.stringify({
          cuentaId: cuentaSeleccionada.id,
          rol: cuentaSeleccionada.rol,
          nombre: cuentaSeleccionada.nombre,
          clinicaId: targetClinica,
        })
      );
      if (targetClinica) {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, targetClinica);
      }
      window.dispatchEvent(new Event('murillo-clinica-changed'));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}

    if (cuentaSeleccionada.rol === 'GESTOR') {
      router.push('/gestor');
    } else {
      router.push('/inicio-profesional');
    }
  }

  return (
    <div style={{ maxWidth: '680px', margin: '24px auto' }}>
      <form
        onSubmit={handleLogin}
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '24px',
          boxShadow: '0 4px 18px rgba(14, 132, 141, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '10px',
              fontWeight: 600,
              letterSpacing: '2.2px',
              textTransform: 'uppercase',
              color: BRAND.primary,
            }}
          >
            ACCESO LIBRE · SIN CONTRASEÑA
          </div>
          <h1
            style={{
              margin: '4px 0 0',
              fontSize: '22px',
              fontWeight: 500,
              color: BRAND.ink,
            }}
          >
            Iniciar sesión en la Clínica
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: BRAND.muted }}>
            Selecciona si entras como <strong>Gestor</strong> (acceso a todas las clínicas y panel de altas/permisos) o como <strong>Profesional</strong> (acceso a tu clínica y secciones autorizadas).
          </p>
        </div>

        <label style={{ fontSize: '12px', fontWeight: 500 }}>
          Seleccionar cuenta (Gestor o Profesional)
          <select
            value={cuentaId}
            onChange={(e) => setCuentaId(e.target.value)}
            style={{
              width: '100%',
              height: '38px',
              padding: '0 10px',
              marginTop: '6px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
              backgroundColor: BRAND.surface,
            }}
          >
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} — {c.rol === 'GESTOR' ? 'Gestor (Todas las clínicas)' : c.especialidadOrCargo}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: '12px', fontWeight: 500 }}>
          Clínica de trabajo
          <select
            value={clinicaId}
            onChange={(e) => setClinicaId(e.target.value)}
            disabled={!clinicasDisponibles.length}
            style={{
              width: '100%',
              height: '38px',
              padding: '0 10px',
              marginTop: '6px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
              backgroundColor: BRAND.surface,
            }}
          >
            {clinicasDisponibles.map((cl) => (
              <option key={cl.id} value={cl.id}>
                {cl.codigo} · {cl.nombre}
              </option>
            ))}
          </select>
        </label>

        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            borderRadius: '8px',
            padding: '12px',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 600, color: BRAND.primaryDark }}>
            Permisos asignados a {cuentaSeleccionada?.nombre}:
          </div>
          <div style={{ color: BRAND.ink, marginTop: '4px' }}>
            <strong>Clínicas:</strong>{' '}
            {cuentaSeleccionada?.rol === 'GESTOR'
              ? 'Todas las clínicas'
              : clinicasDisponibles.map((cl) => cl.nombre).join(', ') || 'Ninguna asignada aún'}
          </div>
          <div style={{ color: BRAND.ink, marginTop: '3px' }}>
            <strong>Apartados del índice:</strong>{' '}
            {cuentaSeleccionada?.seccionesPermitidas.join(', ') || 'Ninguno'}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
          <button
            type="submit"
            style={{
              height: '38px',
              padding: '0 22px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Entrar a mi panel →
          </button>
        </div>
      </form>
    </div>
  );
}
