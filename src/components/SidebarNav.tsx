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
