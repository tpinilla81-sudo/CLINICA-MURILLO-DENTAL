'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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

export function AuthGuard({
  children,
  rolRequerido,
  seccionRequerida,
}: AuthGuardProps) {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState<boolean>(false);
  const [comprobando, setComprobando] = useState<boolean>(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (!raw) {
        setAutorizado(false);
        setComprobando(false);
        router.replace('/');
        return;
      }

      const sesion = JSON.parse(raw) as SesionActiva;
      const rolOk =
        !rolRequerido ||
        !sesion.rol ||
        sesion.rol.toUpperCase() === rolRequerido.toUpperCase();

      const seccionOk =
        !seccionRequerida ||
        sesion.rol?.toUpperCase() === 'GESTOR' ||
        !Array.isArray(sesion.secciones) ||
        sesion.secciones.length === 0 ||
        sesion.secciones.some(
          (s) => s.toLowerCase() === seccionRequerida.toLowerCase()
        );

      if (rolOk && seccionOk) {
        setAutorizado(true);
      } else {
        setAutorizado(false);
        router.replace('/');
      }
    } catch {
      setAutorizado(false);
      router.replace('/');
    } finally {
      setComprobando(false);
    }
  }, [rolRequerido, seccionRequerida, router]);

  if (comprobando) {
    return (
      <main className="p-6 text-sm text-slate-600">
        Verificando sesión y permisos...
      </main>
    );
  }

  if (!autorizado) {
    return null;
  }

  return <>{children}</>;
}

export default AuthGuard;
