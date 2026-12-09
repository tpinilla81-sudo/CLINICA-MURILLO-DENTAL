'use client';

import React, { useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CUENTAS_KEY,
} from '@/lib/datosClinica';

const TODAS_SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
];

function leerClinicas(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_INICIALES;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CLINICAS_INICIALES;
}

function leerCuentas(): CuentaAcceso[] {
  if (typeof window === 'undefined') return CUENTAS_INICIALES;
  try {
    const raw = localStorage.getItem(STORAGE_CUENTAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CUENTAS_INICIALES;
}

function guardarCuentas(lista: CuentaAcceso[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(lista));
    window.dispatchEvent(new Event('murillo-sesion-changed'));
  } catch {}
}

export function SeccionProfesionalesGestor() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => leerClinicas());
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(() => leerCuentas());
  const [nombre, setNombre] = useState('');
  const [especialidad, setEspecialidad] = useState('Odontología General');
  const [password, setPassword] = useState('');
  const [clinicaAsignada, setClinicaAsignada] = useState<string>(
    () => leerClinicas()[0]?.id || 'clinica-1'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      setClinicas(leerClinicas());
      setCuentas(leerCuentas());
    };
    window.addEventListener('storage', sync);
    window.addEventListener('murillo-clinica-changed', sync);
    window.addEventListener('murillo-sesion-changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('murillo-clinica-changed', sync);
      window.removeEventListener('murillo-sesion-changed', sync);
    };
  }, []);

  function handleCrearProfesional(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const nueva: CuentaAcceso = {
      id: `prof-${Date.now()}`,
      nombre: nombre.trim(),
      rol: 'PROFESIONAL',
      especialidadOrCargo: especialidad.trim() || 'Profesional',
      password: password.trim() || undefined,
      clinicasPermitidas: [clinicaAsignada],
      seccionesPermitidas: ['agenda', 'pacientes'],
    };
    const next = [...cuentas, nueva];
    setCuentas(next);
    guardarCuentas(next);
    setNombre('');
    setPassword('');
  }

  function toggleSeccionCuenta(cuentaId: string, sec: SeccionIndice) {
    const next = cuentas.map((c) => {
      if (c.id !== cuentaId) return c;
      const actual = Array.isArray(c.seccionesPermitidas) ? c.seccionesPermitidas : [];
      const existe = actual.includes(sec);
      const updated = existe ? actual.filter((item) => item !== sec) : [...actual, sec];
      return { ...c, seccionesPermitidas: updated };
    });
    setCuentas(next);
    guardarCuentas(next);
  }

  function toggleClinicaCuenta(cuentaId: string, cliId: string) {
    const next = cuentas.map((c) => {
      if (c.id !== cuentaId) return c;
      const actual = Array.isArray(c.clinicasPermitidas) ? c.clinicasPermitidas : [];
      const existe = actual.includes(cliId);
      const updated = existe ? actual.filter((item) => item !== cliId) : [...actual, cliId];
      return { ...c, clinicasPermitidas: updated };
    });
    setCuentas(next);
    guardarCuentas(next);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#0e848d', letterSpacing: '1.5px' }}>
          SECCIÓN PROFESIONALES · EQUIPO, CLÍNICAS Y PERMISOS
        </div>
        <div style={{ fontSize: '13px', color: '#475569' }}>
          Alta de profesionales y asignación de clínicas y secciones permitidas.
        </div>
      </div>

      <form
        onSubmit={handleCrearProfesional}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: '8px',
        }}
      >
        <input
          placeholder="Nombre profesional *"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          placeholder="Especialidad o cargo"
          value={especialidad}
          onChange={(e) => setEspecialidad(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <select
          value={clinicaAsignada}
          onChange={(e) => setClinicaAsignada(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        >
          {clinicas.map((cl) => (
            <option key={cl.id} value={cl.id}>
              {cl.nombre}
            </option>
          ))}
        </select>
        <input
          type="password"
          placeholder="Contraseña (opcional)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <button
          type="submit"
          style={{
            padding: '9px 12px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: '#0e848d',
            color: '#ffffff',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          + Añadir profesional
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '12px' }}>
        {cuentas.map((cta) => {
          const secs = Array.isArray(cta.seccionesPermitidas) ? cta.seccionesPermitidas : [];
          const clis = Array.isArray(cta.clinicasPermitidas) ? cta.clinicasPermitidas : [];
          return (
            <div
              key={cta.id}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #d6e3e7',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div>
                <strong>{cta.nombre}</strong>{' '}
                <span style={{ fontSize: '12px', color: '#475569' }}>
                  ({cta.rol === 'GESTOR' ? 'Gestor' : cta.especialidadOrCargo})
                </span>
              </div>

              <div style={{ fontSize: '12px', fontWeight: 700 }}>Clínicas asignadas:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {clinicas.map((cl) => {
                  const activa = clis.includes(cl.id);
                  return (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() => toggleClinicaCuenta(cta.id, cl.id)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: activa ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
                        backgroundColor: activa ? '#eef7f9' : '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {cl.nombre}
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: '12px', fontWeight: 700 }}>Secciones habilitadas:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {TODAS_SECCIONES.map((s) => {
                  const habilitada = secs.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSeccionCuenta(cta.id, s.id)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: habilitada ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                        backgroundColor: habilitada ? '#e0f2fe' : '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SeccionProfesionalesGestor;
