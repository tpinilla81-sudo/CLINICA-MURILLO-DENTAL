'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from './ClinicasManager';

const NAV_ITEMS = [
  { href: '/acceso', label: 'Entrada', tag: 'Login libre' },
  { href: '/clinicas', label: 'Clínicas', tag: 'Sedes' },
  { href: '/', label: 'Inicio', tag: 'Panel' },
  { href: '/agenda', label: 'Agenda', tag: 'Citas' },
  { href: '/pacientes', label: 'Pacientes', tag: null },
  { href: '/presupuestos', label: 'Presupuestos', tag: null },
  { href: '/operativa', label: 'Operativa', tag: null },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [activaId, setActivaId] = useState<string>(CLINICAS_INICIALES[0].id);

  useEffect(() => {
    const syncClinicas = () => {
      try {
        const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
        const list: ClinicaItem[] = raw ? JSON.parse(raw) : CLINICAS_INICIALES;
        const validList = Array.isArray(list) && list.length ? list : CLINICAS_INICIALES;
        setClinicas(validList);
        const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
        if (savedActive && validList.some((c) => c.id === savedActive)) {
          setActivaId(savedActive);
        } else {
          setActivaId(validList[0].id);
        }
      } catch {}
    };

    syncClinicas();
    window.addEventListener('storage', syncClinicas);
    window.addEventListener('murillo-clinica-changed', syncClinicas);
    return () => {
      window.removeEventListener('storage', syncClinicas);
      window.removeEventListener('murillo-clinica-changed', syncClinicas);
    };
  }, []);

  function onChangeClinica(nextId: string) {
    setActivaId(nextId);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  return (
    <aside className={collapsed ? 'sidebar is-collapsed' : 'sidebar'}>
      <div>
        <div className="sidebar-top">
          <Link href="/" className="sidebar-brand" title="Clínica Dental Dr. Pablo Murillo">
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
                fontSize: '10px',
                fontWeight: 600,
                color: '#0e848d',
                textTransform: 'uppercase',
                marginBottom: '4px',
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
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo} · {c.nombre.replace('Clínica Dental Dr. Pablo Murillo — ', '')}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={isActive ? 'sidebar-link is-active' : 'sidebar-link'}
              >
                <span>{collapsed ? item.label.slice(0, 3) : item.label}</span>
                {!collapsed && item.tag && <span className="sidebar-tag">{item.tag}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <span className="status-dot" />
        {!collapsed && <span>Clínica Dental Dr. Pablo Murillo</span>}
      </div>
    </aside>
  );
}
