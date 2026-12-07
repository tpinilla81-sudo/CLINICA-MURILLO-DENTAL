'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/components/LoginPortal';

interface SesionActiva {
  cuentaId: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  nombre: string;
  clinicaId: string;
}

interface AuthGuardProps {
  children: React.ReactNode;
  rolRequerido?: 'GESTOR' | 'PROFESIONAL';
  seccionRequerida?: SeccionIndice;
  redirectTo?: string;
}

const GUARD_BRAND = {
  primary: '#0e848d',
  softBg: '#eef7f9',
  border: '#d6e3e7',
  ink: '#1f2937',
  muted: '#6b7280',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

export function AuthGuard({
  children,
  rolRequerido,
  seccionRequerida,
  redirectTo = '/',
}: AuthGuardProps) {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState<boolean>(false);
  const [verificando, setVerificando] = useState<boolean>(true);

  const validarAcceso = useCallback(() => {
    setVerificando(true);
    try {
      const rawSesion = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (!rawSesion) {
        setAutorizado(false);
        setVerificando(false);
        router.replace(redirectTo);
        return;
      }

      const sesion = JSON.parse(rawSesion) as Partial<SesionActiva>;
      if (!sesion || !sesion.cuentaId || !sesion.rol) {
        setAutorizado(false);
        setVerificando(false);
        router.replace(redirectTo);
        return;
      }

      const rawCuentas = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listaCuentas: CuentaAcceso[] = rawCuentas
        ? JSON.parse(rawCuentas)
        : CUENTAS_INICIALES;
      const cuentasValidas =
        Array.isArray(listaCuentas) && listaCuentas.length
          ? listaCuentas
          : CUENTAS_INICIALES;

      const cuentaActual = cuentasValidas.find((c) => c.id === sesion.cuentaId);
      if (!cuentaActual) {
        localStorage.removeItem(STORAGE_SESION_ACTIVA_KEY);
        setAutorizado(false);
        setVerificando(false);
        router.replace(redirectTo);
        return;
      }

      if (rolRequerido && cuentaActual.rol !== rolRequerido) {
        setAutorizado(false);
        setVerificando(false);
        router.replace(redirectTo);
        return;
      }

      if (seccionRequerida && cuentaActual.rol !== 'GESTOR') {
        const tieneSeccion = Array.isArray(cuentaActual.seccionesPermitidas)
          ? cuentaActual.seccionesPermitidas.includes(seccionRequerida)
          : false;
        if (!tieneSeccion) {
          setAutorizado(false);
          setVerificando(false);
          router.replace(redirectTo);
          return;
        }
      }

      const rawClinicas = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const listaClinicas: ClinicaItem[] = rawClinicas
        ? JSON.parse(rawClinicas)
        : CLINICAS_INICIALES;
      const clinicasValidas =
        Array.isArray(listaClinicas) && listaClinicas.length
          ? listaClinicas
          : CLINICAS_INICIALES;

      const permitidas =
        cuentaActual.rol === 'GESTOR'
          ? clinicasValidas
          : clinicasValidas.filter((cl) =>
              (cuentaActual.clinicasPermitidas || []).includes(cl.id)
            );

      if (cuentaActual.rol === 'PROFESIONAL' && permitidas.length === 0) {
        setAutorizado(false);
        setVerificando(false);
        router.replace(redirectTo);
        return;
      }

      const clinicaCandidata =
        sesion.clinicaId || localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) || '';
      const clinicaValida =
        permitidas.find((cl) => cl.id === clinicaCandidata)?.id ||
        permitidas[0]?.id ||
        '';

      if (clinicaValida && clinicaValida !== sesion.clinicaId) {
        const sesionActualizada: SesionActiva = {
          cuentaId: cuentaActual.id,
          rol: cuentaActual.rol,
          nombre: cuentaActual.nombre,
          clinicaId: clinicaValida,
        };
        localStorage.setItem(
          STORAGE_SESION_ACTIVA_KEY,
          JSON.stringify(sesionActualizada)
        );
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, clinicaValida);
      }

      setAutorizado(true);
      setVerificando(false);
    } catch {
      setAutorizado(false);
      setVerificando(false);
      router.replace(redirectTo);
    }
  }, [redirectTo, rolRequerido, router, seccionRequerida]);

  useEffect(() => {
    validarAcceso();

    const onStorageOrCustom = () => {
      validarAcceso();
    };

    window.addEventListener('storage', onStorageOrCustom);
    window.addEventListener('murillo-sesion-changed', onStorageOrCustom);
    window.addEventListener('murillo-clinica-changed', onStorageOrCustom);

    return () => {
      window.removeEventListener('storage', onStorageOrCustom);
      window.removeEventListener('murillo-sesion-changed', onStorageOrCustom);
      window.removeEventListener('murillo-clinica-changed', onStorageOrCustom);
    };
  }, [validarAcceso]);

  if (verificando || !autorizado) {
    return (
      <div
        style={{
          fontFamily: GUARD_BRAND.font,
          minHeight: '50vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div
          style={{
            backgroundColor: GUARD_BRAND.softBg,
            border: `1px solid ${GUARD_BRAND.border}`,
            color: GUARD_BRAND.ink,
            borderRadius: '8px',
            padding: '14px 20px',
            fontSize: '12px',
            fontWeight: 500,
          }}
        >
          Verificando sesión y permisos de acceso...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
