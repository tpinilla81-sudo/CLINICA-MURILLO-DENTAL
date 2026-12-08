'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CUENTAS_KEY,
} from '@/lib/datosClinica';

const SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
];

export type VistaGestor = 'clinicas' | 'profesionales';

interface PanelGestorProps {
  vistaInicial?: VistaGestor;
}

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

function leerVistaDesdeUrl(defecto: VistaGestor): VistaGestor {
  if (typeof window === 'undefined') return defecto;
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  if (tab === 'profesionales') return 'profesionales';
  if (tab === 'clinicas') return 'clinicas';
  return defecto;
}

export function PanelGestor({ vistaInicial = 'clinicas' }: PanelGestorProps) {
  const [vista, setVista] = useState<VistaGestor>(() =>
    leerVistaDesdeUrl(vistaInicial)
  );
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [aviso, setAviso] = useState<string | null>(null);

  // Alta clínica
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliCiudad, setCliCiudad] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');

  // Edición clínica seleccionada
  const [editClinicaId, setEditClinicaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [editNombre, setEditNombre] = useState(CLINICAS_INICIALES[0].nombre);
  const [editCodigo, setEditCodigo] = useState(CLINICAS_INICIALES[0].codigo);
  const [editCiudad, setEditCiudad] = useState(CLINICAS_INICIALES[0].ciudad);
  const [editDireccion, setEditDireccion] = useState(
    CLINICAS_INICIALES[0].direccion
  );
  const [editTelefono, setEditTelefono] = useState(
    CLINICAS_INICIALES[0].telefono
  );
  const [editHoraInicio, setEditHoraInicio] = useState<number>(
    CLINICAS_INICIALES[0].horaInicio
  );
  const [editHoraFin, setEditHoraFin] = useState<number>(
    CLINICAS_INICIALES[0].horaFin
  );

  // Alta profesional y cuenta
  const [profNombre, setProfNombre] = useState('');
  const [profCargo, setProfCargo] = useState('');
  const [profRol, setProfRol] = useState<'PROFESIONAL' | 'GESTOR'>('PROFESIONAL');
  const [profPassword, setProfPassword] = useState('');
  const [profClinicas, setProfClinicas] = useState<string[]>([
    CLINICAS_INICIALES[0].id,
  ]);
  const [profSecciones, setProfSecciones] = useState<SeccionIndice[]>([
    'agenda',
    'pacientes',
  ]);

  const cargarFormularioEdicion = useCallback((cl: ClinicaItem) => {
    setEditClinicaId(cl.id);
    setEditNombre(cl.nombre);
    setEditCodigo(cl.codigo);
    setEditCiudad(cl.ciudad || '');
    setEditDireccion(cl.direccion || '');
    setEditTelefono(cl.telefono || '');
    setEditHoraInicio(typeof cl.horaInicio === 'number' ? cl.horaInicio : 9);
    setEditHoraFin(typeof cl.horaFin === 'number' ? cl.horaFin : 20);
  }, []);

  useEffect(() => {
    setVista(leerVistaDesdeUrl(vistaInicial));

    function onUrlChange() {
      setVista(leerVistaDesdeUrl(vistaInicial));
      setAviso(null);
    }

    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('murillo-gestor-vista-changed', onUrlChange);
    return () => {
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('murillo-gestor-vista-changed', onUrlChange);
    };
  }, [vistaInicial]);

  useEffect(() => {
    try {
      const rawCli =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      let listCli: ClinicaItem[] = CLINICAS_INICIALES;
      if (rawCli) {
        const parsedCli = JSON.parse(rawCli);
        if (Array.isArray(parsedCli) && parsedCli.length > 0) {
          listCli = parsedCli.map((item: Partial<ClinicaItem>, idx: number) => ({
            ...CLINICAS_INICIALES[idx % CLINICAS_INICIALES.length],
            ...item,
            horaInicio:
              typeof item.horaInicio === 'number' ? item.horaInicio : 9,
            horaFin: typeof item.horaFin === 'number' ? item.horaFin : 20,
            profesionales: Array.isArray(item.profesionales)
              ? item.profesionales
              : [],
            despachos:
              Array.isArray(item.despachos) && item.despachos.length > 0
                ? item.despachos
                : [{ id: `gab-${idx + 1}`, nombre: 'Gabinete 1', tipo: 'General' }],
          }));
        }
      }
      setClinicas(listCli);
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listCli));

      const savedActiva =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      const activaValida =
        savedActiva && listCli.some((c) => c.id === savedActiva)
          ? savedActiva
          : listCli[0]?.id || CLINICAS_INICIALES[0].id;
      setClinicaActivaId(activaValida);

      const clInicial =
        listCli.find((c) => c.id === activaValida) || listCli[0];
      if (clInicial) {
        cargarFormularioEdicion(clInicial);
      }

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
  }, [cargarFormularioEdicion]);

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

  function seleccionarClinicaActiva(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      localStorage.setItem('murillo_clinica_activa', id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
    setAviso('Clínica activa actualizada.');
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim()) return;
    const nueva: ClinicaItem = {
      id: `clinica-${Date.now()}`,
      nombre: cliNombre.trim(),
      codigo:
        cliCodigo.trim().toUpperCase() || `CL-${clinicas.length + 1}`,
      ciudad: cliCiudad.trim(),
      direccion: cliDireccion.trim(),
      telefono: cliTelefono.trim(),
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      profesionales: [],
      despachos: [
        { id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' },
      ],
      integrantes: [],
    };
    const next = [...clinicas, nueva];
    guardarClinicas(next);
    seleccionarClinicaActiva(nueva.id);
    cargarFormularioEdicion(nueva);
    setCliNombre('');
    setCliCodigo('');
    setCliCiudad('');
    setCliDireccion('');
    setCliTelefono('');
    setAviso(`Clínica "${nueva.nombre}" dada de alta.`);
  }

  function guardarEdicionClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!editClinicaId || !editNombre.trim()) return;
    const next = clinicas.map((c) =>
      c.id === editClinicaId
        ? {
            ...c,
            nombre: editNombre.trim(),
            codigo: editCodigo.trim().toUpperCase() || c.codigo,
            ciudad: editCiudad.trim(),
            direccion: editDireccion.trim(),
            telefono: editTelefono.trim(),
            horaInicio: Number(editHoraInicio) || 9,
            horaFin: Number(editHoraFin) || 20,
          }
        : c
    );
    guardarClinicas(next);
    setAviso(`Datos de "${editNombre.trim()}" actualizados.`);
  }

  function altaProfesional(e: React.FormEvent) {
    e.preventDefault();
    if (!profNombre.trim()) return;
    const nuevaCuenta: CuentaAcceso = {
      id: `cuenta-${Date.now()}`,
      nombre: profNombre.trim(),
      rol: profRol,
      especialidadOrCargo:
        profCargo.trim() ||
        (profRol === 'GESTOR' ? 'Gestión Multiclínica' : 'Odontología'),
      password: profPassword,
      activo: true,
      clinicasPermitidas: profRol === 'GESTOR' ? [] : profClinicas,
      seccionesPermitidas:
        profRol === 'GESTOR'
          ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
          : profSecciones,
    };
    guardarCuentas([...cuentas, nuevaCuenta]);
    setProfNombre('');
    setProfCargo('');
    setProfPassword('');
    setAviso(
      `Cuenta "${nuevaCuenta.nombre}" (${nuevaCuenta.rol}) guardada con sus permisos.`
    );
  }

  function actualizarPasswordCuenta(cuentaId: string, nuevaPass: string) {
    const next = cuentas.map((c) =>
      c.id === cuentaId ? { ...c, password: nuevaPass } : c
    );
    guardarCuentas(next);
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
        }}
      >
        <div
          style={{
            fontSize: '10px',
            fontWeight: 600,
            letterSpacing: '2px',
            textTransform: 'uppercase',
            color: BRAND.primary,
          }}
        >
          PANEL DE GESTOR ·{' '}
          {vista === 'clinicas' ? 'CLÍNICAS' : 'PROFESIONALES Y CUENTAS'}
        </div>
        <h1
          style={{
            margin: '3px 0 0',
            fontSize: '20px',
            fontWeight: 600,
            color: BRAND.ink,
          }}
        >
          {vista === 'clinicas'
            ? 'Gestión y alta de clínicas'
            : 'Profesionales, cuentas, contraseñas y permisos'}
        </h1>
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

      {vista === 'clinicas' ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: '12px',
            }}
          >
            {clinicas.map((cl) => {
              const esActiva = cl.id === clinicaActivaId;
              const enEdicion = cl.id === editClinicaId;
              return (
                <div
                  key={cl.id}
                  style={{
                    backgroundColor: BRAND.surface,
                    border: `1px solid ${esActiva ? BRAND.primary : BRAND.border}`,
                    borderRadius: '8px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor: esActiva ? BRAND.primary : BRAND.softBg,
                        color: esActiva ? '#ffffff' : BRAND.primaryDark,
                      }}
                    >
                      {cl.codigo} {esActiva ? '· ACTIVA' : ''}
                    </span>
                    <span style={{ fontSize: '11px', color: BRAND.muted }}>
                      {cl.horaInicio}:00 - {cl.horaFin}:00
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: BRAND.ink,
                    }}
                  >
                    {cl.nombre}
                  </div>
                  <div style={{ fontSize: '11px', color: BRAND.muted }}>
                    {cl.ciudad ? `${cl.ciudad} · ` : ''}
                    {cl.direccion || 'Sin dirección'}
                  </div>
                  {cl.telefono && (
                    <div style={{ fontSize: '11px', color: BRAND.muted }}>
                      Tel: {cl.telefono}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                    <button
                      type="button"
                      onClick={() => seleccionarClinicaActiva(cl.id)}
                      style={{
                        flex: 1,
                        height: '30px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        backgroundColor: esActiva ? BRAND.softBg : BRAND.primary,
                        color: esActiva ? BRAND.primaryDark : '#ffffff',
                        border: `1px solid ${
                          esActiva ? BRAND.soft : BRAND.primaryDark
                        }`,
                      }}
                    >
                      {esActiva ? 'Activa' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => cargarFormularioEdicion(cl)}
                      style={{
                        flex: 1,
                        height: '30px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        backgroundColor: enEdicion ? BRAND.softBg : BRAND.panelBg,
                        color: BRAND.ink,
                        border: `1px solid ${BRAND.borderStrong}`,
                      }}
                    >
                      Editar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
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
                  placeholder="Código (ej. TUD)"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={cliTelefono}
                  onChange={(e) => setCliTelefono(e.target.value)}
                  placeholder="Teléfono"
                  style={inputStyle}
                />
              </div>
              <input
                type="text"
                value={cliCiudad}
                onChange={(e) => setCliCiudad(e.target.value)}
                placeholder="Ciudad"
                style={inputStyle}
              />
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
                Guardar nueva clínica
              </button>
            </form>

            <form
              onSubmit={guardarEdicionClinica}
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
                Editar datos de clínica
              </h2>
              <select
                value={editClinicaId}
                onChange={(e) => {
                  const found = clinicas.find((c) => c.id === e.target.value);
                  if (found) cargarFormularioEdicion(found);
                }}
                style={inputStyle}
              >
                {clinicas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={editNombre}
                onChange={(e) => setEditNombre(e.target.value)}
                placeholder="Nombre *"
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
                  value={editCodigo}
                  onChange={(e) => setEditCodigo(e.target.value)}
                  placeholder="Código"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={editTelefono}
                  onChange={(e) => setEditTelefono(e.target.value)}
                  placeholder="Teléfono"
                  style={inputStyle}
                />
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
                <input
                  type="text"
                  value={editCiudad}
                  onChange={(e) => setEditCiudad(e.target.value)}
                  placeholder="Ciudad"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={editDireccion}
                  onChange={(e) => setEditDireccion(e.target.value)}
                  placeholder="Dirección"
                  style={inputStyle}
                />
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={editHoraInicio}
                  onChange={(e) => setEditHoraInicio(Number(e.target.value))}
                  placeholder="Hora inicio"
                  style={inputStyle}
                />
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={editHoraFin}
                  onChange={(e) => setEditHoraFin(Number(e.target.value))}
                  placeholder="Hora fin"
                  style={inputStyle}
                />
              </div>
              <button
                type="submit"
                style={{
                  height: '34px',
                  fontSize: '12px',
                  fontWeight: 600,
                  backgroundColor: BRAND.primaryDark,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Guardar cambios de clínica
              </button>
            </form>
          </div>
        </>
      ) : (
        <>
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
              + Dar de alta profesional / cuenta y permisos
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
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
              <select
                value={profRol}
                onChange={(e) =>
                  setProfRol(
                    e.target.value === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL'
                  )
                }
                style={inputStyle}
              >
                <option value="PROFESIONAL">Profesional</option>
                <option value="GESTOR">Gestor</option>
              </select>
              <input
                type="text"
                value={profPassword}
                onChange={(e) => setProfPassword(e.target.value)}
                placeholder="Contraseña (opcional)"
                style={inputStyle}
              />
            </div>

            {profRol === 'PROFESIONAL' && (
              <>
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
              </>
            )}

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
              Guardar profesional y cuenta
            </button>
          </form>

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

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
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
                    gap: '12px',
                  }}
                >
                  <div style={{ minWidth: '180px' }}>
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

                  <div style={{ width: '160px' }}>
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: BRAND.muted,
                        marginBottom: '2px',
                      }}
                    >
                      Contraseñause client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CUENTAS_KEY,
} from '@/lib/datosClinica';

const SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
];

type SeccionGestor = 'clinicas' | 'profesionales';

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
  const [seccionActiva, setSeccionActiva] = useState<SeccionGestor>('clinicas');
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);
  const [aviso, setAviso] = useState<string | null>(null);

  // Alta clínica
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliCiudad, setCliCiudad] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');

  // Edición clínica seleccionada
  const [editClinicaId, setEditClinicaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [editNombre, setEditNombre] = useState(CLINICAS_INICIALES[0].nombre);
  const [editCodigo, setEditCodigo] = useState(CLINICAS_INICIALES[0].codigo);
  const [editCiudad, setEditCiudad] = useState(CLINICAS_INICIALES[0].ciudad);
  const [editDireccion, setEditDireccion] = useState(
    CLINICAS_INICIALES[0].direccion
  );
  const [editTelefono, setEditTelefono] = useState(
    CLINICAS_INICIALES[0].telefono
  );
  const [editHoraInicio, setEditHoraInicio] = useState<number>(
    CLINICAS_INICIALES[0].horaInicio
  );
  const [editHoraFin, setEditHoraFin] = useState<number>(
    CLINICAS_INICIALES[0].horaFin
  );

  // Alta profesional y cuenta
  const [profNombre, setProfNombre] = useState('');
  const [profCargo, setProfCargo] = useState('');
  const [profRol, setProfRol] = useState<'PROFESIONAL' | 'GESTOR'>('PROFESIONAL');
  const [profPassword, setProfPassword] = useState('');
  const [profClinicas, setProfClinicas] = useState<string[]>([
    CLINICAS_INICIALES[0].id,
  ]);
  const [profSecciones, setProfSecciones] = useState<SeccionIndice[]>([
    'agenda',
    'pacientes',
  ]);

  const cargarFormularioEdicion = useCallback((cl: ClinicaItem) => {
    setEditClinicaId(cl.id);
    setEditNombre(cl.nombre);
    setEditCodigo(cl.codigo);
    setEditCiudad(cl.ciudad || '');
    setEditDireccion(cl.direccion || '');
    setEditTelefono(cl.telefono || '');
    setEditHoraInicio(typeof cl.horaInicio === 'number' ? cl.horaInicio : 9);
    setEditHoraFin(typeof cl.horaFin === 'number' ? cl.horaFin : 20);
  }, []);

  useEffect(() => {
    try {
      const rawCli =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      let listCli: ClinicaItem[] = CLINICAS_INICIALES;
      if (rawCli) {
        const parsedCli = JSON.parse(rawCli);
        if (Array.isArray(parsedCli) && parsedCli.length > 0) {
          listCli = parsedCli.map((item: Partial<ClinicaItem>, idx: number) => ({
            ...CLINICAS_INICIALES[idx % CLINICAS_INICIALES.length],
            ...item,
            horaInicio:
              typeof item.horaInicio === 'number' ? item.horaInicio : 9,
            horaFin: typeof item.horaFin === 'number' ? item.horaFin : 20,
            profesionales: Array.isArray(item.profesionales)
              ? item.profesionales
              : [],
            despachos:
              Array.isArray(item.despachos) && item.despachos.length > 0
                ? item.despachos
                : [{ id: `gab-${idx + 1}`, nombre: 'Gabinete 1', tipo: 'General' }],
          }));
        }
      }
      setClinicas(listCli);
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listCli));

      const savedActiva =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      const activaValida =
        savedActiva && listCli.some((c) => c.id === savedActiva)
          ? savedActiva
          : listCli[0]?.id || CLINICAS_INICIALES[0].id;
      setClinicaActivaId(activaValida);

      const clInicial =
        listCli.find((c) => c.id === activaValida) || listCli[0];
      if (clInicial) {
        cargarFormularioEdicion(clInicial);
      }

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
  }, [cargarFormularioEdicion]);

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

  function seleccionarClinicaActiva(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      localStorage.setItem('murillo_clinica_activa', id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
    setAviso('Clínica activa actualizada.');
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim()) return;
    const nueva: ClinicaItem = {
      id: `clinica-${Date.now()}`,
      nombre: cliNombre.trim(),
      codigo:
        cliCodigo.trim().toUpperCase() || `CL-${clinicas.length + 1}`,
      ciudad: cliCiudad.trim(),
      direccion: cliDireccion.trim(),
      telefono: cliTelefono.trim(),
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      profesionales: [],
      despachos: [
        { id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' },
      ],
      integrantes: [],
    };
    const next = [...clinicas, nueva];
    guardarClinicas(next);
    seleccionarClinicaActiva(nueva.id);
    cargarFormularioEdicion(nueva);
    setCliNombre('');
    setCliCodigo('');
    setCliCiudad('');
    setCliDireccion('');
    setCliTelefono('');
    setAviso(`Clínica "${nueva.nombre}" dada de alta.`);
  }

  function guardarEdicionClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!editClinicaId || !editNombre.trim()) return;
    const next = clinicas.map((c) =>
      c.id === editClinicaId
        ? {
            ...c,
            nombre: editNombre.trim(),
            codigo: editCodigo.trim().toUpperCase() || c.codigo,
            ciudad: editCiudad.trim(),
            direccion: editDireccion.trim(),
            telefono: editTelefono.trim(),
            horaInicio: Number(editHoraInicio) || 9,
            horaFin: Number(editHoraFin) || 20,
          }
        : c
    );
    guardarClinicas(next);
    setAviso(`Datos de "${editNombre.trim()}" actualizados.`);
  }

  function altaProfesional(e: React.FormEvent) {
    e.preventDefault();
    if (!profNombre.trim()) return;
    const nuevaCuenta: CuentaAcceso = {
      id: `cuenta-${Date.now()}`,
      nombre: profNombre.trim(),
      rol: profRol,
      especialidadOrCargo:
        profCargo.trim() ||
        (profRol === 'GESTOR' ? 'Gestión Multiclínica' : 'Odontología'),
      password: profPassword,
      activo: true,
      clinicasPermitidas: profRol === 'GESTOR' ? [] : profClinicas,
      seccionesPermitidas:
        profRol === 'GESTOR'
          ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
          : profSecciones,
    };
    guardarCuentas([...cuentas, nuevaCuenta]);
    setProfNombre('');
    setProfCargo('');
    setProfPassword('');
    setAviso(
      `Cuenta "${nuevaCuenta.nombre}" (${nuevaCuenta.rol}) guardada con sus permisos.`
    );
  }

  function actualizarPasswordCuenta(cuentaId: string, nuevaPass: string) {
    const next = cuentas.map((c) =>
      c.id === cuentaId ? { ...c, password: nuevaPass } : c
    );
    guardarCuentas(next);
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
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(210px, 250px) 1fr',
        gap: '16px',
        alignItems: 'start',
      }}
    >
      {/* PANEL IZQUIERDO (ÍNDICE DEL GESTOR): CLÍNICAS Y PROFESIONALES */}
      <aside
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          position: 'sticky',
          top: '16px',
        }}
      >
        <div
          style={{
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '2px',
            textTransform: 'uppercase',
            color: BRAND.primary,
          }}
        >
          ÍNDICE · GESTOR
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <button
            type="button"
            onClick={() => {
              setSeccionActiva('clinicas');
              setAviso(null);
            }}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              backgroundColor:
                seccionActiva === 'clinicas' ? BRAND.softBg : BRAND.panelBg,
              color:
                seccionActiva === 'clinicas' ? BRAND.primaryDark : BRAND.ink,
              border: `1px solid ${
                seccionActiva === 'clinicas' ? BRAND.primary : BRAND.border
              }`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>Clínicas</span>
            <span style={{ fontSize: '11px', opacity: 0.8 }}>
              {clinicas.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSeccionActiva('profesionales');
              setAviso(null);
            }}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              backgroundColor:
                seccionActiva === 'profesionales'
                  ? BRAND.softBg
                  : BRAND.panelBg,
              color:
                seccionActiva === 'profesionales'
                  ? BRAND.primaryDark
                  : BRAND.ink,
              border: `1px solid ${
                seccionActiva === 'profesionales'
                  ? BRAND.primary
                  : BRAND.border
              }`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>Profesionales</span>
            <span style={{ fontSize: '11px', opacity: 0.8 }}>
              {cuentas.length}
            </span>
          </button>
        </nav>

        <div
          style={{
            marginTop: '6px',
            paddingTop: '10px',
            borderTop: `1px solid ${BRAND.border}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <Link
            href="/agenda"
            style={{
              padding: '8px 10px',
              fontSize: '12px',
              fontWeight: 600,
              textAlign: 'center',
              backgroundColor: BRAND.primary,
              color: '#ffffff',
              borderRadius: '6px',
            }}
          >
            Ir a Agenda →
          </Link>
        </div>
      </aside>

      {/* CONTENIDO PRINCIPAL SEGÚN LA SECCIÓN ELEGIDA EN EL PANEL IZQUIERDO */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          style={{
            backgroundColor: BRAND.surface,
            border: `1px solid ${BRAND.border}`,
            borderRadius: '8px',
            padding: '16px 20px',
          }}
        >
          <div
            style={{
              fontSize: '10px',
              fontWeight: 600,
              letterSpacing: '2px',
              textTransform: 'uppercase',
              color: BRAND.primary,
            }}
          >
            PANEL DE GESTOR ·{' '}
            {seccionActiva === 'clinicas' ? 'CLÍNICAS' : 'PROFESIONALES Y CUENTAS'}
          </div>
          <h1
            style={{
              margin: '3px 0 0',
              fontSize: '20px',
              fontWeight: 600,
              color: BRAND.ink,
            }}
          >
            {seccionActiva === 'clinicas'
              ? 'Gestión y alta de clínicas'
              : 'Profesionales, cuentas, contraseñas y permisos'}
          </h1>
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

        {seccionActiva === 'clinicas' ? (
          <>
            {/* Listado de clínicas y selección de clínica activa / edición */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: '12px',
              }}
            >
              {clinicas.map((cl) => {
                const esActiva = cl.id === clinicaActivaId;
                const enEdicion = cl.id === editClinicaId;
                return (
                  <div
                    key={cl.id}
                    style={{
                      backgroundColor: BRAND.surface,
                      border: `1px solid ${
                        esActiva ? BRAND.primary : BRAND.border
                      }`,
                      borderRadius: '8px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor: esActiva
                            ? BRAND.primary
                            : BRAND.softBg,
                          color: esActiva ? '#ffffff' : BRAND.primaryDark,
                        }}
                      >
                        {cl.codigo} {esActiva ? '· ACTIVA' : ''}
                      </span>
                      <span style={{ fontSize: '11px', color: BRAND.muted }}>
                        {cl.horaInicio}:00 - {cl.horaFin}:00
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: BRAND.ink,
                      }}
                    >
                      {cl.nombre}
                    </div>
                    <div style={{ fontSize: '11px', color: BRAND.muted }}>
                      {cl.ciudad ? `${cl.ciudad} · ` : ''}
                      {cl.direccion || 'Sin dirección'}
                    </div>
                    {cl.telefono && (
                      <div style={{ fontSize: '11px', color: BRAND.muted }}>
                        Tel: {cl.telefono}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                      <button
                        type="button"
                        onClick={() => seleccionarClinicaActiva(cl.id)}
                        style={{
                          flex: 1,
                          height: '30px',
                          fontSize: '11px',
                          fontWeight: 600,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          backgroundColor: esActiva
                            ? BRAND.softBg
                            : BRAND.primary,
                          color: esActiva ? BRAND.primaryDark : '#ffffff',
                          border: `1px solid ${
                            esActiva ? BRAND.soft : BRAND.primaryDark
                          }`,
                        }}
                      >
                        {esActiva ? 'Activa' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => cargarFormularioEdicion(cl)}
                        style={{
                          flex: 1,
                          height: '30px',
                          fontSize: '11px',
                          fontWeight: 600,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          backgroundColor: enEdicion
                            ? BRAND.softBg
                            : BRAND.panelBg,
                          color: BRAND.ink,
                          border: `1px solid ${BRAND.borderStrong}`,
                        }}
                      >
                        Editar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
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
                    placeholder="Código (ej. TUD)"
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    value={cliTelefono}
                    onChange={(e) => setCliTelefono(e.target.value)}
                    placeholder="Teléfono"
                    style={inputStyle}
                  />
                </div>
                <input
                  type="text"
                  value={cliCiudad}
                  onChange={(e) => setCliCiudad(e.target.value)}
                  placeholder="Ciudad"
                  style={inputStyle}
                />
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
                  Guardar nueva clínica
                </button>
              </form>

              {/* Editar clínica seleccionada */}
              <form
                onSubmit={guardarEdicionClinica}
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
                  Editar datos de clínica
                </h2>
                <select
                  value={editClinicaId}
                  onChange={(e) => {
                    const found = clinicas.find(
                      (c) => c.id === e.target.value
                    );
                    if (found) cargarFormularioEdicion(found);
                  }}
                  style={inputStyle}
                >
                  {clinicas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} · {c.nombre}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  placeholder="Nombre *"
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
                    value={editCodigo}
                    onChange={(e) => setEditCodigo(e.target.value)}
                    placeholder="Código"
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    value={editTelefono}
                    onChange={(e) => setEditTelefono(e.target.value)}
                    placeholder="Teléfono"
                    style={inputStyle}
                  />
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                  }}
                >
                  <input
                    type="text"
                    value={editCiudad}
                    onChange={(e) => setEditCiudad(e.target.value)}
                    placeholder="Ciudad"
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    value={editDireccion}
                    onChange={(e) => setEditDireccion(e.target.value)}
                    placeholder="Dirección"
                    style={inputStyle}
                  />
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                  }}
                >
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={editHoraInicio}
                    onChange={(e) => setEditHoraInicio(Number(e.target.value))}
                    placeholder="Hora inicio"
                    style={inputStyle}
                  />
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={editHoraFin}
                    onChange={(e) => setEditHoraFin(Number(e.target.value))}
                    placeholder="Hora fin"
                    style={inputStyle}
                  />
                </div>
                <button
                  type="submit"
                  style={{
                    height: '34px',
                    fontSize: '12px',
                    fontWeight: 600,
                    backgroundColor: BRAND.primaryDark,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  Guardar cambios de clínica
                </button>
              </form>
            </div>
          </>
        ) : (
          <>
            {/* ALTA DE PROFESIONAL / CUENTA */}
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
                + Dar de alta profesional / cuenta y permisos
              </h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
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
                <select
                  value={profRol}
                  onChange={(e) =>
                    setProfRol(
                      e.target.value === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL'
                    )
                  }
                  style={inputStyle}
                >
                  <option value="PROFESIONAL">Profesional</option>
                  <option value="GESTOR">Gestor</option>
                </select>
                <input
                  type="text"
                  value={profPassword}
                  onChange={(e) => setProfPassword(e.target.value)}
                  placeholder="Contraseña (opcional)"
                  style={inputStyle}
                />
              </div>

              {profRol === 'PROFESIONAL' && (
                <>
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
                </>
              )}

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
                Guardar profesional y cuenta
              </button>
            </form>

            {/* PERMISOS ACTIVOS DE PROFESIONALES Y CUENTAS (CON CONTRASEÑA) */}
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

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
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
                      gap: '12px',
                    }}
                  >
                    <div style={{ minWidth: '180px' }}>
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

                    <div style={{ width: '160px' }}>
                      <div
                        style={{
                          fontSize: '10px',
                          fontWeight: 600,
                          color: BRAND.muted,
                          marginBottom: '2px',
                        }}
                      >
                        Contraseña:
                      </div>
                      <input
                        type="text"
                        value={c.password || ''}
                        onChange={(e) =>
                          actualizarPasswordCuenta(c.id, e.target.value)
                        }
                        placeholder="Sin contraseña"
                        style={{
                          height: '28px',
                          padding: '0 8px',
                          fontSize: '11px',
                          width: '100%',
                          borderRadius: '5px',
                          border: `1px solid ${BRAND.borderStrong}`,
                          backgroundColor: BRAND.surface,
                          color: BRAND.ink,
                        }}
                      />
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
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '14px',
                        }}
                      >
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
                                  onChange={() =>
                                    togglePermisoClinica(c.id, cl.id)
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
                                  onChange={() =>
                                    togglePermisoSeccion(c.id, s.id)
                                  }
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
          </>
        )}
      </div>
    </div>
  );
}
