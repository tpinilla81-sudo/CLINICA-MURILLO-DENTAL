'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/lib/datosClinica';

export type { SeccionIndice, CuentaAcceso } from '@/lib/datosClinica';
export {
  CUENTAS_INICIALES,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/lib/datosClinica';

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
      const rawClinicas =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      const listClinicas: ClinicaItem[] = rawClinicas
        ? JSON.parse(rawClinicas)
        : CLINICAS_INICIALES;
      const clinicasValidas =
        Array.isArray(listClinicas) && listClinicas.length
          ? listClinicas
          : CLINICAS_INICIALES;
      setClinicas(clinicasValidas);

      const rawCuentas = localStorage.getItem(STORAGE_CUENTAS_KEY);
      let lista: CuentaAcceso[];

      if (rawCuentas !== null) {
        const parsed = JSON.parse(rawCuentas);
        lista =
          Array.isArray(parsed) && parsed.length > 0
            ? parsed
            : CUENTAS_INICIALES;
      } else {
        lista = CUENTAS_INICIALES;
      }

      setCuentas(lista);
      try {
        localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(lista));
      } catch {}

      setCuentaId((prev) =>
        lista.some((c) => c.id === prev) ? prev : lista[0]?.id || ''
      );
    } catch {}
  }, []);

  useEffect(() => {
    cargarEstadoLocal();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') cargarEstadoLocal();
    };
    window.addEventListener('storage', cargarEstadoLocal);
    window.addEventListener('focus', cargarEstadoLocal);
    window.addEventListener('murillo-clinica-changed', cargarEstadoLocal);
    window.addEventListener('murillo-sesion-changed', cargarEstadoLocal);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', cargarEstadoLocal);
      window.removeEventListener('focus', cargarEstadoLocal);
      window.removeEventListener('murillo-clinica-changed', cargarEstadoLocal);
      window.removeEventListener('murillo-sesion-changed', cargarEstadoLocal);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cargarEstadoLocal]);

  const cuentaSeleccionada =
    cuentas.find((c) => c.id === cuentaId) || cuentas[0] || null;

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

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorPass(null);
    if (!cuentaSeleccionada) return;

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

    window.location.assign(
      cuentaSeleccionada.rol === 'GESTOR' ? '/gestor' : '/inicio-profesional'
    );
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
            value={cuentaSeleccionada?.id || ''}
            onChange={(e) => handleCuentaChange(e.target.value)}
            disabled={cuentas.length === 0}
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
          {!cuentaSeleccionada
            ? 'No hay cuentas disponibles.'
            : cuentaSeleccionada.rol === 'GESTOR'
            ? 'Acceso gestor: todas las clínicas y apartados habilitados según permisos.'
            : `Clínicas asignadas: ${
                clinicasDisponibles.map((cl) => cl.codigo).join(', ') || 'Ninguna'
              }`}
        </div>

        <button
          type="submit"
          disabled={entrando || !cuentaSeleccionada}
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

export default LoginPortal;
