'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

export function SidebarGestor() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab');

  const enGestor = pathname === '/gestor';
  const esClinicas = enGestor && tab !== 'profesionales';
  const esProfesionales = enGestor && tab === 'profesionales';

  return (
    <aside className="flex w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="text-xs font-bold uppercase tracking-wider text-teal-800">
            Clínica Dental Dr. Pablo Murillo
          </div>
        </div>

        <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3">
          <div className="text-sm font-semibold text-slate-900">
            Gestor General
          </div>
          <div className="text-[11px] font-medium uppercase tracking-wide text-teal-800">
            GESTOR · ADMINISTRACIÓN DE CLÍNICAS
          </div>
        </div>

        <nav className="flex flex-col gap-1.5">
          <Link
            href="/gestor?tab=clinicas"
            className={`rounded-md px-3 py-2 text-sm font-medium transition ${
              esClinicas
                ? 'bg-teal-50 font-semibold text-teal-900'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Clínicas
          </Link>

          <Link
            href="/gestor?tab=profesionales"
            className={`rounded-md px-3 py-2 text-sm font-medium transition ${
              esProfesionales
                ? 'bg-teal-50 font-semibold text-teal-900'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Profesionales
          </Link>

          <Link
            href="/agenda"
            className={`rounded-md px-3 py-2 text-sm font-medium transition ${
              pathname === '/agenda'
                ? 'bg-teal-50 font-semibold text-teal-900'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Agenda
          </Link>
        </nav>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <Link
          href="/"
          className="block w-full rounded-md border border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cambiar usuario / Salir
        </Link>
      </div>
    </aside>
  );
}
