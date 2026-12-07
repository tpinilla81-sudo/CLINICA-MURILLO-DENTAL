'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from './ClinicasManager';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from './LoginPortal';

const META_SECCIONES: Record<SeccionIndice, { href: string; titulo: string; desc: string }> = {
  agenda: {
    href: '/agenda',
    titulo: 'Agenda de Citas',
    desc: 'Consulta y gestión de citas de tu clínica asignada.',
  },
  pacientes: {
    href: '/pacientes',
    titulo: 'Pacientes',
    desc: 'Ficha y seguimiento de pacientes de la clínica.',
  },
  presupuestos: {
    href: '/presupuestos',
    titulo: 'Presupuestos',
    desc: 'Revisión y gestión de presupuestos odontológicos.',
  },
  operativa: {
    href: '/operativa',
    titulo: 'Operativa',
    desc: 'Tareas operativas y control diario de consulta.',
  },
  clinicas: {
    href: '/clinicas',
    titulo: 'Datos de Clínica',
    desc: 'Información de sede, despachos y equipo.',
  },
};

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

export function InicioProfesional() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuenta, setCuenta] = useState<CuentaAcceso>(CUENTAS_INICIALES[1]);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(CLINICAS_INICIALES[0].id);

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

      const rawSession = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      let activeCuenta = listCuentas.find((c) => c.rol === 'PROFESIONAL') || CUENTAS_INICIALES[1];
      let activeCli = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) || validClinicas[0].id;

      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        const found = listCuentas.find((c) => c.id === parsed.cuentaId);
        if (found) activeCuenta = found;
        if (parsed.clinicaId) activeCli = parsed.clinicaId;
      }

      setCuenta(activeCuenta);
      setClinicaActivaId(activeCli);
    } catch {}
  }, []);

  const clinicasPermitidas =
    cuenta.rol === 'GESTOR'
      ? clinicas
      : clinicas.filter((c) => cuenta.clinicasPermitidas.includes(c.id));

  const clinicaActual =
    clinicasPermitidas.find((c) => c.id === clinicaActivaId) || clinicasPermitidas[0];

  function cambiarClinica(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      const rawSession = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (rawSession) {
        const s = JSON.parse(rawSession);
        localStorage.setItem(STORAGE_SESION_ACTIVA_KEY, JSON.stringify({ ...s, clinicaId: id }));
      }
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '18px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', color: BRAND.primary }}>
            PÁGINA INICIAL · ACCESO AUTORIZADO
          </div>
          <h1 style={{ margin: '3px 0 0', fontSize: '20px', fontWeight: 500, color: BRAND.ink }}>
            Bienvenido/a, {cuenta.nombre}
          </h1>
          <p style={{ margin: '3px 0 0', fontSize: '12px', color: BRAND.muted }}>
            {cuenta.especialidadOrCargo} · Solo verás los espacios del índice permitidos para tu perfil.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <select
            aria-label="Clínica permitida"
            value={clinicaActual?.id || ''}
            onChange={(e) => cambiarClinica(e.target.value)}
            style={{
              height: '34px',
              padding: '0 10px',
              fontSize: '12px',
              fontWeight: 500,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
              backgroundColor: BRAND.softBg,
            }}
          >
            {clinicasPermitidas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>

          <Link
            href="/login"
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 500,
              backgroundColor: BRAND.panelBg,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          >
            Cambiar usuario
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
        {cuenta.seccionesPermitidas.map((sec) => {
          const info = META_SECCIONES[sec];
          if (!info) return null;
          return (
            <Link
              key={sec}
              href={info.href}
              style={{
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.border}`,
                borderRadius: '8px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: BRAND.primary }}>
                  {info.titulo}
                </div>
                <div style={{ fontSize: '12px', color: BRAND.muted, marginTop: '4px' }}>
                  {info.desc}
                </div>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.primaryDark }}>
                Entrar en {info.titulo} →
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
