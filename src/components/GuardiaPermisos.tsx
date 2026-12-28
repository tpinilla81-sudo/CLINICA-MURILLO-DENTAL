'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSesion } from '@/hooks/useSesion';

/**
 * Guardia visual de permisos por sección. El control REAL de acceso está en
 * servidor (middleware + autorizarPeticionApi); esta guardia solo mejora la
 * experiencia evitando pintar secciones sin permiso. La versión anterior leía
 * la sesión de localStorage y, además, tenía un bug por el que un GESTOR solo
 * podía entrar en la sección «clinicas».
 */

const RUTA_A_SECCION: Record<string, string> = {
  '/agenda': 'agenda',
  '/pacientes': 'pacientes',
  '/presupuestos': 'presupuestos',
  '/operativa': 'operativa',
  '/clinicas': 'clinicas',
  '/profesionales': 'clinicas',
  '/gestor': 'clinicas',
  '/catalogo': 'catalogo',
  '/inventario': 'inventario',
  '/facturacion': 'facturacion',
  '/proceso': 'proceso',
  '/consentimientos': 'consentimientos',
  '/inicio-profesional': 'agenda',
};

const SECCION_A_RUTA: Record<string, { href: string; label: string }> = {
  agenda: { href: '/agenda', label: 'Agenda' },
  pacientes: { href: '/pacientes', label: 'Pacientes' },
  presupuestos: { href: '/presupuestos', label: 'Presupuestos' },
  operativa: { href: '/operativa', label: 'Operativa' },
  clinicas: { href: '/gestor?tab=clinicas', label: 'Clínicas' },
  catalogo: { href: '/catalogo', label: 'Catálogo' },
  inventario: { href: '/inventario', label: 'Inventario' },
  facturacion: { href: '/facturacion', label: 'Facturación' },
  proceso: { href: '/proceso', label: 'Proceso' },
  consentimientos: { href: '/consentimientos', label: 'Consentimientos' },
};

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  surface: '#ffffff',
  border: '#d6e3e7',
  ink: '#1f2937',
  muted: '#6b7280',
};

export function GuardiaPermisos({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { sesion, estado } = useSesion();

  if (pathname === '/' || estado === 'cargando') {
    return <>{children}</>;
  }

  if (!sesion) {
    return <>{children}</>;
  }

  const seccionActual = Object.entries(RUTA_A_SECCION).find(
    ([ruta]) => pathname === ruta || pathname.startsWith(`${ruta}/`)
  )?.[1];

  const esGestor = sesion.rol === 'GESTOR';
  const seccionPermitida =
    !seccionActual ||
    (esGestor
      ? true
      : (seccionActual !== 'clinicas' &&
          sesion.seccionesPermitidas.includes(seccionActual)) ||
        (seccionActual === 'clinicas' && esGestor));

  if (!seccionPermitida) {
    const primeraRutaPermitida =
      sesion.seccionesPermitidas
        .filter((s) => s !== 'clinicas')
        .map((s) => SECCION_A_RUTA[s]?.href)
        .find(Boolean) || '/';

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
          La cuenta <strong>{sesion.nombre}</strong> no tiene habilitado este apartado.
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
            Ir a mi espacio permitido →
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

  return <>{children}</>;
}
