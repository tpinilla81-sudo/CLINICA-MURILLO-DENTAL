'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/components/LoginPortal';
import { registrarEventoAuditoria } from '@/lib/auditoriaSeguridad';

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  pageBg: '#f4f8f9',
  surface: '#ffffff',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  height: '38px',
  padding: '0 12px',
  fontSize: '13px',
  color: BRAND.ink,
  backgroundColor: BRAND.surface,
  border: `1px solid ${BRAND.borderStrong}`,
  borderRadius: '6px',
  outline: 'none',
};

export default function PaginaPrincipalLogin() {
  const router = useRouter();

  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [password, setPassword] = useState<string>('');
  const [errorPass, setErrorPass] = useState<string | null>(null);
  const [motivoSalida, setMotivoSalida] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<boolean>(false);

  useEffect(() => {
    try {
      const avisoInactividad = sessionStorage.getItem('murillo_motivo_salida');
      if (avisoInactividad) {
        setMotivoSalida(avisoInactividad);
        sessionStorage.removeItem('murillo_motivo_salida');
      }

      const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const listCli: ClinicaItem[] = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
      const validCli = Array.isArray(listCli) && listCli.length ? listCli : CLINICAS_INICIALES;
      setClinicas(validCli);

      const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listCta: CuentaAcceso[] = rawCta ? JSON.parse(rawCta) : CUENTAS_INICIALES;
      const validCta = Array.isArray(listCta) && listCta.length ? listCta : CUENTAS_INICIALES;
      setCuentas(validCta);

      const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (rawSes) {
        const parsed = JSON.parse(rawSes);
        if (parsed.cuentaId && validCta.some((c) => c.id === parsed.cuentaId)) {
          setCuentaId(parsed.cuentaId);
        }
      }
    } catch {}
  }, []);

  const cuentaActual = useMemo(
    () => cuentas.find((c) => c.id === cuentaId) || cuentas[0],
    [cuentas, cuentaId]
  );

  const clinicasPermitidas = useMemo(() => {
    if (!cuentaActual || cuentaActual.rol === 'GESTOR') return clinicas;
    return clinicas.filter((cl) => cuentaActual.clinicasPermitidas.includes(cl.id));
  }, [clinicas, cuentaActual]);

  function handleCuentaChange(nextId: string) {
    setCuentaId(nextId);
    setPassword('');
    setErrorPass(null);
  }

  async function handleEntrar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;

    setErrorPass(null);
    setMotivoSalida(null);

    if (!cuentaActual) return;

    setEnviando(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cuentaId: cuentaActual.id,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        registrarEventoAuditoria({
          tipo: 'LOGIN_FALLIDO',
          cuentaId: cuentaActual.id,
          usuarioNombre: cuentaActual.nombre,
          rol: cuentaActual.rol,
          clinicaId: clinicasPermitidas[0]?.id || '',
          ruta: '/',
          detalle: `Intento de acceso fallido para ${cuentaActual.nombre}.`,
        });
        setErrorPass(data.error || 'Contraseña incorrecta para la cuenta seleccionada.');
        return;
      }

      const usuarioValidado = data.usuario as {
        id: string;
        nombre: string;
        rol: 'GESTOR' | 'PROFESIONAL';
        clinicasPermitidas?: string[];
        seccionesPermitidas?: string[];
      };

      const sedesServidor = usuarioValidado.clinicasPermitidas ?? cuentaActual.clinicasPermitidas;
      const sedesDisponibles =
        usuarioValidado.rol === 'GESTOR'
          ? clinicas
          : clinicas.filter((cl) => sedesServidor.includes(cl.id));

      let targetClinica = '';
      try {
        const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
        if (savedActive && sedesDisponibles.some((cl) => cl.id === savedActive)) {
          targetClinica = savedActive;
        } else {
          targetClinica = sedesDisponibles[0]?.id || clinicas[0]?.id || '';
        }

        localStorage.setItem(
          STORAGE_SESION_ACTIVA_KEY,
          JSON.stringify({
            cuentaId: usuarioValidado.id,
            rol: usuarioValidado.rol,
            nombre: usuarioValidado.nombre,
            clinicaId: targetClinica,
          })
        );
        if (targetClinica) {
          localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, targetClinica);
        }
        window.dispatchEvent(new Event('murillo-clinica-changed'));
        window.dispatchEvent(new Event('murillo-sesion-changed'));
      } catch {}

      registrarEventoAuditoria({
        tipo: 'LOGIN_EXITOSO',
        cuentaId: usuarioValidado.id,
        usuarioNombre: usuarioValidado.nombre,
        rol: usuarioValidado.rol,
        clinicaId: targetClinica,
        ruta: '/',
        detalle: `Inicio de sesión correcto (${usuarioValidado.rol}) en clínica ${
          targetClinica || 'sin asignar'
        }.`,
      });

      if (usuarioValidado.rol === 'GESTOR') {
        router.push('/clinicas');
        return;
      }

      const secciones =
        usuarioValidado.seccionesPermitidas && usuarioValidado.seccionesPermitidas.length > 0
          ? usuarioValidado.seccionesPermitidas
          : cuentaActual.seccionesPermitidas;
      const primeraSeccion = secciones[0] || 'agenda';
      router.push(`/${primeraSeccion}`);
    } catch {
      setErrorPass('No se pudo contactar con el servidor para validar el acceso.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      style={{
        fontFamily: BRAND.font,
        minHeight: 'calc(100vh - 36px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        gap: '28px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '540px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '8px',
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 420 96"
          role="img"
          aria-label="Clínica Dental Dr. Pablo Murillo"
          style={{
            width: '100%',
            maxWidth: '460px',
            height: 'auto',
            display: 'block',
          }}
        >
          <path
            d="M14 42 C14 18, 34 9, 48 24 C53 29, 55 31, 61 27 C79 15, 108 15, 114 38 C117 50, 114 68, 109 80 C107 84, 103 83, 104 78 C107 64, 108 46, 104 37 C99 28, 82 30, 68 41 C61 46, 54 48, 49 48 C47 48, 47 45, 51 43 C54 41, 54 39, 50 37 C43 33, 38 25, 34 25 C28 25, 25 42, 28 62 C30 74, 34 84, 36 90 C37 93, 33 94, 30 90 C20 75, 14 58, 14 42 Z"
            fill="#bddbe2"
          />
          <text
            x="132"
            y="41"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
            fontSize="20"
            fontWeight="400"
            letterSpacing="4.2"
            fill="#6b7280"
          >
            CLÍNICA DENTAL
          </text>
          <text
            x="132"
            y="78"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
            fontSize="13"
            fontWeight="500"
            letterSpacing="1"
            fill="#0e848d"
          >
            DR.
          </text>
          <text
            x="161"
            y="79"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
            fontSize="31"
            fontWeight="500"
            letterSpacing="1.6"
            fill="#0e848d"
          >
            PABLO MURILLO
          </text>
        </svg>
      </div>

      <form
        onSubmit={handleEntrar}
        style={{
          width: '100%',
          maxWidth: '400px',
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '24px',
          boxShadow: '0 8px 24px rgba(14, 132, 141, 0.07)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ borderBottom: `1px solid ${BRAND.border}`, paddingBottom: '10px' }}>
          <div
            style={{
              fontSize: '10px',
              fontWeight: 600,
              letterSpacing: '1.8px',
              textTransform: 'uppercase',
              color: BRAND.primary,
            }}
          >
            ACCESO A CLÍNICA
          </div>
          <h1
            style={{
              margin: '3px 0 0',
              fontSize: '18px',
              fontWeight: 500,
              color: BRAND.ink,
            }}
          >
            Iniciar sesión
          </h1>
        </div>

        {motivoSalida && (
          <div
            style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              borderRadius: '6px',
              padding: '9px 12px',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            {motivoSalida}
          </div>
        )}

        <label style={{ fontSize: '12px', fontWeight: 500, color: BRAND.ink }}>
          Usuario o profesional
          <select
            value={cuentaId}
            onChange={(e) => handleCuentaChange(e.target.value)}
            disabled={enviando}
            style={{ ...inputStyle, marginTop: '5px' }}
          >
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.rol === 'GESTOR' ? 'Gestor' : 'Profesional'})
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: '12px', fontWeight: 500, color: BRAND.ink }}>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorPass) setErrorPass(null);
            }}
            placeholder="Introduce tu contraseña"
            autoComplete="current-password"
            disabled={enviando}
            style={{
              ...inputStyle,
              marginTop: '5px',
              border: `1px solid ${errorPass ? '#dc2626' : BRAND.borderStrong}`,
            }}
          />
        </label>

        {errorPass && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '6px',
              padding: '9px 12px',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            {errorPass}
          </div>
        )}

        <div
          style={{
            fontSize: '11px',
            color: BRAND.muted,
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            borderRadius: '6px',
            padding: '8px 10px',
          }}
        >
          {cuentaActual?.rol === 'GESTOR'
            ? 'Acceso gestor: todas las clínicas y apartados habilitados.'
            : `Clínicas asignadas: ${
                clinicasPermitidas.map((cl) => cl.codigo).join(', ') || 'Ninguna'
              } · Apartados: ${cuentaActual?.seccionesPermitidas.join(', ') || 'ninguno'}`}
        </div>

        <button
          type="submit"
          disabled={enviando}
          style={{
            width: '100%',
            height: '40px',
            marginTop: '4px',
            fontSize: '13px',
            fontWeight: 600,
            color: '#ffffff',
            backgroundColor: enviando ? BRAND.muted : BRAND.primary,
            border: `1px solid ${enviando ? BRAND.muted : BRAND.primaryDark}`,
            borderRadius: '6px',
            cursor: enviando ? 'not-allowed' : 'pointer',
          }}
        >
          {enviando ? 'Validando...' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
