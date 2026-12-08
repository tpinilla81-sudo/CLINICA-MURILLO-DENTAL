'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from './ClinicasManager';

export type SeccionIndice =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas';

export interface CuentaAcceso {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  especialidadOrCargo: string;
  password?: string;
  clinicasPermitidas: string[];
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
    password: '',
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'cuenta-pablo',
    nombre: 'Dr. Pablo Murillo',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Implantología y Cirugía',
    password: '',
    clinicasPermitidas: ['clinica-zaragoza-madrid', 'clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-diego',
    nombre: 'Dr. Diego',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Ortodoncia e Invisalign',
    password: '',
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-patricia',
    nombre: 'Dra. Patricia',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Odontología Conservadora y Estética',
    password: '',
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
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [password, setPassword] = useState<string>('');
  const [errorPass, setErrorPass] = useState<string | null>(null);
  const [entrando, setEntrando] = useState<boolean>(false);

  const cargarEstadoLocal = useCallback(() => {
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
    } catch {}
  }, []);

  useEffect(() => {
    cargarEstadoLocal();
    window.addEventListener('storage', cargarEstadoLocal);
    window.addEventListener('murillo-clinica-changed', cargarEstadoLocal);
    window.addEventListener('murillo-sesion-changed', cargarEstadoLocal);
    return () => {
      window.removeEventListener('storage', cargarEstadoLocal);
      window.removeEventListener('murillo-clinica-changed', cargarEstadoLocal);
      window.removeEventListener('murillo-sesion-changed', cargarEstadoLocal);
    };
  }, [cargarEstadoLocal]);

  const cuentaSeleccionada =
    cuentas.find((c) => c.id === cuentaId) || cuentas[0] || CUENTAS_INICIALES[0];

  const clinicasDisponibles =
    cuentaSeleccionada?.rol === 'GESTOR'
      ? clinicas
      : clinicas.filter((cl) =>
          cuentaSeleccionada?.clinicasPermitidas.includes(cl.id)
        );

  const passRequerida = (cuentaSeleccionada?.password || '').trim();

  function handleCuentaChange(nextId: string) {
    setCuentaId(nextId);
    setPassword('');
    setErrorPass(null);
  }

  function ejecutarAcceso() {
    setErrorPass(null);

    if (passRequerida) {
      if (!password) {
        setErrorPass('Introduce tu contraseña para acceder.');
        return;
      }
      if (password !== passRequerida) {
        setErrorPass('Contraseña incorrecta para la cuenta seleccionada.');
        return;
      }
    }

    setEntrando(true);

    let targetClinica = clinicasDisponibles[0]?.id || clinicas[0]?.id || 'clinica-1';
    try {
      const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      if (
        savedActive &&
        clinicasDisponibles.some((cl) => cl.id === savedActive)
      ) {
        targetClinica = savedActive;
      }

      const payloadSesion = {
        cuentaId: cuentaSeleccionada.id,
        usuarioId: cuentaSeleccionada.id,
        rol: cuentaSeleccionada.rol,
        nombre: cuentaSeleccionada.nombre,
        clinicaId: targetClinica,
        secciones: cuentaSeleccionada.seccionesPermitidas,
        seccionesPermitidas: cuentaSeleccionada.seccionesPermitidas,
        clinicasPermitidas:
          cuentaSeleccionada.rol === 'GESTOR'
            ? clinicas.map((c) => c.id)
            : cuentaSeleccionada.clinicasPermitidas,
      };

      const rawSesion = JSON.stringify(payloadSesion);
      localStorage.setItem(STORAGE_SESION_ACTIVA_KEY, rawSesion);
      localStorage.setItem('murillo_sesion_activa', rawSesion);
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, targetClinica);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}

    const destino =
      cuentaSeleccionada.rol === 'GESTOR' ? '/gestor' : '/inicio-profesional';

    window.location.assign(destino);
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    ejecutarAcceso();
  }

  return (
    <div style={{ maxWidth: '520px', margin: '24px auto' }}>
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
            ACCESO DIRECTO · DATOS CLÍNICOS
          </div>
          <h1
            style={{
              margin: '4px 0 0',
              fontSize: '22px',
              fontWeight: 500,
              color: BRAND.ink,
            }}
          >
            Iniciar sesión
          </h1>
        </div>

        <label
          htmlFor="login-cuenta-select"
          style={{ fontSize: '12px', fontWeight: 500, color: BRAND.ink }}
        >
          Usuario o profesional
          <select
            id="login-cuenta-select"
            name="cuentaId"
            value={cuentaId}
            onChange={(e) => handleCuentaChange(e.target.value)}
            style={{
              width: '100%',
              height: '38px',
              padding: '0 10px',
              marginTop: '6px',
              fontSize: '13px',
              color: BRAND.ink,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
              backgroundColor: BRAND.surface,
            }}
          >
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.rol === 'GESTOR' ? 'Gestor' : c.especialidadOrCargo})
              </option>
            ))}
          </select>
        </label>

        {passRequerida && (
          <label
            htmlFor="login-password-input"
            style={{ fontSize: '12px', fontWeight: 500, color: BRAND.ink }}
          >
            Contraseña
            <input
              id="login-password-input"
              name="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorPass) setErrorPass(null);
              }}
              placeholder="Introduce tu contraseña"
              autoComplete="current-password"
              style={{
                width: '100%',
                height: '38px',
                padding: '0 10px',
                marginTop: '6px',
                fontSize: '13px',
                color: BRAND.ink,
                border: `1px solid ${errorPass ? '#dc2626' : BRAND.borderStrong}`,
                borderRadius: '6px',
                backgroundColor: BRAND.surface,
              }}
            />
          </label>
        )}

        {errorPass && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '6px',
              padding: '9px 12px',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            {errorPass}
          </div>
        )}

        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            borderRadius: '6px',
            padding: '10px 12px',
            fontSize: '12px',
            color: BRAND.ink,
          }}
        >
          {cuentaSeleccionada?.rol === 'GESTOR'
            ? 'Acceso gestor: todas las clínicas y apartados habilitados según permisos.'
            : `Clínicas asignadas: ${
                clinicasDisponibles.map((cl) => cl.codigo).join(', ') || 'Ninguna'
              }`}
        </div>

        <button
          type="submit"
          disabled={entrando}
          style={{
            width: '100%',
            height: '38px',
            fontSize: '13px',
            fontWeight: 600,
            color: '#ffffff',
            backgroundColor: BRAND.primary,
            border: `1px solid ${BRAND.primaryDark}`,
            borderRadius: '6px',
            cursor: entrando ? 'wait' : 'pointer',
          }}
        >
          {entrando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
