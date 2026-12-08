'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/lib/datosClinica';

export const STORAGE_PERMISOS_KEY = STORAGE_CUENTAS_KEY;
export const STORAGE_USUARIO_LIBRE_KEY = 'murillo_usuario_libre_v1';

export interface PermisoUsuario {
  id: string;
  nombre: string;
  rol: string;
  accesoTodas: boolean;
  clinicasPermitidas: string[];
}

const RUTA_POR_SECCION: Record<SeccionIndice, string> = {
  agenda: '/agenda',
  pacientes: '/pacientes',
  presupuestos: '/presupuestos',
  operativa: '/operativa',
  clinicas: '/clinicas',
};

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  surface: '#ffffff',
  panelBg: '#f8fafc',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
};

export function EntradaClinica() {
  const router = useRouter();
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [usuarioId, setUsuarioId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [nombreLibre, setNombreLibre] = useState<string>('');
  const [clinicaElegida, setClinicaElegida] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [destino, setDestino] = useState<string>('/agenda');

  const cargarDatos = useCallback(() => {
    try {
      const rawClinicas =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      const listClinicas: ClinicaItem[] = rawClinicas
        ? JSON.parse(rawClinicas)
        : CLINICAS_INICIALES;
      const validClinicas =
        Array.isArray(listClinicas) && listClinicas.length
          ? listClinicas
          : CLINICAS_INICIALES;
      setClinicas(validClinicas);

      const rawCuentas = localStorage.getItem(STORAGE_CUENTAS_KEY);
      let validCuentas: CuentaAcceso[];

      if (rawCuentas !== null) {
        const parsed = JSON.parse(rawCuentas);
        validCuentas =
          Array.isArray(parsed) && parsed.length > 0
            ? parsed
            : CUENTAS_INICIALES;
      } else {
        validCuentas = CUENTAS_INICIALES;
      }

      try {
        localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(validCuentas));
      } catch {}

      setCuentas(validCuentas);

      setUsuarioId((prev) =>
        validCuentas.some((u) => u.id === prev) ? prev : validCuentas[0]?.id || ''
      );

      const savedActive =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      if (savedActive && validClinicas.some((c) => c.id === savedActive)) {
        setClinicaElegida(savedActive);
      } else {
        setClinicaElegida(validClinicas[0].id);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem(STORAGE_USUARIO_LIBRE_KEY);
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed.usuarioId) setUsuarioId(parsed.usuarioId);
        if (typeof parsed.nombreLibre === 'string') {
          setNombreLibre(parsed.nombreLibre);
        }
      }
    } catch {}

    cargarDatos();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') cargarDatos();
    };
    window.addEventListener('storage', cargarDatos);
    window.addEventListener('focus', cargarDatos);
    window.addEventListener('murillo-clinica-changed', cargarDatos);
    window.addEventListener('murillo-sesion-changed', cargarDatos);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', cargarDatos);
      window.removeEventListener('focus', cargarDatos);
      window.removeEventListener('murillo-clinica-changed', cargarDatos);
      window.removeEventListener('murillo-sesion-changed', cargarDatos);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cargarDatos]);

  const usuarioActual =
    cuentas.find((u) => u.id === usuarioId) || cuentas[0] || null;

  function tienePermiso(clinicaId: string) {
    if (!usuarioActual) return false;
    if (usuarioActual.rol === 'GESTOR') return true;
    return (usuarioActual.clinicasPermitidas || []).includes(clinicaId);
  }

  function guardarCuentasActualizadas(next: CuentaAcceso[]) {
    setCuentas(next);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
  }

  function toggleClinicaPermiso(uId: string, clinicaId: string) {
    const next = cuentas.map((u) => {
      if (u.id !== uId || u.rol === 'GESTOR') return u;
      const actuales = u.clinicasPermitidas || [];
      const exists = actuales.includes(clinicaId);
      const clinicasPermitidas = exists
        ? actuales.filter((id) => id !== clinicaId)
        : [...actuales, clinicaId];
      return { ...u, clinicasPermitidas };
    });
    guardarCuentasActualizadas(next);
  }

  function toggleAccesoTodas(uId: string) {
    const todasLasClinicas = clinicas.map((c) => c.id);
    const next = cuentas.map((u) => {
      if (u.id !== uId || u.rol === 'GESTOR') return u;
      const tieneTodas = todasLasClinicas.every((id) =>
        (u.clinicasPermitidas || []).includes(id)
      );
      return {
        ...u,
        clinicasPermitidas: tieneTodas ? [] : todasLasClinicas,
      };
    });
    guardarCuentasActualizadas(next);
  }

  function entrarAClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!usuarioActual) return;

    const targetId = tienePermiso(clinicaElegida)
      ? clinicaElegida
      : clinicas.find((c) => tienePermiso(c.id))?.id || clinicas[0]?.id || '';

    const seccionesValidas =
      usuarioActual.rol === 'GESTOR'
        ? (['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'] as SeccionIndice[])
        : usuarioActual.seccionesPermitidas || [];
    const rutaDestino = seccionesValidas.some(
      (sec) => RUTA_POR_SECCION[sec] === destino
    )
      ? destino
      : seccionesValidas[0]
      ? RUTA_POR_SECCION[seccionesValidas[0]]
      : '/agenda';

    try {
      if (targetId) {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, targetId);
        localStorage.setItem('murillo_clinica_activa', targetId);
      }
      localStorage.setItem(
        STORAGE_USUARIO_LIBRE_KEY,
        JSON.stringify({
          usuarioId: usuarioActual.id,
          nombreLibre: nombreLibre.trim() || usuarioActual.nombre,
        })
      );
      const payloadSesion = {
        cuentaId: usuarioActual.id,
        usuarioId: usuarioActual.id,
        rol: usuarioActual.rol,
        nombre: nombreLibre.trim() || usuarioActual.nombre,
        clinicaId: targetId,
        secciones: seccionesValidas,
        seccionesPermitidas: seccionesValidas,
        clinicasPermitidas:
          usuarioActual.rol === 'GESTOR'
            ? clinicas.map((c) => c.id)
            : usuarioActual.clinicasPermitidas || [],
      };
      localStorage.setItem(STORAGE_SESION_ACTIVA_KEY, JSON.stringify(payloadSesion));
      localStorage.setItem('murillo_sesion_activa', JSON.stringify(payloadSesion));
      window.dispatchEvent(new Event('murillo-clinica-changed'));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}

    router.push(rutaDestino);
  }

  return (
    <div
      style={{
        maxWidth: '960px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <form
        onSubmit={entrarAClinica}
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '10px',
              fontWeight: 500,
              letterSpacing: '2.2px',
              textTransform: 'uppercase',
              color: BRAND.muted,
            }}
          >
            ACCESO A CLÍNICA · MODO LIBRE
          </div>
          <h1
            style={{
              margin: '4px 0 0',
              fontSize: '22px',
              fontWeight: 500,
              color: BRAND.primary,
            }}
          >
            Entrada a la Clínica
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: BRAND.muted }}>
            Acceso directo y libre por ahora (sin contraseña). Selecciona el
            perfil/usuario y la clínica a la que deseas entrar para trabajar con su
            agenda y datos propios.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '12px',
          }}
        >
          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Perfil / usuario (acceso libre)
            <select
              value={usuarioActual?.id || ''}
              disabled={cuentas.length === 0}
              onChange={(e) => {
                const nextU = e.target.value;
                setUsuarioId(nextU);
                const uObj = cuentas.find((x) => x.id === nextU);
                if (
                  uObj &&
                  uObj.rol !== 'GESTOR' &&
                  !(uObj.clinicasPermitidas || []).includes(clinicaElegida)
                ) {
                  const firstAllowed = clinicas.find((c) =>
                    (uObj.clinicasPermitidas || []).includes(c.id)
                  );
                  if (firstAllowed) setClinicaElegida(firstAllowed.id);
                }
              }}
              style={{
                width: '100%',
                height: '36px',
                padding: '0 10px',
                marginTop: '4px',
                fontSize: '12px',
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
                backgroundColor: BRAND.surface,
              }}
            >
              {cuentas.map((u) => {
                const count = (u.clinicasPermitidas || []).length;
                return (
                  <option key={u.id} value={u.id}>
                    {u.nombre} (
                    {u.rol === 'GESTOR'
                      ? 'Todas las clínicas'
                      : `${count} clínica(s)`}
                    )
                  </option>
                );
              })}
            </select>
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Quién entra hoy (opcional, sin clave)
            <input
              type="text"
              value={nombreLibre}
              onChange={(e) => setNombreLibre(e.target.value)}
              placeholder={usuarioActual?.nombre || 'Ej. Recepción mañana'}
              style={{
                width: '100%',
                height: '36px',
                padding: '0 10px',
                marginTop: '4px',
                fontSize: '12px',
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
                backgroundColor: BRAND.surface,
              }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Sección inicial al entrar
            <select
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              style={{
                width: '100%',
                height: '36px',
                padding: '0 10px',
                marginTop: '4px',
                fontSize: '12px',
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '6px',
                backgroundColor: BRAND.surface,
              }}
            >
              <option value="/agenda">Agenda de Citas</option>
              <option value="/pacientes">Pacientes</option>
              <option value="/presupuestos">Presupuestos</option>
              <option value="/operativa">Operativa</option>
              <option value="/clinicas">Gestión de Clínicas</option>
            </select>
          </label>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
            gap: '10px',
          }}
        >
          {clinicas.map((c) => {
            const permitido = tienePermiso(c.id);
            const isSelected = clinicaElegida === c.id;
            return (
              <div
                key={c.id}
                onClick={() => {
                  if (permitido) setClinicaElegida(c.id);
                }}
                style={{
                  border: `2px solid ${
                    isSelected && permitido ? BRAND.primary : BRAND.border
                  }`,
                  backgroundColor: !permitido
                    ? BRAND.panelBg
                    : isSelected
                    ? BRAND.softBg
                    : BRAND.surface,
                  borderRadius: '8px',
                  padding: '12px',
                  opacity: permitido ? 1 : 0.6,
                  cursor: permitido ? 'pointer' : 'not-allowed',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      color: BRAND.primary,
                    }}
                  >
                    {c.codigo}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      backgroundColor: permitido ? BRAND.soft : '#fee2e2',
                      color: permitido ? BRAND.primaryDark : '#991b1b',
                    }}
                  >
                    {permitido
                      ? isSelected
                        ? 'ELEGIDA'
                        : 'DISPONIBLE'
                      : 'SIN PERMISO'}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: BRAND.ink,
                    marginTop: '6px',
                  }}
                >
                  {c.nombre}
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: BRAND.muted,
                    marginTop: '2px',
                  }}
                >
                  {c.direccion} · {c.telefono}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={!usuarioActual}
            style={{
              height: '38px',
              padding: '0 20px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: usuarioActual ? 'pointer' : 'not-allowed',
            }}
          >
            Entrar a la clínica →
          </button>
        </div>
      </form>

      <div
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '16px 20px',
        }}
      >
        <h2
          style={{
            margin: '0 0 4px',
            fontSize: '14px',
            fontWeight: 600,
            color: BRAND.primary,
          }}
        >
          Permisos de acceso por perfil
        </h2>
        <p style={{ margin: '0 0 12px', fontSize: '11px', color: BRAND.muted }}>
          Configura si cada perfil puede entrar a todas las clínicas o solo a las
          asignadas (el acceso sigue libre sin contraseña).
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {cuentas.map((u) => {
            const esGestor = u.rol === 'GESTOR';
            const accesoTodas =
              esGestor ||
              (clinicas.length > 0 &&
                clinicas.every((c) =>
                  (u.clinicasPermitidas || []).includes(c.id)
                ));

            return (
              <div
                key={u.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: BRAND.panelBg,
                  border: `1px solid ${BRAND.border}`,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: BRAND.ink,
                    }}
                  >
                    {u.nombre}
                  </div>
                  <div style={{ fontSize: '11px', color: BRAND.muted }}>
                    {u.especialidadOrCargo}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11px',
                      cursor: esGestor ? 'default' : 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={accesoTodas}
                      disabled={esGestor}
                      onChange={() => toggleAccesoTodas(u.id)}
                      style={{ accentColor: BRAND.primary }}
                    />
                    <span>Todas las clínicas</span>
                  </label>

                  {!accesoTodas &&
                    clinicas.map((c) => (
                      <label
                        key={c.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={(u.clinicasPermitidas || []).includes(c.id)}
                          onChange={() => toggleClinicaPermiso(u.id, c.id)}
                          style={{ accentColor: BRAND.primary }}
                        />
                        <span>{c.codigo}</span>
                      </label>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default EntradaClinica;
