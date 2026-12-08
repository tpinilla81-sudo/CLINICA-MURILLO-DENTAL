'use client';

import React, { useEffect, useState } from 'react';
import { STORAGE_SESION_ACTIVA_KEY } from '@/components/LoginPortal';

interface SesionActiva {
  nombre?: string;
  rol?: string;
  clinicaId?: string;
  secciones?: string[];
}

interface AuthGuardProps {
  children: React.ReactNode;
  rolRequerido?: string;
  seccionRequerida?: string;
}

const SESION_POR_DEFECTO: SesionActiva = {
  nombre: 'Gestor',
  rol: 'GESTOR',
  secciones: ['agenda', 'clinicas', 'profesionales', 'pacientes', 'presupuestos', 'operativa'],
};

export function AuthGuard({ children }: AuthGuardProps) {
  const [listo, setListo] = useState<boolean>(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (!raw) {
        localStorage.setItem(
          STORAGE_SESION_ACTIVA_KEY,
          JSON.stringify(SESION_POR_DEFECTO)
        );
      }
    } catch {}
    setListo(true);
  }, []);

  if (!listo) {
    return (
      <main className="p-6 text-sm text-slate-600">
        Cargando vista...
      </main>
    );
  }

  return <>{children}</>;
}

export default AuthGuard;
