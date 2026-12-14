'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useSesion } from '@/hooks/useSesion';

/**
 * Guardia de montaje para páginas de gestión. La sesión es ahora una cookie
 * verificada en servidor (middleware.ts); la versión anterior CREABA una
 * sesión de gestor por defecto en localStorage si no existía.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { estado } = useSesion();
  const pathname = usePathname();

  if (pathname === '/') {
    return <>{children}</>;
  }

  if (estado === 'cargando') {
    return (
      <main className="p-6 text-sm text-slate-600">Cargando vista...</main>
    );
  }

  return <>{children}</>;
}

export default AuthGuard;
