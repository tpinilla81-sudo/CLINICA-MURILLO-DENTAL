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
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
  STORAGE_SESION_ACTIVA_KEY,
} from '@/components/LoginPortal';

const SECCIONES: { id: SeccionIndice; label: string; href: string; desc: string }[] = [
  { id: 'agenda', label: 'Agenda', href: '/agenda', desc: 'Citas y horarios de la clínica' },
  { id: 'pacientes', label: 'Pacientes', href: '/pacientes', desc: 'Ficha y seguimiento de pacientes' },
  { id: 'presupuestos', label: 'Presupuestos', href: '/presupuestos', desc: 'Tratamientos y presupuestos' },
  { id: 'operativa', label: 'Operativa', href: '/operativa', desc: 'Gestión operativa diaria' },
  { id: 'clinicas', label: 'Clínicas', href: '/clinicas', desc: 'Datos de sede, equipo y despachos' },
];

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
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

const inputStyle: React.CSSProperties = {
  height: '34px',
  padding: '0 10px',
  fontSize: '12px',
  color: BRAND.ink,
  backgroundColor: BRAND.surface,
  border: `1px solid ${BRAND.borderStrong}`,
  borderRadius: '6px',
  width: '100%',
};

export default function PaginaPrincipalUnica() {
  const router = useRouter();

  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [cuentaId, setCuentaId] = useState<string>(CUENTAS_INICIALES[0].id);
  const [clinicaId, setClinicaId] = useState<string>(CLINICAS_INICIALES[0].id);
  const [aviso, setAviso] = useState<string | null>(null);

  // Alta rápida de clínica (gestor)
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');

  // Alta rápida de profesional y permisos (gestor)
  const [profNombre, setProfNombre] = useState('');
  const [profCargo, setProfCargo] = useState('');
  const [profClinicas, setProfClinicas] = useState<string[]>([CLINICAS_INICIALES[0].id]);
  const [profSecciones, setProfSecciones] = useState<SeccionIndice[]>(['agenda', 'pacientes']);

  useEffect(() => {
    try {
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
        if (parsed.clinicaId && validCli.some((cl) => cl.id === parsed.clinicaId)) {
          setClinicaId(parsed.clinicaId);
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

  useEffect(() => {
    if (!clinicasPermitidas.length) return;
    if (!clinicasPermitidas.some((cl) => cl.id === clinicaId)) {
      setClinicaId(clinicasPermitidas[0].id);
    }
  }, [clinicasPermitidas, clinicaId]);

  const seccionesPermitidas = useMemo(() => {
    if (!cuentaActual) return [];
    if (cuentaActual.rol === 'GESTOR') return SECCIONES;
    return SECCIONES.filter((s) => cuentaActual.seccionesPermitidas.includes(s.id));
  }, [cuentaActual]);

  function persistirSesion(targetClinicaId: string) {
    try {
      localStorage.setItem(
        STORAGE_SESION_ACTIVA_KEY,
        JSON.stringify({
          cuentaId: cuentaActual.id,
          rol: cuentaActual.rol,
          nombre: cuentaActual.nombre,
          clinicaId: targetClinicaId,
        })
      );
      if (targetClinicaId) {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, targetClinicaId);
      }
      window.dispatchEvent(new Event('murillo-clinica-changed'));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
  }

  function entrarAseccion(ruta: string) {
    const targetClinica =
      clinicasPermitidas.find((cl) => cl.id === clinicaId)?.id ||
      clinicasPermitidas[0]?.id ||
      '';
    persistirSesion(targetClinica);
    router.push(ruta);
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim() || !cliTelefono.trim()) return;
    const nueva: ClinicaItem = {
      id: `clinica-${Date.now()}`,
      nombre: cliNombre.trim(),
      codigo: cliCodigo.trim() || `CL-${clinicas.length + 1}`,
      direccion: cliDireccion.trim(),
      ciudad: '',
      telefono: cliTelefono.trim(),
      horaInicio: 9,
      horaFin: 20,
      integrantes: [],
      profesionales: [],
      despachos: [{ id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' }],
    };
    const next = [...clinicas, nueva];
    setClinicas(next);
    setClinicaId(nueva.id);
    try {
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(next));
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nueva.id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
    setCliNombre('');
    setCliCodigo('');
    setCliTelefono('');
    setCliDireccion('');
    setAviso(`Clínica "${nueva.nombre}" dada de alta.`);
  }

  function altaProfesional(e: React.FormEvent) {
    e.preventDefault();
    if (!profNombre.trim()) return;
    const nuevaCuenta: CuentaAcceso = {
      id: `cuenta-${Date.now()}`,
      nombre: profNombre.trim(),
      rol: 'PROFESIONAL',
      especialidadOrCargo: profCargo.trim() || 'Odontología',
      clinicasPermitidas: profClinicas,
      seccionesPermitidas: profSecciones,
    };
    const next = [...cuentas, nuevaCuenta];
    setCuentas(next);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
    setProfNombre('');
    setProfCargo('');
    setAviso(`Profesional "${nuevaCuenta.nombre}" dado de alta con sus clínicas y permisos.`);
  }

  function togglePermisoClinica(cId: string, clId: string) {
    const next = cuentas.map((c) => {
      if (c.id !== cId || c.rol === 'GESTOR') return c;
      const exists = c.clinicasPermitidas.includes(clId);
      return {
        ...c,
        clinicasPermitidas: exists
          ? c.clinicasPermitidas.filter((x) => x !== clId)
          : [...c.clinicasPermitidas, clId],
      };
    });
    setCuentas(next);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
  }

  function togglePermisoSeccion(cId: string, sec: SeccionIndice) {
    const next = cuentas.map((c) => {
      if (c.id !== cId || c.rol === 'GESTOR') return c;
      const exists = c.seccionesPermitidas.includes(sec);
      return {
        ...c,
        seccionesPermitidas: exists
          ? c.seccionesPermitidas.filter((x) => x !== sec)
          : [...c.seccionesPermitidas, sec],
      };
    });
    setCuentas(next);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
  }

  const primeraSeccion = seccionesPermitidas[0]?.href || '/agenda';

  return (
    <div
      style={{
        fontFamily: BRAND.font,
        maxWidth: '1040px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      {/* Bloque 1: Cabecera y Login libre */}
      <section
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '10px',
                fontWeight: 600,
                letterSpacing: '2.2px',
                textTransform: 'uppercase',
                color: BRAND.primary,
              }}
            >
              CLÍNICA DENTAL DR. PABLO MURILLO · ACCESO LIBRE
            </div>
            <h1
              style={{
                margin: '4px 0 0',
                fontSize: '22px',
                fontWeight: 500,
                color: BRAND.ink,
              }}
            >
              Entrada Principal y Acceso a Clínicas
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: BRAND.muted }}>
              Elige si entras como <strong>Gestor</strong> (todas las clínicas, altas y permisos) o como <strong>Profesional</strong> (tu clínica y secciones permitidas).
            </p>
          </div>

          <button
            type="button"
            onClick={() => entrarAseccion(primeraSeccion)}
            disabled={!clinicasPermitidas.length}
            style={{
              height: '38px',
              padding: '0 20px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Entrar a la clínica →
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
          }}
        >
          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Quién entra (login libre)
            <select
              value={cuentaId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCuentaId(nextId);
                const cta = cuentas.find((x) => x.id === nextId);
                if (cta) {
                  try {
                    localStorage.setItem(
                      STORAGE_SESION_ACTIVA_KEY,
                      JSON.stringify({
                        cuentaId: cta.id,
                        rol: cta.rol,
                        nombre: cta.nombre,
                        clinicaId,
                      })
                    );
                    window.dispatchEvent(new Event('murillo-sesion-changed'));
                  } catch {}
                }
              }}
              style={{ ...inputStyle, height: '36px', marginTop: '5px' }}
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.rol === 'GESTOR' ? 'Gestor · Todas las clínicas' : 'Profesional'})
                </option>
              ))}
            </select>
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Clínica a la que entras
            <select
              value={clinicaId}
              onChange={(e) => {
                const nextCli = e.target.value;
                setClinicaId(nextCli);
                persistirSesion(nextCli);
              }}
              disabled={!clinicasPermitidas.length}
              style={{ ...inputStyle, height: '36px', marginTop: '5px' }}
            >
              {clinicasPermitidas.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.codigo} · {cl.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Accesos permitidos del usuario seleccionado */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '10px',
          }}
        >
          {seccionesPermitidas.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => entrarAseccion(sec.href)}
              style={{
                textAlign: 'left',
                padding: '12px',
                backgroundColor: BRAND.softBg,
                border: `1px solid ${BRAND.soft}`,
                borderRadius: '8px',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 600, color: BRAND.primaryDark }}>
                {sec.label} →
              </div>
              <div style={{ fontSize: '11px', color: BRAND.muted, marginTop: '2px' }}>
                {sec.desc}
              </div>
            </button>
          ))}
        </div>
      </section>

      {aviso && (
        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            color: BRAND.primaryDark,
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 500,
          }}
        >
          {aviso}
        </div>
      )}

      {/* Bloque 2: Si es GESTOR, aquí mismo da de alta clínicas, profesionales y permisos */}
      {cuentaActual?.rol === 'GESTOR' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '14px',
            }}
          >
            <form
              onSubmit={altaClinica}
              style={{
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.border}`,
                borderRadius: '8px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: BRAND.primary }}>
                Gestor · Dar de alta clínica
              </h2>
              <input
                type="text"
                value={cliNombre}
                onChange={(e) => setCliNombre(e.target.value)}
                placeholder="Nombre de la clínica *"
                required
                style={inputStyle}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input
                  type="text"
                  value={cliCodigo}
                  onChange={(e) => setCliCodigo(e.target.value)}
                  placeholder="Código (ej. NAV-01)"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={cliTelefono}
                  onChange={(e) => setCliTelefono(e.target.value)}
                  placeholder="Teléfono *"
                  required
                  style={inputStyle}
                />
              </div>
              <input
                type="text"
                value={cliDireccion}
                onChange={(e) => setCliDireccion(e.target.value)}
                placeholder="Dirección"
                style={inputStyle}
              />
              <button
                type="submit"
                style={{
                  height: '34px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: BRAND.primary,
                  color: '#ffffff',
                  border: `1px solid ${BRAND.primaryDark}`,
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Añadir clínica
              </button>
            </form>

            <form
              onSubmit={altaProfesional}
              style={{
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.border}`,
                borderRadius: '8px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: BRAND.primary }}>
                Gestor · Dar de alta profesional y permisos
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input
                  type="text"
                  value={profNombre}
                  onChange={(e) => setProfNombre(e.target.value)}
                  placeholder="Nombre del profesional *"
                  required
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={profCargo}
                  onChange={(e) => setProfCargo(e.target.value)}
                  placeholder="Especialidad / puesto"
                  style={inputStyle}
                />
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: BRAND.muted, marginBottom: '4px' }}>
                  Clínicas a las que puede entrar:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {clinicas.map((cl) => (
                    <label
                      key={cl.id}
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
                        checked={profClinicas.includes(cl.id)}
                        onChange={() =>
                          setProfClinicas((prev) =>
                            prev.includes(cl.id) ? prev.filter((x) => x !== cl.id) : [...prev, cl.id]
                          )
                        }
                        style={{ accentColor: BRAND.primary }}
                      />
                      <span>{cl.codigo}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: BRAND.muted, marginBottom: '4px' }}>
                  Espacios del índice permitidos:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {SECCIONES.map((s) => (
                    <label
                      key={s.id}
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
                        checked={profSecciones.includes(s.id)}
                        onChange={() =>
                          setProfSecciones((prev) =>
                            prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                          )
                        }
                        style={{ accentColor: BRAND.primary }}
                      />
                      <span>{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                style={{
                  height: '34px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: BRAND.primary,
                  color: '#ffffff',
                  border: `1px solid ${BRAND.primaryDark}`,
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Añadir profesional
              </button>
            </form>
          </div>

          <div
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '8px',
              padding: '16px',
            }}
          >
            <h2 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 600, color: BRAND.primary }}>
              Permisos por profesional
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {cuentas.map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '6px',
                    backgroundColor: BRAND.panelBg,
                    border: `1px solid ${BRAND.border}`,
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}>
                      {c.nombre} ({c.rol === 'GESTOR' ? 'Gestor' : 'Profesional'})
                    </div>
                    <div style={{ fontSize: '11px', color: BRAND.muted }}>{c.especialidadOrCargo}</div>
                  </div>

                  {c.rol === 'GESTOR' ? (
                    <span style={{ fontSize: '11px', fontWeight: 600, color: BRAND.primaryDark }}>
                      Acceso a todas las clínicas y secciones
                    </span>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                      <div>
                        <div style={{ fontSize: '10px', fontWeight: 600, color: BRAND.muted }}>Clínicas:</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                          {clinicas.map((cl) => (
                            <label
                              key={cl.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={c.clinicasPermitidas.includes(cl.id)}
                                onChange={() => togglePermisoClinica(c.id, cl.id)}
                                style={{ accentColor: BRAND.primary }}
                              />
                              <span>{cl.codigo}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '10px', fontWeight: 600, color: BRAND.muted }}>Índice:</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                          {SECCIONES.map((s) => (
                            <label
                              key={s.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={c.seccionesPermitidas.includes(s.id)}
                                onChange={() => togglePermisoSeccion(c.id, s.id)}
                                style={{ accentColor: BRAND.primary }}
                              />
                              <span>{s.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
