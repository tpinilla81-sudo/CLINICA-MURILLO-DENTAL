'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/', label: 'Inicio', tag: 'Panel' },
  { href: '/agenda', label: 'Agenda', tag: 'Citas' },
  { href: '/pacientes', label: 'Pacientes', tag: null },
  { href: '/presupuestos', label: 'Presupuestos', tag: null },
  { href: '/operativa', label: 'Operativa', tag: null },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [logoError, setLogoError] = useState(false);

  return (
    <aside className={collapsed ? 'sidebar is-collapsed' : 'sidebar'}>
      <div>
        <div className="sidebar-top">
          <Link href="/" className="sidebar-brand" title="Clínica Dental Dr. Pablo Murillo">
            {!logoError ? (
              <img
                src="/logo-clinica.svg"
                alt="Clínica Dental Dr. Pablo Murillo"
                className="sidebar-logo"
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="sidebar-brand-text">
                <strong>Clínica Murillo</strong>
                <small>Dr. Pablo Murillo</small>
              </div>
            )}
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
        {!collapsed && <span>Sistema activo</span>}
      </div>
    </aside>
  );
}
