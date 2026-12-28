'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSesion } from '@/hooks/useSesion';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';

/**
 * Navegación lateral. Misma estética que siempre, pero la sesión y las
 * clínicas ahora salen del servidor (cookie verificada + /api/clinicas) en
 * lugar del localStorage editable. «Cambiar usuario / Salir» cierra sesión de
 * verdad (POST /api/auth/logout) en lugar de dejar la cookie viva.
 */

const SECCION_LINKS_PROFESIONAL: {
  seccion: string;
  href: string;
  label: string;
  tag: string | null;
}[] = [
  { seccion: 'agenda', href: '/agenda', label: 'Agenda', tag: 'Citas' },
  { seccion: 'pacientes', href: '/pacientes', label: 'Pacientes', tag: null },
  { seccion: 'presupuestos', href: '/presupuestos', label: 'Presupuestos', tag: null },
  { seccion: 'proceso', href: '/proceso', label: 'Proceso', tag: 'Tratamiento' },
  { seccion: 'catalogo', href: '/catalogo', label: 'Catálogo', tag: null },
  { seccion: 'facturacion', href: '/facturacion', label: 'Facturación', tag: null },
  { seccion: 'inventario', href: '/inventario', label: 'Inventario', tag: null },
  { seccion: 'operativa', href: '/operativa', label: 'Operativa', tag: null },
  { seccion: 'consentimientos', href: '/consentimientos', label: 'Consentimientos', tag: 'BD' },
];

// El gestor ve TODAS las secciones de la app: las 5 de administración
// (pestañas del panel /gestor) + las operativas que usan los profesionales
// (mismo orden que SECCION_LINKS_PROFESIONAL). Así lo promete además la
// ficha de Profesionales («Rol gestor: acceso siempre a TODAS las secciones»)
// y lo permite el servidor (autorizarPeticionApi deja pasar a GESTOR en
// cualquier sección).
const GESTOR_NAV_LINKS: {
  href: string;
  tab?: 'clinicas' | 'profesionales' | 'calendario' | 'plantillas' | 'auditoria';
  label: string;
  tag: string | null;
}[] = [
  { href: '/gestor?tab=clinicas', tab: 'clinicas', label: 'Clínicas', tag: null },
  {
    href: '/gestor?tab=profesionales',
    tab: 'profesionales',
    label: 'Profesionales',
    tag: null,
  },
  { href: '/gestor?tab=calendario', tab: 'calendario', label: 'Calendario', tag: 'Festivos' },
  {
    href: '/gestor?tab=plantillas',
    tab: 'plantillas',
    label: 'Plantillas de firma',
    tag: 'Tablet',
  },
  { href: '/consentimientos', label: 'Consentimientos', tag: 'BD empresa' },
  {
    href: '/gestor?tab=auditoria',
    tab: 'auditoria',
    label: 'Auditoría',
    tag: 'RGPD',
  },
  { href: '/agenda', label: 'Agenda', tag: 'Citas' },
  { href: '/pacientes', label: 'Pacientes', tag: null },
  { href: '/presupuestos', label: 'Presupuestos', tag: null },
  { href: '/proceso', label: 'Proceso', tag: 'Tratamiento' },
  { href: '/catalogo', label: 'Catálogo', tag: 'Tratamientos' },
  { href: '/facturacion', label: 'Facturación', tag: null },
  { href: '/inventario', label: 'Inventario', tag: null },
  { href: '/operativa', label: 'Operativa', tag: null },
];

