'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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

interface SesionActiva {
  cuentaId: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  nombre: string;
  clinicaId: string;
}

const RUTA_A_SECCION: Record<string, SeccionIndice> = {
  '/agenda': 'agenda',
  '/pacientes': 'pacientes',
  '/presupuestos': 'presupuestos',
  '/operativa': 'operativa',
  '/clinicas': 'clinicas',
};

const SECCION_A_RUTA: Record<SeccionIndice, { href: string; label: string }> = {
  agenda: { href: '/agenda', label: 'Agenda' },
  pacientes: { href: '/pacientes', label: 'Pacientes' },
  presupuestos: { href: '/presupuestos', label: 'Presupuestos' },
  operativa: { href: '/operativa', label: 'Operativa' },
  clinicas: { href: '/clinicas', label: 'Clínicas' },
};

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  surface: '#ffffff',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
};

export function GuardiaPermisos({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [sesion, setSesion] = useState<SesionActiva>({
    cuentaId: CUENTAS_INICIALES[0].id,
    rol: CUENTAS_INICIALES[0].rol,
    nombre: CUENTAS_INICIALES[0].nombre,
    clinicaId: CLINICAS_INICIALES[0].id,
  });
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(CLINICAS_INICIALES[0].id);
  const [avisoClinica, setAvisoClinica] = useState<string | null>(null);

  useEffect(() => {
    const syncEstado = () => {
      try {
        const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
        const listCli: ClinicaItem[] = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
        const validCli = Array.isArray(listCli) && listCli.length ? listCli : CLINICAS_INICIALES;
        setClinicas(validCli);

        const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
        const listCta: CuentaAcceso[] = rawCta ? JSON.parse(rawCta) : CUENTAS_INICIALES;
        const validCta = Array.isArray(listCta) && listCta.length ? listCta : CUENTAS_INICIALES;
        setCuentas(validCta);

        let currentSes: SesionActiva = {
          cuentaId: validCta[0].id,
          rol: validCta[0].rol,
          nombre: validCta[0].nombre,
          clinicaId: validCli[0].id,
        };

        const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
        if (rawSes) {
          const parsed = JSON.parse(rawSes);
          const found = validCta.find((c) => c.id === parsed.cuentaId) || validCta[0];
          currentSes = {
            cuentaId: found.id,
            rol: found.rol,
            nombre: parsed.nombre || found.nombre,
            clinicaId: parsed.clinicaId || validCli[0].id,
          };
        }
        setSesion(currentSes);

        const savedCli =
          localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) || currentSes.clinicaId;
        setClinicaActivaId(savedCli);
      } catch {}
    };

    syncEstado();
    window.addEventListener('storage', syncEstado);
    window.addEventListener('murillo-clinica-changed', syncEstado);
    window.addEventListener('murillo-sesion-changed', syncEstado);
    return () => {
      window.removeEventListener('storage', syncEstado);
      window.removeEventListener('murillo-clinica-changed', syncEstado);
      window.removeEventListener('murillo-sesion-changed', syncEstado);
    };
  }, []);

  const cuentaActual = useMemo(
    () => cuentas.find((c) => c.id === sesion.cuentaId) || cuentas[0],
    [cuentas, sesion.cuentaId]
  );

  const clinicasPermitidas = useMemo(() => {
    if (!cuentaActual || cuentaActual.rol === 'GESTOR') return clinicas;
    return clinicas.filter((cl) => cuentaActual.clinicasPermitidas.includes(cl.id));
  }, [clinicas, cuentaActual]);

  // Si es profesional y la clínica activa no está entre sus clínicas permitidas, vuelve a su clínica permitida
  useEffect(() => {
    if (pathname === '/') return;
    if (!cuentaActual || cuentaActual.rol === 'GESTOR') {
      setAvisoClinica(null);
      return;
    }

    const tieneClinica = clinicasPermitidas.some((cl) => cl.id === clinicaActivaId);
    if (!tieneClinica && clinicasPermitidas.length > 0) {
      const fallback = clinicasPermitidas[0];
      setClinicaActivaId(fallback.id);
      try {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, fallback.id);
        const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
        if (rawSes) {
          const parsed = JSON.parse(rawSes);
          localStorage.setItem(
            STORAGE_SESION_ACTIVA_KEY,
            JSON.stringify({ ...parsed, clinicaId: fallback.id })
          );
        }
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      } catch {}
      setAvisoClinica(
        `No tenías permiso en la clínica anterior; has vuelto a tu clínica permitida: ${fallback.nombre}.`
      );
    } else if (!tieneClinica && clinicasPermitidas.length === 0) {
      setAvisoClinica('Este profesional no tiene clínicas asignadas actualmente.');
    }
  }, [pathname, cuentaActual, clinicasPermitidas, clinicaActivaId]);

  if (pathname === '/') {
    return <>{children}</>;
  }

  const seccionActual = Object.entries(RUTA_A_SECCION).find(
    ([ruta]) => pathname === ruta || pathname.startsWith(`${ruta}/`)
  )?.[1];

  const seccionPermitida =
    !cuentaActual ||
    cuentaActual.rol === 'GESTOR' ||
    !seccionActual ||
    cuentaActual.seccionesPermitidas.includes(seccionActual);

  const primeraRutaPermitida =
    cuentaActual?.seccionesPermitidas
      .map((s) => SECCION_A_RUTA[s]?.href)
      .find(Boolean) || '/';

  if (!seccionPermitida) {
    return (
      <div
        style={{
          maxWidth: '640px',
          margin: '28px auto',
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div
          style={{
            fontSize: '10px',
            fontWeight: 600,
            letterSpacing: '2px',
            textTransform: 'uppercase',
            color: '#b91c1c',
          }}
        >
          ACCESO RESTRINGIDO POR PERMISOS
        </div>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 500, color: BRAND.ink }}>
          No tienes permiso para entrar a esta sección
        </h1>
        <p style={{ margin: 0, fontSize: '12px', color: BRAND.muted, lineHeight: 1.5 }}>
          La cuenta <strong>{cuentaActual?.nombre}</strong> no tiene habilitado el apartado{' '}
          <strong>{seccionActual ? SECCION_A_RUTA[seccionActual]?.label : pathname}</strong>. El gestor puede activar este espacio desde la entrada principal.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
          <button
            type="button"
            onClick={() => router.push(primeraRutaPermitida)}
            style={{
              height: '36px',
              padding: '0 16px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Ir a mi sección permitida →
          </button>

          <Link
            href="/"
            style={{
              height: '36px',
              padding: '0 14px',
              fontSize: '12px',
              fontWeight: 500,
              color: BRAND.primaryDark,
              backgroundColor: BRAND.softBg,
              border: `1px solid ${BRAND.soft}`,
              borderRadius: '6px',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            Volver a Entrada Principal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {avisoClinica && (
        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            color: BRAND.primaryDark,
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 500,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <span>{avisoClinica}</span>
          <button
            type="button"
            onClick={() => setAvisoClinica(null)}
            style={{
              border: 'none',
              background: 'transparent',
              color: BRAND.primaryDark,
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Entendido
          </button>
        </div>
      )}
      {children}
    </div>
  );
}
