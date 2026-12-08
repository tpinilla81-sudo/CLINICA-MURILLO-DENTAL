'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from './ClinicasManager';
import {
  CUENTAS_INICIALES,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CUENTAS_KEY,
} from './LoginPortal';

const SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
];

type PestanaGestor = 'general' | 'profesionales';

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

export function PanelGestor() {
  const [pestana, setPestana] = useState<PestanaGestor>('general');
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [aviso, setAviso] = useState<string | null>(null);

  // Alta rápida de clínica
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');

  // Alta rápida de profesional con permisos
  const [profNombre, setProfNombre] = useState('');
  const [profCargo, setProfCargo] = useState('');
  const [profClinicas, setProfClinicas] = useState<string[]>([
    CLINICAS_INICIALES[0].id,
  ]);
  const [profSecciones, setProfSecciones] = useState<SeccionIndice[]>([
    'agenda',
    'pacientes',
  ]);

  useEffect(() => {
    try {
      const rawCli =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      let listCli: ClinicaItem[] = CLINICAS_INICIALES;
      if (rawCli) {
        const parsedCli = JSON.parse(rawCli);
        if (Array.isArray(parsedCli) && parsedCli.length > 0) {
          listCli = parsedCli;
        }
      }
      setClinicas(listCli);
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listCli));

      const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
      let listCta: CuentaAcceso[] = CUENTAS_INICIALES;
      if (rawCta) {
        const parsedCta = JSON.parse(rawCta);
        if (Array.isArray(parsedCta) && parsedCta.length > 0) {
          listCta = parsedCta;
        }
      }
      setCuentas(listCta);
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(listCta));
    } catch {
      setClinicas(CLINICAS_INICIALES);
      setCuentas(CUENTAS_INICIALES);
    }
  }, []);

  function guardarClinicas(next: ClinicaItem[]) {
    const listaSegura = next.length > 0 ? next : CLINICAS_INICIALES;
    setClinicas(listaSegura);
    try {
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listaSegura));
      localStorage.setItem('murillo_clinicas', JSON.stringify(listaSegura));
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  function guardarCuentas(next: CuentaAcceso[]) {
    const listaSegura = next.length > 0 ? next : CUENTAS_INICIALES;
    setCuentas(listaSegura);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(listaSegura));
      window.dispatchEvent(new Event('murillo-sesion-changed'));
    } catch {}
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim() || !cliTelefono.trim()) return;
    const nueva = {
      id: `clinica-${Date.now()}`,
      nombre: cliNombre.trim(),
      codigo: cliCodigo.trim() || `CL-${clinicas.length + 1}`,
      direccion: cliDireccion.trim(),
      ciudad: '',
      telefono: cliTelefono.trim(),
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      integrantes: [],
      profesionales: [],
      despachos: [
        { id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' },
      ],
    } as unknown as ClinicaItem;

    const next = [...clinicas, nueva];
    guardarClinicas(next);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nueva.id);
    } catch {}
    setCliNombre('');
    setCliCodigo('');
    setCliDireccion('');
    setCliTelefono('');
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
    guardarCuentas([...cuentas, nuevaCuenta]);
    setProfNombre('');
    setProfCargo('');
    setAviso(
      `Profesional "${nuevaCuenta.nombre}" dado de alta con sus clínicas y permisos.`
    );
  }

  function togglePermisoSeccion(cuentaId: string, sec: SeccionIndice) {
    const next = cuentas.map((c) => {
      if (c.id !== cuentaId || c.rol === 'GESTOR') return c;
      const exists = c.seccionesPermitidas.includes(sec);
      return {
        ...c,
        seccionesPermitidas: exists
          ? c.seccionesPermitidas.filter((x) => x !== sec)
          : [...c.seccionesPermitidas, sec],
      };
    });
    guardarCuentas(next);
  }

  function togglePermisoClinica(cuentaId: string, clinicaId: string) {
    const next = cuentas.map((c) => {
      if (c.id !== cuentaId || c.rol === 'GESTOR') return c;
      const exists = c.clinicasPermitidas.includes(clinicaId);
      return {
        ...c,
        clinicasPermitidas: exists
          ? c.clinicasPermitidas.filter((x) => x !== clinicaId)
          : [...c.clinicasPermitidas, clinicaId],
      };
    });
    guardarCuentas(next);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '16px 20px',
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
              letterSpacing: '2px',
              textTransform: 'uppercase',
              color: BRAND.primary,
            }}
          >
            PÁGINA INICIAL DEL GESTOR · ACCESO A TODAS LAS CLÍNICAS
          </div>
          <h1
            style={{
              margin: '3px 0 0',
              fontSize: '20px',
              fontWeight: 500,
              color: BRAND.ink,
            }}
          >
            Panel de Gestión: Clínicas, Profesionales y Permisos
          </h1>
          <p style={{ margin: '3px 0 0', fontSize: '12px', color: BRAND.muted }}>
            Da de alta clínicas, registra profesionales y decide qué clínicas y
            qué secciones del índice puede abrir cada uno.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setPestana('general')}
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 600,
              backgroundColor: pestana === 'general' ? BRAND.softBg : BRAND.panelBg,
              color: pestana === 'general' ? BRAND.primaryDark : BRAND.ink,
              border: `1px solid ${pestana === 'general' ? BRAND.primary : BRAND.borderStrong}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            General y Clínicas ({clinicas.length})
          </button>
          <button
            type="button"
            onClick={() => setPestana('profesionales')}
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 600,
              backgroundColor: pestana === 'profesionales' ? BRAND.softBg : BRAND.panelBg,
              color: pestana === 'profesionales' ? BRAND.primaryDark : BRAND.ink,
              border: `1px solid ${pestana === 'profesionales' ? BRAND.primary : BRAND.borderStrong}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Profesionales ({cuentas.length})
          </button>
          <Link
            href="/clinicas"
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 500,
              backgroundColor: BRAND.softBg,
              color: BRAND.primaryDark,
              border: `1px solid ${BRAND.soft}`,
              borderRadius: '6px',
            }}
          >
            Ficha detallada de clínicas
          </Link>
          <Link
            href="/agenda"
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 600,
              backgroundColor: BRAND.primary,
              color: '#ffffff',
              borderRadius: '6px',
            }}
          >
            Ir a Agenda →
          </Link>
        </div>
      </div>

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

      {pestana === 'general' ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '10px',
            }}
          >
            {clinicas.map((cl) => (
              <div
                key={cl.id}
                style={{
                  backgroundColor: BRAND.surface,
                  border: `1px solid ${BRAND.border}`,
                  borderRadius: '8px',
                  padding: '12px 14px',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: BRAND.primary,
                  }}
                >
                  {cl.codigo}
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: BRAND.ink,
                    marginTop: '2px',
                  }}
                >
                  {cl.nombre}
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: BRAND.muted,
                    marginTop: '2px',
                  }}
                >
                  {cl.direccion || cl.ciudad || 'Sin dirección'}
                  {cl.telefono ? ` · ${cl.telefono}` : ''}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '14px',
            }}
          >
            {/* Alta de clínica */}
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
              <h2
                style={{
                  margin: 0,
                  fontSize: '14px',
                  fontWeight: 600,
                  color: BRAND.primary,
                }}
              >
                + Dar de alta clínica
              </h2>
              <input
                type="text"
                value={cliNombre}
                onChange={(e) => setCliNombre(e.target.value)}
                placeholder="Nombre de la clínica *"
                required
                style={inputStyle}
              />
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
                <input
                  type="text"
                  value={cliCodigo}
                  onChange={(e) => setCliCodigo(e.target.value)}
                  placeholder="Código (ej. ZAZ-03)"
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
                Guardar clínica
              </button>
            </form>

            {/* Alta de profesional y asignación de permisos */}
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
              <h2
                style={{
                  margin: 0,
                  fontSize: '14px',
                  fontWeight: 600,
                  color: BRAND.primary,
                }}
              >
                + Dar de alta profesional y permisos
              </h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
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
                  placeholder="Especialidad / cargo"
                  style={inputStyle}
                />
              </div>

              <div>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: BRAND.muted,
                    marginBottom: '4px',
                  }}
                >
                  Clínicas permitidas:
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
                            prev.includes(cl.id)
                              ? prev.filter((x) => x !== cl.id)
                              : [...prev, cl.id]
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
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: BRAND.muted,
                    marginBottom: '4px',
                  }}
                >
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
                            prev.includes(s.id)
                              ? prev.filter((x) => x !== s.id)
                              : [...prev, s.id]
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
                Guardar profesional
              </button>
            </form>
          </div>
        </>
      ) : (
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
          <h2
            style={{
              margin: 0,
              fontSize: '14px',
              fontWeight: 600,
              color: BRAND.primary,
            }}
          >
            + Alta de nuevo profesional
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '10px',
            }}
          >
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
              placeholder="Especialidad / cargo"
              style={inputStyle}
            />
          </div>

          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: BRAND.muted,
                marginBottom: '4px',
              }}
            >
              Clínicas asignadas:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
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
                        prev.includes(cl.id)
                          ? prev.filter((x) => x !== cl.id)
                          : [...prev, cl.id]
                      )
                    }
                    style={{ accentColor: BRAND.primary }}
                  />
                  <span>
                    {cl.codigo} · {cl.nombre}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: BRAND.muted,
                marginBottom: '4px',
              }}
            >
              Secciones permitidas:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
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
                        prev.includes(s.id)
                          ? prev.filter((x) => x !== s.id)
                          : [...prev, s.id]
                      )
                    }
                    style={{ accentColor: BRAND.primary }}
                  />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <button
              type="submit"
              style={{
                height: '34px',
                padding: '0 16px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: BRAND.primary,
                color: '#ffffff',
                border: `1px solid ${BRAND.primaryDark}`,
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              Dar de alta profesional
            </button>
          </div>
        </form>
      )}

      {/* Tabla editable de permisos por profesional */}
      <div
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '16px',
        }}
      >
        <h2
          style={{
            margin: '0 0 10px',
            fontSize: '14px',
            fontWeight: 600,
            color: BRAND.primary,
          }}
        >
          Permisos activos de profesionales y cuentas
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {cuentas.map((c) => (
            <div
              key={c.id}
              style={{
                padding: '12px',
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
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: BRAND.ink,
                  }}
                >
                  {c.nombre}{' '}
                  <span
                    style={{
                      fontSize: '10px',
                      color: BRAND.primary,
                      textTransform: 'uppercase',
                    }}
                  >
                    ({c.rol})
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: BRAND.muted }}>
                  {c.especialidadOrCargo}
                </div>
              </div>

              {c.rol === 'GESTOR' ? (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: BRAND.primaryDark,
                  }}
                >
                  Acceso total a todas las clínicas y secciones
                </span>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                  <div>
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: BRAND.muted,
                      }}
                    >
                      Clínicas:
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginTop: '3px',
                      }}
                    >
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
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: BRAND.muted,
                      }}
                    >
                      Índice:
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginTop: '3px',
                      }}
                    >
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
    </div>
  );
}
