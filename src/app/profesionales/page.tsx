'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/AuthGuard';
import { GestorSesionInactividad } from '@/components/GestorSesionInactividad';
import { GestionProfesionalesBD } from '@/components/GestionProfesionalesBD';
import { STORAGE_SESION_ACTIVA_KEY } from '@/lib/datosClinica';

function ProfesionalesContenido() {
  const [usuarioNombre, setUsuarioNombre] = useState<string>('Gestor');
  const [rolUsuario, setRolUsuario] = useState<string>('GESTOR');

  useEffect(() => {
    try {
      const rawSes =
        localStorage.getItem(STORAGE_SESION_ACTIVA_KEY) ||
        localStorage.getItem('murillo_sesion_activa');
      if (rawSes) {
        const ses = JSON.parse(rawSes) as { nombre?: string; rol?: string };
        if (ses.nombre) setUsuarioNombre(ses.nombre);
        if (ses.rol) setRolUsuario(ses.rol);
      }
    } catch {}
  }, []);

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <GestorSesionInactividad
        minutosInactividad={10}
        nombreUsuario={usuarioNombre}
        rolUsuario={rolUsuario}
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
          href="/clinicas"
          className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Ir a Gestión de clínicas
        </Link>
      </div>

      <GestionProfesionalesBD />
    </main>
  );
}

export default function ProfesionalesPage() {
  return (
    <AuthGuard rolRequerido="GESTOR" seccionRequerida="clinicas">
      <ProfesionalesContenido />
    </AuthGuard>
  );
}
