'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/lib/datosClinica';

interface SesionActiva {
  cuentaId: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  nombre: string;
  clinicaId: string;
}

const SECCION_LINKS_PROFESIONAL: {
  seccion: SeccionIndice;
  href: string;
  label: string;
  tag: string | null;
}[] = [
  { seccion: 'agenda', href: '/agenda', label: 'Agenda', tag: 'Citas' },
  { seccion: 'pacientes', href: '/pacientes', label: 'Pacientes', tag: null },
  { seccion: 'presupuestos', href: '/presupuestos', label: 'Presupuestos', tag: null },
  { seccion: 'operativa', href: '/operativa', label: 'Operativa', tag: null },
];

const GESTOR_NAV_LINKS: {
  href: string;
  tab?: 'clinicas' | 'profesionales';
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
  { href: '/agenda', label: 'Agenda', tag: 'Citas' },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [tabActual, setTabActual] = useState<string>('clinicas');

  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [sesion, setSesion] = useState<SesionActiva>({
    cuentaId: CUENTAS_INICIALES[0].id,
    rol: CUENTAS_INICIALES[0].rol,
    nombre: CUENTAS_INICIALES[0].nombre,
    clinicaId: CLINICAS_INICIALES[0].id,
  });
  const [activaId, setActivaId] = useState<string>(CLINICAS_INICIALES[0].id);

  useEffect(() => {
    const leerTab = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        setTabActual(tab === 'profesionales' ? 'profesionales' : 'clinicas');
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

  useEffect(() => {
    const syncAll = () => {
      try {
        const rawCli =
          localStorage.getItem(STORAGE_CLINICAS_KEY) ||
          localStorage.getItem('murillo_clinicas');
        const listCli: ClinicaItem[] = rawCli
          ? JSON.parse(rawCli)
          : CLINICAS_INICIALES;
        const validCli =
          Array.isArray(listCli) && listCli.length ? listCli : CLINICAS_INICIALES;
        setClinicas(validCli);

        const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
        const listCta: CuentaAcceso[] = rawCta
          ? JSON.parse(rawCta)
          : CUENTAS_INICIALES;
        const validCta =
          Array.isArray(listCta) && listCta.length ? listCta : CUENTAS_INICIALES;
        setCuentas(validCta);

        let currentSesion: SesionActiva = {
          cuentaId: validCta[0].id,
          rol: validCta[0].rol,
          nombre: validCta[0].nombre,
          clinicaId: validCli[0].id,
        };

        const rawSes =
          localStorage.getItem(STORAGE_SESION_ACTIVA_KEY) ||
          localStorage.getItem('murillo_sesion_activa');
        if (rawSes) {
          const parsed = JSON.parse(rawSes);
          const foundCuenta =
            validCta.find((c) => c.id === parsed.cuentaId) || validCta[0];
          const rolReal: 'GESTOR' | 'PROFESIONAL' =
            parsed.rol === 'GESTOR' || parsed.rol === 'PROFESIONAL'
              ? parsed.rol
              : foundCuenta.rol;

          currentSesion = {
            cuentaId: foundCuenta.id,
            rol: rolReal,
            nombre: parsed.nombre || foundCuenta.nombre,
            clinicaId: parsed.clinicaId || validCli[0].id,
          };
        }
        setSesion(currentSesion);

        const savedActive =
          localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
          localStorage.getItem('murillo_clinica_activa') ||
          currentSesion.clinicaId;
        const cuentaActual =
          validCta.find((c) => c.id === currentSesion.cuentaId) || validCta[0];
        const esGestorActual =
          currentSesion.rol === 'GESTOR' || cuentaActual.rol === 'GESTOR';

        const permitidas = esGestorActual
          ? validCli
          : validCli.filter((cl) =>
              cuentaActual.clinicasPermitidas.includes(cl.id)
            );

        const targetId =
          permitidas.find((cl) => cl.id === savedActive)?.id ||
          permitidas[0]?.id ||
          validCli[0].id;

        setActivaId(targetId);
      } catch {}
    };

    syncAll();
    window.addEventListener('storage', syncAll);
    window.addEventListener('murillo-clinica-changed', syncAll);
    window.addEventListener('murillo-sesion-changed', syncAll);
    return () => {
      window.removeEventListener('storage', syncAll);
      window.removeEventListener('murillo-clinica-changed', syncAll);
      window.removeEventListener('murillo-sesion-changed', syncAll);
    };
  }, []);

  const cuentaActual = useMemo(
    () => cuentas.find((c) => c.id === sesion.cuentaId) || cuentas[0],
    [cuentas, sesion.cuentaId]
  );

  const esGestor = sesion.rol === 'GESTOR' || cuentaActual?.rol === 'GESTOR';

  const clinicasPermitidas = useMemo(() => {
    if (!cuentaActual || esGestor) return clinicas;
    return clinicas.filter((cl) =>
      cuentaActual.clinicasPermitidas.includes(cl.id)
    );
  }, [clinicas, cuentaActual, esGestor]);

  if (pathname === '/') {
    return null;
  }

  function onChangeClinica(nextId: string) {
    setActivaId(nextId);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
      localStorage.setItem('murillo_clinica_activa', nextId);
      const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (rawSes) {
        const parsed = JSON.parse(rawSes);
        localStorage.setItem(
          STORAGE_SESION_ACTIVA_KEY,
          JSON.stringify({ ...parsed, clinicaId: nextId })
        );
      }
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  function seleccionarTabGestor(tab: 'clinicas' | 'profesionales') {
    setTabActual(tab);
    try {
      const url = new URL(window.location.href);
      url.pathname = '/gestor';
      url.searchParams.set('tab', tab);
      window.history.pushState({}, '', url.toString());
      window.dispatchEvent(new Event('murillo-gestor-vista-changed'));
    } catch {}
  }

  const profesionalLinks = SECCION_LINKS_PROFESIONAL.filter((sec) =>
    cuentaActual?.seccionesPermitidas.includes(sec.seccion)
  );

  return (
    <aside className={collapsed ? 'sidebar is-collapsed' : 'sidebar'}>
      <div>
        <div className="sidebar-top">
          <Link href="/" className="sidebar-brand" title="Entrada Principal">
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
            aria-label={
              collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'
            }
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
              {esGestor
                ? 'Gestor · Administración de clínicas'
                : 'Profesional'}
            </div>

            {!esGestor && (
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
                  value={activaId}
                  onChange={(e) => onChangeClinica(e.target.value)}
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
                  {clinicasPermitidas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} ·{' '}
                      {c.nombre.replace(
                        'Clínica Dental Dr. Pablo Murillo — ',
                        ''
                      )}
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
                      className={
                        isActive ? 'sidebar-link is-active' : 'sidebar-link'
                      }
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        background: isActive ? undefined : 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <span>
                        {collapsed ? item.label.slice(0, 3) : item.label}
                      </span>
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
                    className={
                      isActive ? 'sidebar-link is-active' : 'sidebar-link'
                    }
                  >
                    <span>
                      {collapsed ? item.label.slice(0, 3) : item.label}
                    </span>
                    {!collapsed && item.tag && (
                      <span className="sidebar-tag">{item.tag}</span>
                    )}
                  </Link>
                );
              })
            : profesionalLinks.map((item) => {
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={
                      isActive ? 'sidebar-link is-active' : 'sidebar-link'
                    }
                  >
                    <span>
                      {collapsed ? item.label.slice(0, 3) : item.label}
                    </span>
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
          <Link
            href="/"
            style={{
              display: 'block',
              textAlign: 'center',
              padding: '6px 8px',
              fontSize: '11px',
              fontWeight: 600,
              color: '#09636a',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              borderRadius: '5px',
            }}
          >
            Cambiar usuario / Salir
          </Link>
        )}
      </div>
    </aside>
  );
}
