"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/agenda", label: "Agenda", tag: "Hoy" },
  { href: "/presupuestos", label: "Presupuestos", tag: null },
  { href: "/operativa", label: "Operativa", tag: null },
  {
    href: "/pacientes/cmwxwvzmt000czsusoc73p2el",
    label: "Pacientes",
    tag: null,
  },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-top">
        <Link href="/agenda" className="sidebar-brand" title="Clínica Dental Pablo Murillo">
          <img
            src="/logo-clinica.png"
            alt="Clínica Dental Pablo Murillo"
            className="sidebar-logo"
          />
          {!collapsed && (
            <span className="sidebar-brand-text">
              <strong>Clínica Murillo</strong>
              <small>Gestión clínica</small>
            </span>
          )}
        </Link>

        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
          title={collapsed ? "Expandir menú" : "Contraer menú"}
        >
          {collapsed ? "→" : "←"}
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Navegación lateral">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/pacientes/cmwxwvzmt000czsusoc73p2el"
              ? pathname.startsWith("/pacientes")
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-link ${isActive ? "is-active" : ""}`}
            >
              <span className="sidebar-link-label">
                {collapsed ? item.label.slice(0, 3).toUpperCase() : item.label}
              </span>
              {!collapsed && item.tag && (
                <span className="sidebar-tag">{item.tag}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="sidebar-footer">
          <span className="status-dot" />
          <span>Clínica Dental Pablo Murillo</span>
        </div>
      )}
    </aside>
  );
}
