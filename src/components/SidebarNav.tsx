"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Inicio" },
  { href: "/agenda", label: "Agenda" },
  { href: "/pacientes", label: "Pacientes" },
  { href: "/presupuestos", label: "Presupuestos" },
  { href: "/operativa", label: "Operativa" },
];

export function SidebarNav() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={collapsed ? "w-20 shrink-0 border-r bg-white" : "w-64 shrink-0 border-r bg-white"}
    >
      <div className="flex items-center justify-between border-b p-4">
        <Link href="/" className="flex items-center overflow-hidden">
          <img
            src="/logo-clinica.svg"
            alt="Clínica Dental Dr. Pablo Murillo"
            className="h-10 w-auto max-w-full object-contain"
          />
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="rounded border px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
        >
          {collapsed ? "→" : "←"}
        </button>
      </div>

      <nav className="flex flex-col gap-1 p-3">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                isActive
                  ? "rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white"
                  : "rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800"
              }
            >
              {collapsed ? item.label.slice(0, 2).toUpperCase() : item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
