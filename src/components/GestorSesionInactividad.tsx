'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { STORAGE_SESION_ACTIVA_KEY } from '@/components/LoginPortal';
import { registrarEventoAuditoria } from '@/lib/auditoriaSeguridad';
import { limpiarDatosSensiblesSesionLocal } from '@/lib/seguridadAlmacenamiento';

interface GestorSesionInactividadProps {
  minutosInactividad?: number;
  redirectTo?: string;
  mostrarBarra?: boolean;
  nombreUsuario?: string;
  rolUsuario?: 'GESTOR' | 'PROFESIONAL' | string;
}

const SESSION_BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  softBg: '#eef7f9',
  surface: '#ffffff',
  border: '#d6e3e7',
  ink: '#1f2937',
  muted: '#6b7280',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  dangerText: '#991b1b',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

export function GestorSesionInactividad({
  minutosInactividad = 10,
  redirectTo = '/',
  mostrarBarra = true,
  nombreUsuario,
  rolUsuario,
}: GestorSesionInactividadProps) {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [avisoBloqueo, setAvisoBloqueo] = useState<string | null>(null);

  const limpiarSesionYRedirigir = useCallback(
    async (motivo: 'manual' | 'inactividad') => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      try {
        registrarEventoAuditoria({
          tipo: motivo === 'inactividad' ? 'BLOQUEO_INACTIVIDAD' : 'LOGOUT_MANUAL',
          detalle:
            motivo === 'inactividad'
              ? `Sesión cerrada automáticamente tras ${minutosInactividad} min de inactividad.`
              : 'Cierre de sesión manual solicitado por el usuario.',
        });

        limpiarDatosSensiblesSesionLocal();

        if (motivo === 'inactividad') {
          sessionStorage.setItem(
            'murillo_motivo_salida',
            `Sesión cerrada automáticamente tras ${minutosInactividad} min de inactividad.`
          );
        }

        window.dispatchEvent(new Event('murillo-sesion-changed'));

        await fetch('/api/auth/logout', {
          method: 'POST',
          cache: 'no-store',
        });
      } catch {}

      router.replace(redirectTo);
    },
    [minutosInactividad, redirectTo, router]
  );

  const reiniciarTemporizador = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    const ms = Math.max(1, minutosInactividad) * 60 * 1000;
    timerRef.current = setTimeout(() => {
      setAvisoBloqueo('Tiempo de inactividad agotado. Cerrando sesión...');
      void limpiarSesionYRedirigir('inactividad');
    }, ms);
  }, [limpiarSesionYRedirigir, minutosInactividad]);

  useEffect(() => {
    try {
      const sesion = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (!sesion) return;
    } catch {}

    reiniciarTemporizador();

    const eventosActividad: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];

    const onActividad = () => {
      reiniciarTemporizador();
    };

    const onVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        reiniciarTemporizador();
      }
    };

    for (const ev of eventosActividad) {
      window.addEventListener(ev, onActividad, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibilidad);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      for (const ev of eventosActividad) {
        window.removeEventListener(ev, onActividad);
      }
      document.removeEventListener('visibilitychange', onVisibilidad);
    };
  }, [reiniciarTemporizador]);

  if (!mostrarBarra && !avisoBloqueo) {
    return null;
  }

  return (
    <div style={{ fontFamily: SESSION_BRAND.font }}>
      {mostrarBarra && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            backgroundColor: SESSION_BRAND.surface,
            border: `1px solid ${SESSION_BRAND.border}`,
            borderRadius: '8px',
            padding: '8px 12px',
            fontSize: '12px',
            color: SESSION_BRAND.ink,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                backgroundColor: SESSION_BRAND.softBg,
                color: SESSION_BRAND.primaryDark,
                border: `1px solid ${SESSION_BRAND.border}`,
                borderRadius: '999px',
                padding: '2px 8px',
                fontWeight: 600,
                fontSize: '11px',
              }}
            >
              Sesión activa
            </span>
            {nombreUsuario && (
              <span>
                <strong>{nombreUsuario}</strong>
                {rolUsuario ? ` (${rolUsuario})` : ''}
              </span>
            )}
            <span style={{ color: SESSION_BRAND.muted }}>
              · Autobloqueo: {minutosInactividad} min
            </span>
          </div>

          <button
            type="button"
            onClick={() => void limpiarSesionYRedirigir('manual')}
            style={{
              height: '30px',
              padding: '0 12px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: SESSION_BRAND.primary,
              border: `1px solid ${SESSION_BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {avisoBloqueo && (
        <div
          style={{
            marginTop: '8px',
            backgroundColor: SESSION_BRAND.dangerBg,
            border: `1px solid ${SESSION_BRAND.dangerBorder}`,
            color: SESSION_BRAND.dangerText,
            borderRadius: '6px',
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 500,
          }}
        >
          {avisoBloqueo}
        </div>
      )}
    </div>
  );
}
