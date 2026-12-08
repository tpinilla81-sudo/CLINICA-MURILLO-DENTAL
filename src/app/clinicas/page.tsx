'use client';

import React from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/AuthGuard';
import { GestorSesionInactividad } from '@/components/GestorSesionInactividad';

function ClinicasContenido() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <GestorSesionInactividad
        minutosInactividad={10}
        nombreUsuario="Gestor"
        rolUsuario="GESTOR"
      />

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-teal-700">
              ADMINISTRACIÓN MULTICLÍNICA
            </p>
            <h1 className="text-xl font-semibold text-slate-900">
              Gestión de clínicas y seguridad
            </h1>
          </div>
          <Link
            href="/profesionales"
            className="rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Gestionar profesionales
          </Link>
        </div>
      </section>
    </main>
  );
}

export default function ClinicasPage() {
  return (
    <AuthGuard rolRequerido="GESTOR" seccionRequerida="clinicas">
      <ClinicasContenido />
    </AuthGuard>
  );
}
