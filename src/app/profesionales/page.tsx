'use client';

import React from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/AuthGuard';
import { GestorSesionInactividad } from '@/components/GestorSesionInactividad';
import SeccionProfesionalesGestor from '@/components/SeccionProfesionalesGestor';
import { useSesion } from '@/hooks/useSesion';

/**
 * Profesionales, contraseñas y permisos. Esta pantalla usaba
 * GestionProfesionalesBD, construida contra una tabla «usuarios» que nunca
 * existió en el modelo real: se unifica con la sección de profesionales del
 * panel del gestor (/gestor?tab=profesionales), que ahora va contra
 * PostgreSQL con hash scrypt real.
 */
function ProfesionalesContenido() {
  const { sesion } = useSesion();

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <GestorSesionInactividad
        minutosInactividad={10}
        nombreUsuario={sesion?.nombre || 'Gestor'}
        rolUsuario={sesion?.rol}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-teal-700">
            ADMINISTRACIÓN DE EQUIPO
          </p>
          <h1 className="text-xl font-semibold text-slate-900">
            Profesionales, contraseñas y permisos
          </h1>
        </div>

        <Link
          href="/gestor?tab=clinicas"
          className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Ir a Gestión de clínicas
        </Link>
      </div>

      <SeccionProfesionalesGestor />
    </main>
  );
}

export default function ProfesionalesPage() {
  return (
    <AuthGuard>
      <ProfesionalesContenido />
    </AuthGuard>
  );
}
