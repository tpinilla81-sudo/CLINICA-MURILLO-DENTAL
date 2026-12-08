'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/lib/datosClinica';

export default function HomePage() {
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [password, setPassword] = useState<string>('');
  const [errorPass, setErrorPass] = useState<string | null>(null);
  const [entrando, setEntrando] = useState<boolean>(false);

  const cargarCuentas = useCallback(() => {
    try {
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
    } catch {
      setCuentas(CUENTAS_INICIALES);
    }
  }, []);

  useEffect(() => {
    cargarCuentas();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') cargarCuentas();
    };
    window.addEventListener('storage', cargarCuentas);
    window.addEventListener('focus', cargarCuentas);
    window.addEventListener('murillo-sesion-changed', cargarCuentas);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', cargarCuentas);
      window.removeEventListener('focus', cargarCuentas);
      window.removeEventListener('murillo-sesion-changed', cargarCuentas);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cargarCuentas]);

  const cuenta =
    cuentas.find((c) => c.id === cuentaId) || cuentas[0] || CUENTAS_INICIALES[0];

  const passRequerida = (cuenta?.password || '').trim();
  const destino = cuenta?.rol === 'GESTOR' ? '/gestor' : '/inicio-profesional';
  const secciones = cuenta?.seccionesPermitidas || [];

  function handleCuentaChange(nextId: string) {
    setCuentaId(nextId);
    setPassword('');
    setErrorPass(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorPass(null);
    if (!cuenta) return;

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

    try {
      const clinicaGuardada =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa') ||
        'clinica-1';

      const payload = JSON.stringify({
        cuentaId: cuenta.id,
        usuarioId: cuenta.id,
        nombre: cuenta.nombre,
        rol: cuenta.rol,
        clinicaId: clinicaGuardada,
        secciones,
        seccionesPermitidas: secciones,
        clinicasPermitidas: cuenta.clinicasPermitidas || [],
      });

      localStorage.setItem(STORAGE_SESION_ACTIVA_KEY, payload);
      localStorage.setItem('murillo_sesion_activa', payload);
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, clinicaGuardada);
      window.dispatchEvent(new Event('murillo-sesion-changed'));
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}

    window.location.assign(destino);
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#f3f7f8',
        padding: '28px 16px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ maxWidth: '720px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '24px',
          }}
        >
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 14C10 14 7 20 9 28C11 36 16 42 18 52C19 56 23 56 25 50C27 44 29 40 32 40C35 40 37 44 39 50C41 56 45 56 46 52C48 42 53 36 55 28C57 20 54 14 48 14C42 14 38 19 32 19C26 19 22 14 16 14Z"
              fill="#b7d5dc"
            />
          </svg>
          <div>
            <div
              style={{
                fontSize: '18px',
                letterSpacing: '4px',
                color: '#6b878e',
                fontWeight: 400,
              }}
            >
              CLÍNICA DENTAL
            </div>
            <div
              style={{
                fontSize: '26px',
                lineHeight: 1.15,
                color: '#0b6d75',
                fontWeight: 500,
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  letterSpacing: '2px',
                  marginRight: '8px',
                  verticalAlign: 'middle',
                }}
              >
                DR.
              </span>
              PABLO MURILLO
            </div>
          </div>
        </header>

        <form
          onSubmit={handleSubmit}
          style={{
            maxWidth: '460px',
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '14px',
            padding: '28px',
            boxShadow: '0 8px 24px rgba(14, 132, 141, 0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '2px',
                color: '#0e848d',
              }}
            >
              ACCESO A CLÍNICA
            </div>
            <h1
              style={{
                margin: '6px 0 12px',
                fontSize: '24px',
                fontWeight: 700,
                color: '#111827',
              }}
            >
              Iniciar sesión
            </h1>
            <div style={{ height: '1px', backgroundColor: '#e5e7eb' }} />
          </div>

          <label
            htmlFor="usuario-select"
            style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}
          >
            Usuario o profesional
            <select
              id="usuario-select"
              name="usuario"
              value={cuenta?.id || ''}
              onChange={(e) => handleCuentaChange(e.target.value)}
              style={{
                width: '100%',
                height: '42px',
                marginTop: '6px',
                padding: '0 12px',
                fontSize: '14px',
                color: '#1f2937',
                backgroundColor: '#ffffff',
                border: '1px solid #9ca3af',
                borderRadius: '8px',
              }}
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.rol === 'GESTOR' ? 'Gestor' : c.especialidadOrCargo})
                </option>
              ))}
            </select>
          </label>

          <label
            htmlFor="password-input"
            style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}
          >
            Contraseña
            <input
              id="password-input"
              name="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorPass) setErrorPass(null);
              }}
              placeholder={
                passRequerida
                  ? 'Introduce tu contraseña'
                  : 'Introduce tu contraseña (opcional)'
              }
              autoComplete="current-password"
              style={{
                width: '100%',
                height: '42px',
                marginTop: '6px',
                padding: '0 12px',
                fontSize: '14px',
                color: '#1f2937',
                backgroundColor: '#ffffff',
                border: `1px solid ${errorPass ? '#dc2626' : '#cbd5e1'}`,
                borderRadius: '8px',
              }}
            />
          </label>

          {errorPass && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              {errorPass}
            </div>
          )}

          <div
            style={{
              backgroundColor: '#eef7f9',
              border: '1px solid #cde2e7',
              borderRadius: '8px',
              padding: '12px 14px',
              fontSize: '13px',
              color: '#5b6b73',
            }}
          >
            {cuenta?.rol === 'GESTOR'
              ? 'Acceso gestor: todas las clínicas y apartados habilitados.'
              : `Acceso profesional (${cuenta?.especialidadOrCargo || ''}): apartados asignados habilitados.`}
          </div>

          <button
            type="submit"
            disabled={entrando || !cuenta}
            style={{
              width: '100%',
              height: '44px',
              marginTop: '4px',
              fontSize: '14px',
              fontWeight: 700,
              color: '#ffffff',
              backgroundColor: '#0a7e86',
              border: 'none',
              borderRadius: '8px',
              cursor: entrando ? 'wait' : 'pointer',
            }}
          >
            {entrando ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
