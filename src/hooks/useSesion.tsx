'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

/**
 * Sesión en cliente: SIEMPRE consultada al servidor (/api/auth/sesion).
 * La sesión en localStorage que usaba la app era editable por cualquiera
 * (escalada de privilegios trivial); ahora el navegador solo refleja lo que
 * el servidor verifica en la cookie httpOnly.
 */

export interface SesionCliente {
  usuarioId: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}

type EstadoSesion = 'cargando' | 'listo' | 'anonimo';

interface SesionContexto {
  sesion: SesionCliente | null;
  estado: EstadoSesion;
  recargar: () => Promise<void>;
}

const ContextoSesion = createContext<SesionContexto>({
  sesion: null,
  estado: 'cargando',
  recargar: async () => {},
});

export function ProveedorSesion({ children }: { children: React.ReactNode }) {
  const [sesion, setSesion] = useState<SesionCliente | null>(null);
  const [estado, setEstado] = useState<EstadoSesion>('cargando');

  const recargar = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/sesion', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok: boolean; sesion?: SesionCliente };
        if (data.ok && data.sesion) {
          setSesion(data.sesion);
          setEstado('listo');
          return;
        }
      }
      if (res.status === 401) {
        setSesion(null);
        setEstado('anonimo');
        return;
      }
      setEstado('listo');
    } catch {
      setEstado('anonimo');
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const valor = useMemo(
    () => ({ sesion, estado, recargar }),
    [sesion, estado, recargar]
  );

  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

export function useSesion(): SesionContexto {
  return useContext(ContextoSesion);
}