export function SidebarNav() {
  const pathname = usePathname();
  const { sesion } = useSesion();
  const { clinicas, clinicaActivaId, seleccionarClinica } = useClinicaActiva();

  const [collapsed, setCollapsed] = useState(false);
  const [tabActual, setTabActual] = useState<
    'clinicas' | 'profesionales' | 'calendario' | 'plantillas' | 'auditoria'
  >('clinicas');

  useEffect(() => {
    const leerTab = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        setTabActual(
          tab === 'profesionales'
            ? 'profesionales'
            : tab === 'calendario'
              ? 'calendario'
              : tab === 'plantillas'
                ? 'plantillas'
                : tab === 'auditoria'
                  ? 'auditoria'
                  : 'clinicas'
        );
      } catch {
        setTabActual('clinicas');
      }
    };

    leerTab();
    window.addEventListener('popstate', leerTab);
    window.addEventListener('murillo-gestor-vista-changed', leerTab);
    return () => {
      window.removeEventListener('popstate', leerTab);
      window.removeEventListener('murillo-gestor-vista-changed', leerTab);
    };
  }, [pathname]);

  const esGestor = sesion?.rol === 'GESTOR';

  const clinicasVisibles = useMemo(() => {
    if (!sesion) return clinicas;
    if (esGestor) return clinicas;
    return clinicas.filter((c) => sesion.clinicasPermitidas.includes(c.id));
  }, [clinicas, sesion, esGestor]);

  async function cerrarSesion() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // La cookie caducará en el servidor o el middleware redirigirá.
    }
    window.location.assign('/');
  }

  function seleccionarTabGestor(
    tab: 'clinicas' | 'profesionales' | 'calendario' | 'plantillas' | 'auditoria'
  ) {
    setTabActual(tab);
    try {
      const url = new URL(window.location.href);
      url.pathname = '/gestor';
      url.searchParams.set('tab', tab);
      window.history.pushState({}, '', url.toString());
      window.dispatchEvent(new Event('murillo-gestor-vista-changed'));
    } catch {
      // navegación por URL seguirá funcionando
    }
  }

  // El kiosco de firma (/tablet-firma) es una pantalla de paciente: nunca
  // muestra menús ni navegación, AUNQUE el navegador tenga una sesión de
  // gestor/profesional abierta (p. ej. si alguien la dejó iniciada).
  if (pathname === '/' || pathname?.startsWith('/tablet-firma') || !sesion) {
    return null;
  }

  const profesionalLinks = SECCION_LINKS_PROFESIONAL.filter((sec) =>
    sesion.seccionesPermitidas.includes(sec.seccion)
  );

  return (
    <aside className={collapsed ? 'sidebar is-collapsed' : 'sidebar'}>
      <div>
        <div className="sidebar-top">
          <Link href={esGestor ? '/gestor' : '/inicio-profesional'} className="sidebar-brand" title="Panel principal">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 420 96"
              role="img"
              aria-label="Clínica Dental Dr. Pablo Murillo"
              style={{
                width: collapsed ? '38px' : '100%',
                maxWidth: collapsed ? '38px' : '185px',
                height: 'auto',
                display: 'block',
                flexShrink: 0,
              }}
            >
              <path
                d="M14 42 C14 18, 34 9, 48 24 C53 29, 55 31, 61 27 C79 15, 108 15, 114 38 C117 50, 114 68, 109 80 C107 84, 103 83, 104 78 C107 64, 108 46, 104 37 C99 28, 82 30, 68 41 C61 46, 54 48, 49 48 C47 48, 47 45, 51 43 C54 41, 54 39, 50 37 C43 33, 38 25, 34 25 C28 25, 25 42, 28 62 C30 74, 34 84, 36 90 C37 93, 33 94, 30 90 C20 75, 14 58, 14 42 Z"
                fill="#bddbe2"
              />
              {!collapsed && (
                <>
                  <text
                    x="132"
                    y="41"
                    fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
                    fontSize="20"
                    fontWeight="400"
                    letterSpacing="4.2"
                    fill="#6b7280"
                  >
                    CLÍNICA DENTAL
                  </text>
                  <text
                    x="132"
                    y="78"
                    fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
                    fontSize="13"
                    fontWeight="500"
                    letterSpacing="1"
                    fill="#0e848d"
                  >
                    DR.
                  </text>
                  <text
                    x="161"
                    y="79"
                    fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
                    fontSize="31"
                    fontWeight="500"
                    letterSpacing="1.6"
                    fill="#0e848d"
                  >
                    PABLO MURILLO
                  </text>
                </>
              )}
            </svg>
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="sidebar-toggle"
            aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            title={collapsed ? 'Expandir menú' : 'Contraer menú'}
          >
            {collapsed ? '→' : '←'}
          </button>
        </div>

        {!collapsed && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px',
              backgroundColor: '#eef7f9',
              border: '1px solid #d6e3e7',
              borderRadius: '6px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: '#0e848d',
              }}
            >
              {sesion.nombre}
            </div>
            <div
              style={{
                fontSize: '10px',
                fontWeight: 600,
                color: '#6b7280',
                textTransform: 'uppercase',
                marginTop: '2px',
              }}
            >
              {esGestor ? 'Gestor · Administración de clínicas' : 'Profesional'}
            </div>

            {!esGestor && clinicasVisibles.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 600,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    marginTop: '8px',
                    marginBottom: '3px',
                  }}
                >
                  Clínica activa
                </div>
                <select
                  aria-label="Seleccionar clínica activa"
                  value={clinicaActivaId}
                  onChange={(e) => seleccionarClinica(e.target.value)}
                  style={{
                    width: '100%',
                    height: '30px',
                    padding: '0 6px',
                    fontSize: '11px',
                    fontWeight: 500,
                    backgroundColor: '#ffffff',
                    border: '1px solid #b6cbd1',
                    borderRadius: '5px',
                  }}
                >
                  {clinicasVisibles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} · {c.nombre}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Navegación">
          {esGestor
            ? GESTOR_NAV_LINKS.map((item) => {
                const isActive = item.tab
                  ? pathname === '/gestor' && tabActual === item.tab
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                if (item.tab && pathname === '/gestor') {
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => seleccionarTabGestor(item.tab!)}
                      className={isActive ? 'sidebar-link is-active' : 'sidebar-link'}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        background: isActive ? undefined : 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{collapsed ? item.label.slice(0, 3) : item.label}</span>
                      {!collapsed && item.tag && (
                        <span className="sidebar-tag">{item.tag}</span>
                      )}
                    </button>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={isActive ? 'sidebar-link is-active' : 'sidebar-link'}
                  >
                    <span>{collapsed ? item.label.slice(0, 3) : item.label}</span>
                    {!collapsed && item.tag && (
                      <span className="sidebar-tag">{item.tag}</span>
                    )}
                  </Link>
                );
              })
            : profesionalLinks.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={isActive ? 'sidebar-link is-active' : 'sidebar-link'}
                  >
                    <span>{collapsed ? item.label.slice(0, 3) : item.label}</span>
                    {!collapsed && item.tag && (
                      <span className="sidebar-tag">{item.tag}</span>
                    )}
                  </Link>
                );
              })}
        </nav>
      </div>

      <div
        className="sidebar-footer"
        style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="status-dot" />
          {!collapsed && <span>{esGestor ? 'Gestor' : sesion.nombre}</span>}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'center',
              padding: '6px 8px',
              fontSize: '11px',
              fontWeight: 600,
              color: '#09636a',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              borderRadius: '5px',
              cursor: 'pointer',
            }}
          >
            Cambiar usuario / Salir
          </button>
        )}
      </div>
    </aside>
  );
}
