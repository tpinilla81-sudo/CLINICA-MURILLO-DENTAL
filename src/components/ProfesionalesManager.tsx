'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
} from './ClinicasManager';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
} from './LoginPortal';

const TODAS_SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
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

export function ProfesionalesManager() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);

  const [nombre, setNombre] = useState('');
  const [especialidad, setEspecialidad] = useState('');
  const [rol, setRol] = useState<'PROFESIONAL' | 'GESTOR'>('PROFESIONAL');
  const [clinicasSel, setClinicasSel] = useState<string[]>([
    CLINICAS_INICIALES[0].id,
  ]);
  const [seccionesSel, setSeccionesSel] = useState<SeccionIndice[]>([
    'agenda',
    'pacientes',
  ]);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargarDatos = useCallback(() => {
    try {
      const rawCl =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      if (rawCl) {
        const parsedCl = JSON.parse(rawCl);
        if (Array.isArray(parsedCl) && parsedCl.length > 0) {
          setClinicas(parsedCl);
        }
      }

      const rawCu = localStorage.getItem(STORAGE_CUENTAS_KEY);
      if (rawCu) {
        const parsedCu = JSON.parse(rawCu);
        if (Array.isArray(parsedCu) && parsedCu.length > 0) {
          setCuentas(parsedCu);
          return;
        }
      }
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(CUENTAS_INICIALES));
      setCuentas(CUENTAS_INICIALES);
    } catch {}
  }, []);

  useEffect(() => {
    cargarDatos();
    window.addEventListener('storage', cargarDatos);
    window.addEventListener('murillo-clinica-changed', cargarDatos);
    window.addEventListener('murillo-sesion-changed', cargarDatos);
    return () => {
      window.removeEventListener('storage', cargarDatos);
      window.removeEventListener('murillo-clinica-changed', cargarDatos);
      window.removeEventListener('murillo-sesion-changed', cargarDatos);
    };
  }, [cargarDatos]);

  function guardarCuentas(siguiente: CuentaAcceso[], msg: string) {
    setCuentas(siguiente);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(siguiente));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
    setAviso(msg);
  }

  function toggleClinica(id: string) {
    setClinicasSel((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSeccion(sec: SeccionIndice) {
    setSeccionesSel((prev) =>
      prev.includes(sec) ? prev.filter((item) => item !== sec) : [...prev, sec]
    );
  }

  function handleAltaProfesional(e: React.FormEvent) {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) return;

    const nuevoId = `cuenta-${nombreLimpio
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;

    const nuevaCuenta: CuentaAcceso = {
      id: nuevoId,
      nombre: nombreLimpio,
      rol,
      especialidadOrCargo:
        especialidad.trim() ||
        (rol === 'GESTOR' ? 'Gestión y Administración' : 'Odontología General'),
      password: '',
      clinicasPermitidas: rol === 'GESTOR' ? [] : clinicasSel,
      seccionesPermitidas:
        rol === 'GESTOR'
          ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
          : seccionesSel.length > 0
            ? seccionesSel
            : ['agenda', 'pacientes'],
    };

    guardarCuentas(
      [...cuentas, nuevaCuenta],
      `Alta realizada: ${nuevaCuenta.nombre} ya aparece en el selector de acceso.`
    );

    setNombre('');
    setEspecialidad('');
  }

  function handleEliminarCuenta(id: string) {
    if (id === 'cuenta-gestor') return;
    const filtradas = cuentas.filter((c) => c.id !== id);
    guardarCuentas(filtradas, 'Cuenta eliminada.');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <div
          style={{
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '2px',
            color: BRAND.primary,
          }}
        >
          EQUIPO MÉDICO Y PERMISOS
        </div>
        <h2 style={{ margin: '2px 0 0', fontSize: '20px', fontWeight: 600, color: BRAND.ink }}>
          Profesionales ({cuentas.length})
        </h2>
      </div>

      {aviso && (
        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            color: BRAND.primaryDark,
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          {aviso}
        </div>
      )}

      <form
        onSubmit={handleAltaProfesional}
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ fontSize: '14px', fontWeight: 600, color: BRAND.ink }}>
          Dar de alta nuevo profesional
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '12px',
          }}
        >
          <label htmlFor="prof-nombre" style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}>
            Nombre y apellidos *
            <input
              id="prof-nombre"
              name="nombre"
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Dra. Lucía Pérez"
              style={{
                width: '100%',
                height: '36px',
                marginTop: '4px',
                padding: '0 10px',
                fontSize: '13px',
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
              }}
            />
          </label>

          <label htmlFor="prof-especialidad" style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}>
            Especialidad o cargo
            <input
              id="prof-especialidad"
              name="especialidad"
              type="text"
              value={especialidad}
              onChange={(e) => setEspecialidad(e.target.value)}
              placeholder="Ej. Endodoncia y Estética"
              style={{
                width: '100%',
                height: '36px',
                marginTop: '4px',
                padding: '0 10px',
                fontSize: '13px',
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
              }}
            />
          </label>

          <label htmlFor="prof-rol" style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}>
            Rol
            <select
              id="prof-rol"
              name="rol"
              value={rol}
              onChange={(e) =>
                setRol(e.target.value === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL')
              }
              style={{
                width: '100%',
                height: '36px',
                marginTop: '4px',
                padding: '0 10px',
                fontSize: '13px',
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
              }}
            >
              <option value="PROFESIONAL">Profesional</option>
              <option value="GESTOR">Gestor</option>
            </select>
          </label>
        </div>

        {rol === 'PROFESIONAL' && (
          <>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink, marginBottom: '6px' }}>
                Clínicas asignadas
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {clinicas.map((cl) => {
                  const marcada = clinicasSel.includes(cl.id);
                  return (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() => toggleClinica(cl.id)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        backgroundColor: marcada ? BRAND.softBg : BRAND.panelBg,
                        color: marcada ? BRAND.primaryDark : BRAND.muted,
                        border: `1px solid ${marcada ? BRAND.primary : BRAND.border}`,
                      }}
                    >
                      {marcada ? '✓ ' : '+ '}
                      {cl.nombre}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink, marginBottom: '6px' }}>
                Apartados habilitados
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {TODAS_SECCIONES.map((sec) => {
                  const activa = seccionesSel.includes(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => toggleSeccion(sec.id)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        backgroundColor: activa ? BRAND.softBg : BRAND.panelBg,
                        color: activa ? BRAND.primaryDark : BRAND.muted,
                        border: `1px solid ${activa ? BRAND.primary : BRAND.border}`,
                      }}
                    >
                      {activa ? '✓ ' : '+ '}
                      {sec.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div>
          <button
            type="submit"
            style={{
              height: '38px',
              padding: '0 18px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Dar de alta profesional
          </button>
        </div>
      </form>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: '12px',
        }}
      >
        {cuentas.map((c) => (
          <div
            key={c.id}
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '10px',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: BRAND.softBg,
                  color: BRAND.primaryDark,
                }}
              >
                {c.rol}
              </span>
              {c.id !== 'cuenta-gestor' && (
                <button
                  type="button"
                  onClick={() => handleEliminarCuenta(c.id)}
                  style={{
                    fontSize: '11px',
                    color: '#b91c1c',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  Eliminar
                </button>
              )}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: BRAND.ink }}>{c.nombre}</div>
            <div style={{ fontSize: '12px', color: BRAND.muted }}>{c.especialidadOrCargo}</div>
            <div style={{ fontSize: '11px', color: BRAND.muted }}>
              Secciones: {c.seccionesPermitidas.join(', ')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ProfesionalesManager;
