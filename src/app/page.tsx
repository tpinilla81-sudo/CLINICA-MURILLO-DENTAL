'use client';

import React, { useState } from 'react';

interface CuentaRapida {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  etiqueta: string;
  destino: string;
  secciones: string[];
}

const CUENTAS_RAPIDAS: CuentaRapida[] = [
  {
    id: 'cuenta-gestor',
    nombre: 'Gestor General',
    rol: 'GESTOR',
    etiqueta: 'Gestor',
    destino: '/gestor',
    secciones: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'cuenta-pablo',
    nombre: 'Dr. Pablo Murillo',
    rol: 'PROFESIONAL',
    etiqueta: 'Implantología y Cirugía',
    destino: '/inicio-profesional',
    secciones: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-diego',
    nombre: 'Dr. Diego',
    rol: 'PROFESIONAL',
    etiqueta: 'Ortodoncia e Invisalign',
    destino: '/inicio-profesional',
    secciones: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-patricia',
    nombre: 'Dra. Patricia',
    rol: 'PROFESIONAL',
    etiqueta: 'Odontología Conservadora y Estética',
    destino: '/inicio-profesional',
    secciones: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
  },
];

export default function HomePage() {
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_RAPIDAS[0].id);
  const [password, setPassword] = useState<string>('');
  const [entrando, setEntrando] = useState<boolean>(false);

  const cuenta =
    CUENTAS_RAPIDAS.find((c) => c.id === cuentaId) || CUENTAS_RAPIDAS[0];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true);

    try {
      const clinicaGuardada =
        localStorage.getItem('murillo_clinica_activa_v1') ||
        localStorage.getItem('murillo_clinica_activa') ||
        'clinica-1';

      const payload = JSON.stringify({
        cuentaId: cuenta.id,
        usuarioId: cuenta.id,
        nombre: cuenta.nombre,
        rol: cuenta.rol,
        clinicaId: clinicaGuardada,
        secciones: cuenta.secciones,
        seccionesPermitidas: cuenta.secciones,
      });

      localStorage.setItem('murillo_sesion_activa_v1', payload);
      localStorage.setItem('murillo_sesion_activa', payload);
      localStorage.setItem('murillo_clinica_activa_v1', clinicaGuardada);
      window.dispatchEvent(new Event('murillo-sesion-changed'));
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}

    window.location.assign(cuenta.destino);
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
              value={cuentaId}
              onChange={(e) => setCuentaId(e.target.value)}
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
              {CUENTAS_RAPIDAS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.etiqueta})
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
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Introduce tu contraseña (opcional)"
              autoComplete="current-password"
              style={{
                width: '100%',
                height: '42px',
                marginTop: '6px',
                padding: '0 12px',
                fontSize: '14px',
                color: '#1f2937',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
              }}
            />
          </label>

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
            {cuenta.rol === 'GESTOR'
              ? 'Acceso gestor: todas las clínicas y apartados habilitados.'
              : `Acceso profesional (${cuenta.etiqueta}): apartados asignados habilitados.`}
          </div>

          <button
            type="submit"
            disabled={entrando}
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
