'use client';'use client';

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
  { id: 'clinicas', label: 'Clinicas' },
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

function normalizarClinicas(rawList: unknown): ClinicaItem[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return CLINICAS_INICIALES;
  }
  return rawList.map((item, idx) => {
    const base = CLINICAS_INICIALES[idx % CLINICAS_INICIALES.length];
    const obj =
      item && typeof item === 'object' ? (item as Partial<ClinicaItem>) : {};
    return {
      ...base,
      ...obj,
      horaInicio: typeof obj.horaInicio === 'number' ? obj.horaInicio : 9,
      horaFin: typeof obj.horaFin === 'number' ? obj.horaFin : 20,
      profesionales: Array.isArray(obj.profesionales) ? obj.profesionales : [],
      despachos:
        Array.isArray(obj.despachos) && obj.despachos.length > 0
          ? obj.despachos
          : [{ id: `gab-${idx + 1}`, nombre: 'Gabinete 1', tipo: 'General' }],
    };
  });
}

function normalizarCuentas(rawList: unknown): CuentaAcceso[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return CUENTAS_INICIALES;
  }
  return rawList as CuentaAcceso[];
}

export function PanelGestor({ vistaInicial = 'clinicas' }: PanelGestorProps) {
  const [vista, setVista] = useState<VistaGestor>(vistaInicial);
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);

  // Alta clínica
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliCiudad, setCliCiudad] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');

  // Edición inline dentro de la clínica seleccionada con el lápiz
  const [editandoClinicaId, setEditandoClinicaId] = useState<string | null>(
    null
  );
  const [editNombre, setEditNombre] = useState('');
  const [editCodigo, setEditCodigo] = useState('');
  const [editCiudad, setEditCiudad] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editHoraInicio, setEditHoraInicio] = useState<number>(9);
  const [editHoraFin, setEditHoraFin] = useState<number>(20);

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

  // Edición inline dentro de cada profesional/cuenta con el lápiz
  const [editandoCuentaId, setEditandoCuentaId] = useState<string | null>(null);
  const [editProfNombre, setEditProfNombre] = useState('');
  const [editProfCargo, setEditProfCargo] = useState('');
  const [editProfRol, setEditProfRol] = useState<'PROFESIONAL' | 'GESTOR'>(
    'PROFESIONAL'
  );
  const [editProfPassword, setEditProfPassword] = useState('');
  const [editProfClinicas, setEditProfClinicas] = useState<string[]>([]);
  const [editProfSecciones, setEditProfSecciones] = useState<SeccionIndice[]>(
    []
  );

  const abrirEdicionClinica = useCallback((cl: ClinicaItem) => {
    setEditandoClinicaId((prev) => (prev === cl.id ? null : cl.id));
    setEditNombre(cl.nombre);
    setEditCodigo(cl.codigo);
    setEditCiudad(cl.ciudad || '');
    setEditDireccion(cl.direccion || '');
    setEditTelefono(cl.telefono || '');
    setEditHoraInicio(typeof cl.horaInicio === 'number' ? cl.horaInicio : 9);
    setEditHoraFin(typeof cl.horaFin === 'number' ? cl.horaFin : 20);
  }, []);

  const abrirEdicionCuenta = useCallback((cta: CuentaAcceso) => {
    setEditandoCuentaId((prev) => (prev === cta.id ? null : cta.id));
    setEditProfNombre(cta.nombre);
    setEditProfCargo(cta.especialidadOrCargo || '');
    setEditProfRol(cta.rol);
    setEditProfPassword(cta.password || '');
    setEditProfClinicas(
      Array.isArray(cta.clinicasPermitidas) ? cta.clinicasPermitidas : []
    );
    setEditProfSecciones(
      Array.isArray(cta.seccionesPermitidas) ? cta.seccionesPermitidas : []
    );
  }, []);

  useEffect(() => {
    function leerVista() {
      try {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        if (tab === 'profesionales') {
          setVista('profesionales');
          return;
        }
        if (tab === 'clinicas') {
          setVista('clinicas');
          return;
        }
      } catch {}
      setVista(vistaInicial);
    }

    leerVista();
    window.addEventListener('popstate', leerVista);
    window.addEventListener('murillo-gestor-vista-changed', leerVista);
    return () => {
      window.removeEventListener('popstate', leerVista);
      window.removeEventListener('murillo-gestor-vista-changed', leerVista);
    };
  }, [vistaInicial]);

  useEffect(() => {
    try {
      const rawCli =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      const listCli = normalizarClinicas(rawCli ? JSON.parse(rawCli) : null);
      setClinicas(listCli);
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listCli));

      const savedActiva =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      const activaValida =
        savedActiva && listCli.some((c) => c.id === savedActiva)
          ? savedActiva
          : listCli[0].id;
      setClinicaActivaId(activaValida);

      const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listCta = normalizarCuentas(rawCta ? JSON.parse(rawCta) : null);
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

  function seleccionarClinicaActiva(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      localStorage.setItem('murillo_clinica_activa', id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim()) return;
    const nueva: ClinicaItem = {
      id: `clinica-${Date.now()}`,
      nombre: cliNombre.trim(),
      codigo: cliCodigo.trim().toUpperCase() || `CL-${clinicas.length + 1}`,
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
    setCliNombre('');
    setCliCodigo('');
    setCliCiudad('');
    setCliDireccion('');
    setCliTelefono('');
  }

  function guardarEdicionClinica(e: React.FormEvent, idClinica: string) {
    e.preventDefault();
    if (!idClinica || !editNombre.trim()) return;
    const next = clinicas.map((c) => {
      if (c.id !== idClinica) return c;
      return {
        ...c,
        nombre: editNombre.trim(),
        codigo: editCodigo.trim().toUpperCase() || c.codigo,
        ciudad: editCiudad.trim(),
        direccion: editDireccion.trim(),
        telefono: editTelefono.trim(),
        horaInicio: Number(editHoraInicio) || 9,
        horaFin: Number(editHoraFin) || 20,
      };
    });
    guardarClinicas(next);
    setEditandoClinicaId(null);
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
        (profRol === 'GESTOR' ? 'Gestion Multiclinica' : 'Odontologia'),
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
  }

  function guardarEdicionCuenta(e: React.FormEvent, idCuenta: string) {
    e.preventDefault();
    if (!idCuenta || !editProfNombre.trim()) return;
    const next = cuentas.map((c) => {
      if (c.id !== idCuenta) return c;
      return {
        ...c,
        nombre: editProfNombre.trim(),
        rol: editProfRol,
        especialidadOrCargo:
          editProfCargo.trim() ||
          (editProfRol === 'GESTOR'
            ? 'Gestion Multiclinica'
            : 'Odontologia'),
        password: editProfPassword,
        clinicasPermitidas: editProfRol === 'GESTOR' ? [] : editProfClinicas,
        seccionesPermitidas:
          editProfRol === 'GESTOR'
            ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
            : editProfSecciones,
      };
    });
    guardarCuentas(next);
    setEditandoCuentaId(null);
  }

  const esClinicas = vista === 'clinicas';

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
          {esClinicas
            ? 'PANEL DE GESTOR - CLINICAS'
            : 'PANEL DE GESTOR - PROFESIONALES'}
        </div>
        <h1
          style={{
            margin: '3px 0 0',
            fontSize: '20px',
            fontWeight: 600,
            color: BRAND.ink,
          }}
        >
          {esClinicas
            ? 'Gestion y alta de clinicas'
            : 'Profesionales, accesos, contrasenas y permisos'}
        </h1>
      </div>

      {esClinicas ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
              + Dar de alta clinica
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '8px',
              }}
            >
              <input
                type="text"
                value={cliNombre}
                onChange={(e) => setCliNombre(e.target.value)}
                placeholder="Nombre de la clinica *"
                required
                style={inputStyle}
              />
              <input
                type="text"
                value={cliCodigo}
                onChange={(e) => setCliCodigo(e.target.value)}
                placeholder="Codigo (ej. TUD)"
                style={inputStyle}
              />
              <input
                type="text"
                value={cliTelefono}
                onChange={(e) => setCliTelefono(e.target.value)}
                placeholder="Telefono"
                style={inputStyle}
              />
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
                placeholder="Direccion"
                style={inputStyle}
              />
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
              Guardar nueva clinica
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
              Clinicas creadas
            </h2>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {clinicas.map((cl) => {
                const esActiva = cl.id === clinicaActivaId;
                const estaEditando = editandoClinicaId === cl.id;

                return (
                  <div
                    key={cl.id}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: BRAND.panelBg,
                      border: `1px solid ${
                        esActiva ? BRAND.primary : BRAND.border
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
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
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap',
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
                            {esActiva ? `${cl.codigo} - ACTIVA` : cl.codigo}
                          </span>
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: 600,
                              color: BRAND.ink,
                            }}
                          >
                            {cl.nombre}
                          </span>
                          <span style={{ fontSize: '11px', color: BRAND.muted }}>
                            {`${cl.horaInicio}:00 - ${cl.horaFin}:00`}
                          </span>
                        </div>

                        <div
                          style={{
                            fontSize: '11px',
                            color: BRAND.muted,
                            marginTop: '3px',
                          }}
                        >
                          {`${cl.ciudad ? `${cl.ciudad} - ` : ''}${
                            cl.direccion || 'Sin direccion'
                          }${cl.telefono ? ` · Tel: ${cl.telefono}` : ''}`}
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => seleccionarClinicaActiva(cl.id)}
                          style={{
                            height: '30px',
                            padding: '0 12px',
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
                          onClick={() => abrirEdicionClinica(cl)}
                          aria-label={`Editar ${cl.nombre}`}
                          title="Editar clinica"
                          style={{
                            height: '30px',
                            width: '34px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '13px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            backgroundColor: estaEditando
                              ? BRAND.softBg
                              : BRAND.surface,
                            color: estaEditando ? BRAND.primaryDark : BRAND.ink,
                            border: `1px solid ${
                              estaEditando ? BRAND.primary : BRAND.borderStrong
                            }`,
                          }}
                        >
                          ✎
                        </button>
                      </div>
                    </div>

                    {estaEditando ? (
                      <form
                        onSubmit={(e) => guardarEdicionClinica(e, cl.id)}
                        style={{
                          paddingTop: '10px',
                          borderTop: `1px solid ${BRAND.border}`,
                          display: 'grid',
                          gridTemplateColumns:
                            'repeat(auto-fit, minmax(150px, 1fr))',
                          gap: '8px',
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="text"
                          value={editNombre}
                          onChange={(e) => setEditNombre(e.target.value)}
                          placeholder="Nombre *"
                          required
                          style={inputStyle}
                        />
                        <input
                          type="text"
                          value={editCodigo}
                          onChange={(e) => setEditCodigo(e.target.value)}
                          placeholder="Codigo"
                          style={inputStyle}
                        />
                        <input
                          type="text"
                          value={editTelefono}
                          onChange={(e) => setEditTelefono(e.target.value)}
                          placeholder="Telefono"
                          style={inputStyle}
                        />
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
                          placeholder="Direccion"
                          style={inputStyle}
                        />
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '6px',
                          }}
                        >
                          <input
                            type="number"
                            min={0}
                            max={23}
                            value={editHoraInicio}
                            onChange={(e) =>
                              setEditHoraInicio(Number(e.target.value))
                            }
                            style={inputStyle}
                          />
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={editHoraFin}
                            onChange={(e) =>
                              setEditHoraFin(Number(e.target.value))
                            }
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
                          Guardar
                        </button>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
                placeholder="Contrasena (opcional)"
                style={inputStyle}
              />
            </div>

            {profRol === 'PROFESIONAL' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: BRAND.muted,
                      marginBottom: '4px',
                    }}
                  >
                    Clinicas permitidas:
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
                        <span>{`${cl.codigo} - ${cl.nombre}`}</span>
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
                    Espacios del indice permitidos:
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
              </div>
            ) : null}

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
              {cuentas.map((c) => {
                const estaEditando = editandoCuentaId === c.id;
                const clinicasAsignadas = clinicas.filter((cl) =>
                  c.clinicasPermitidas.includes(cl.id)
                );

                return (
                  <div
                    key={c.id}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: BRAND.panelBg,
                      border: `1px solid ${
                        estaEditando ? BRAND.primary : BRAND.border
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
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
                      <div style={{ minWidth: '180px' }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: BRAND.ink,
                          }}
                        >
                          {`${c.nombre} (${c.rol})`}
                        </div>
                        <div style={{ fontSize: '11px', color: BRAND.muted }}>
                          {c.especialidadOrCargo}
                        </div>
                      </div>

                      <div style={{ fontSize: '11px', color: BRAND.muted }}>
                        {`Contrasena: ${c.password ? c.password : 'Sin contrasena'}`}
                      </div>

                      {c.rol === 'GESTOR' ? (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            color: BRAND.primaryDark,
                          }}
                        >
                          Acceso total a todas las clinicas y secciones
                        </span>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '12px',
                            fontSize: '11px',
                            color: BRAND.ink,
                          }}
                        >
                          <span>
                            <strong>Clinicas:</strong>{' '}
                            {clinicasAsignadas.length > 0
                              ? clinicasAsignadas
                                  .map((cl) => cl.codigo)
                                  .join(', ')
                              : 'Ninguna'}
                          </span>
                          <span>
                            <strong>Indice:</strong>{' '}
                            {c.seccionesPermitidas.length > 0
                              ? c.seccionesPermitidas.join(', ')
                              : 'Ninguno'}
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => abrirEdicionCuenta(c)}
                        aria-label={`Editar ${c.nombre}`}
                        title="Editar profesional o cuenta"
                        style={{
                          height: '30px',
                          width: '34px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '13px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          backgroundColor: estaEditando
                            ? BRAND.softBg
                            : BRAND.surface,
                          color: estaEditando ? BRAND.primaryDark : BRAND.ink,
                          border: `1px solid ${
                            estaEditando ? BRAND.primary : BRAND.borderStrong
                          }`,
                        }}
                      >
                        ✎
                      </button>
                    </div>

                    {estaEditando ? (
                      <form
                        onSubmit={(e) => guardarEdicionCuenta(e, c.id)}
                        style={{
                          paddingTop: '10px',
                          borderTop: `1px solid ${BRAND.border}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns:
                              'repeat(auto-fit, minmax(160px, 1fr))',
                            gap: '8px',
                          }}
                        >
                          <input
                            type="text"
                            value={editProfNombre}
                            onChange={(e) => setEditProfNombre(e.target.value)}
                            placeholder="Nombre *"
                            required
                            style={inputStyle}
                          />
                          <input
                            type="text"
                            value={editProfCargo}
                            onChange={(e) => setEditProfCargo(e.target.value)}
                            placeholder="Especialidad / cargo"
                            style={inputStyle}
                          />
                          <select
                            value={editProfRol}
                            onChange={(e) =>
                              setEditProfRol(
                                e.target.value === 'GESTOR'
                                  ? 'GESTOR'
                                  : 'PROFESIONAL'
                              )
                            }
                            style={inputStyle}
                          >
                            <option value="PROFESIONAL">Profesional</option>
                            <option value="GESTOR">Gestor</option>
                          </select>
                          <input
                            type="text"
                            value={editProfPassword}
                            onChange={(e) =>
                              setEditProfPassword(e.target.value)
                            }
                            placeholder="Contrasena"
                            style={inputStyle}
                          />
                        </div>

                        {editProfRol === 'PROFESIONAL' ? (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '16px',
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color: BRAND.muted,
                                  marginBottom: '4px',
                                }}
                              >
                                Clinicas permitidas:
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '8px',
                                }}
                              >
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
                                      checked={editProfClinicas.includes(
                                        cl.id
                                      )}
                                      onChange={() =>
                                        setEditProfClinicas((prev) =>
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
                                Espacios del indice permitidos:
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '8px',
                                }}
                              >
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
                                      checked={editProfSecciones.includes(
                                        s.id
                                      )}
                                      onChange={() =>
                                        setEditProfSecciones((prev) =>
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
                          </div>
                        ) : null}

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="submit"
                            style={{
                              height: '34px',
                              padding: '0 16px',
                              fontSize: '12px',
                              fontWeight: 600,
                              backgroundColor: BRAND.primaryDark,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                            }}
                          >
                            Guardar
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
  { id: 'clinicas', label: 'Clinicas' },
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
  border: `1px solid ${BRAND.borderStrong}`, borderRadius: '6px', width: '100\%', };  function normalizarClinicas(rawList: unknown): ClinicaItem[] { if (!Array.isArray(rawList) \vert{}\vert{} rawList.length === 0) { return CLINICAS_INICIALES; } return rawList.map((item, idx) => { const base = CLINICAS_INICIALES[idx \% CLINICAS_INICIALES.length]; const obj = item && typeof item === 'object' ? (item as Partial<ClinicaItem>) : {}; return { ...base, ...obj, horaInicio: typeof obj.horaInicio === 'number' ? obj.horaInicio : 9, horaFin: typeof obj.horaFin === 'number' ? obj.horaFin : 20, profesionales: Array.isArray(obj.profesionales) ? obj.profesionales : [], despachos: Array.isArray(obj.despachos) && obj.despachos.length > 0 ? obj.despachos : [{ id: `gab-${idx + 1}`, nombre: 'Gabinete 1', tipo: 'General' }],
    };
  });
}

function normalizarCuentas(rawList: unknown): CuentaAcceso[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return CUENTAS_INICIALES;
  }
  return rawList as CuentaAcceso[];
}

export function PanelGestor({ vistaInicial = 'clinicas' }: PanelGestorProps) {
  const [vista, setVista] = useState<VistaGestor>(vistaInicial);
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(
    CLINICAS_INICIALES[0].id
  );
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);

  // Alta clínica
  const [cliNombre, setCliNombre] = useState('');
  const [cliCodigo, setCliCodigo] = useState('');
  const [cliCiudad, setCliCiudad] = useState('');
  const [cliDireccion, setCliDireccion] = useState('');
  const [cliTelefono, setCliTelefono] = useState('');

  // Edición inline dentro de la clínica seleccionada con el lápiz
  const [editandoClinicaId, setEditandoClinicaId] = useState<string | null>(
    null
  );
  const [editNombre, setEditNombre] = useState('');
  const [editCodigo, setEditCodigo] = useState('');
  const [editCiudad, setEditCiudad] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editHoraInicio, setEditHoraInicio] = useState<number>(9);
  const [editHoraFin, setEditHoraFin] = useState<number>(20);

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

  // Edición inline dentro de cada profesional/cuenta con el lápiz
  const [editandoCuentaId, setEditandoCuentaId] = useState<string | null>(null);
  const [editProfNombre, setEditProfNombre] = useState('');
  const [editProfCargo, setEditProfCargo] = useState('');
  const [editProfRol, setEditProfRol] = useState<'PROFESIONAL' | 'GESTOR'>(
    'PROFESIONAL'
  );
  const [editProfPassword, setEditProfPassword] = useState('');
  const [editProfClinicas, setEditProfClinicas] = useState<string[]>([]);
  const [editProfSecciones, setEditProfSecciones] = useState<SeccionIndice[]>(
    []
  );

  const abrirEdicionClinica = useCallback((cl: ClinicaItem) => {
    setEditandoClinicaId((prev) => (prev === cl.id ? null : cl.id));
    setEditNombre(cl.nombre);
    setEditCodigo(cl.codigo);
    setEditCiudad(cl.ciudad || '');
    setEditDireccion(cl.direccion || '');
    setEditTelefono(cl.telefono || '');
    setEditHoraInicio(typeof cl.horaInicio === 'number' ? cl.horaInicio : 9);
    setEditHoraFin(typeof cl.horaFin === 'number' ? cl.horaFin : 20);
  }, []);

  const abrirEdicionCuenta = useCallback((cta: CuentaAcceso) => {
    setEditandoCuentaId((prev) => (prev === cta.id ? null : cta.id));
    setEditProfNombre(cta.nombre);
    setEditProfCargo(cta.especialidadOrCargo || '');
    setEditProfRol(cta.rol);
    setEditProfPassword(cta.password || '');
    setEditProfClinicas(
      Array.isArray(cta.clinicasPermitidas) ? cta.clinicasPermitidas : []
    );
    setEditProfSecciones(
      Array.isArray(cta.seccionesPermitidas) ? cta.seccionesPermitidas : []
    );
  }, []);

  useEffect(() => {
    function leerVista() {
      try {
        const params = new URLSearchParams(window.location.search);
        const tab = params.get('tab');
        if (tab === 'profesionales') {
          setVista('profesionales');
          return;
        }
        if (tab === 'clinicas') {
          setVista('clinicas');
          return;
        }
      } catch {}
      setVista(vistaInicial);
    }

    leerVista();
    window.addEventListener('popstate', leerVista);
    window.addEventListener('murillo-gestor-vista-changed', leerVista);
    return () => {
      window.removeEventListener('popstate', leerVista);
      window.removeEventListener('murillo-gestor-vista-changed', leerVista);
    };
  }, [vistaInicial]);

  useEffect(() => {
    try {
      const rawCli =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      const listCli = normalizarClinicas(rawCli ? JSON.parse(rawCli) : null);
      setClinicas(listCli);
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(listCli));

      const savedActiva =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      const activaValida =
        savedActiva && listCli.some((c) => c.id === savedActiva)
          ? savedActiva
          : listCli[0].id;
      setClinicaActivaId(activaValida);

      const rawCta = localStorage.getItem(STORAGE_CUENTAS_KEY);
      const listCta = normalizarCuentas(rawCta ? JSON.parse(rawCta) : null);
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

  function seleccionarClinicaActiva(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      localStorage.setItem('murillo_clinica_activa', id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  function altaClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!cliNombre.trim()) return;
    const nueva: ClinicaItem = {
      id: `clinica-${Date.now()}`, nombre: cliNombre.trim(), codigo: cliCodigo.trim().toUpperCase() \vert{}\vert{} `CL-${clinicas.length + 1}`,
      ciudad: cliCiudad.trim(),
      direccion: cliDireccion.trim(),
      telefono: cliTelefono.trim(),
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      profesionales: [],
      despachos: [
        { id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' }, ], integrantes: [], }; const next = [...clinicas, nueva]; guardarClinicas(next); seleccionarClinicaActiva(nueva.id); setCliNombre(''); setCliCodigo(''); setCliCiudad(''); setCliDireccion(''); setCliTelefono(''); }  function guardarEdicionClinica(e: React.FormEvent, idClinica: string) { e.preventDefault(); if (!idClinica \vert{}\vert{} !editNombre.trim()) return; const next = clinicas.map((c) => { if (c.id !== idClinica) return c; return { ...c, nombre: editNombre.trim(), codigo: editCodigo.trim().toUpperCase() \vert{}\vert{} c.codigo, ciudad: editCiudad.trim(), direccion: editDireccion.trim(), telefono: editTelefono.trim(), horaInicio: Number(editHoraInicio) \vert{}\vert{} 9, horaFin: Number(editHoraFin) \vert{}\vert{} 20, }; }); guardarClinicas(next); setEditandoClinicaId(null); }  function altaProfesional(e: React.FormEvent) { e.preventDefault(); if (!profNombre.trim()) return; const nuevaCuenta: CuentaAcceso = { id: `cuenta-${Date.now()}`,
      nombre: profNombre.trim(),
      rol: profRol,
      especialidadOrCargo:
        profCargo.trim() ||
        (profRol === 'GESTOR' ? 'Gestion Multiclinica' : 'Odontologia'),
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
  }

  function guardarEdicionCuenta(e: React.FormEvent, idCuenta: string) {
    e.preventDefault();
    if (!idCuenta || !editProfNombre.trim()) return;
    const next = cuentas.map((c) => {
      if (c.id !== idCuenta) return c;
      return {
        ...c,
        nombre: editProfNombre.trim(),
        rol: editProfRol,
        especialidadOrCargo:
          editProfCargo.trim() ||
          (editProfRol === 'GESTOR'
            ? 'Gestion Multiclinica'
            : 'Odontologia'),
        password: editProfPassword,
        clinicasPermitidas: editProfRol === 'GESTOR' ? [] : editProfClinicas,
        seccionesPermitidas:
          editProfRol === 'GESTOR'
            ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
            : editProfSecciones,
      };
    });
    guardarCuentas(next);
    setEditandoCuentaId(null);
  }

  const esClinicas = vista === 'clinicas';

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
          {esClinicas
            ? 'PANEL DE GESTOR - CLINICAS'
            : 'PANEL DE GESTOR - PROFESIONALES'}
        </div>
        <h1
          style={{
            margin: '3px 0 0',
            fontSize: '20px',
            fontWeight: 600,
            color: BRAND.ink,
          }}
        >
          {esClinicas
            ? 'Gestion y alta de clinicas'
            : 'Profesionales, accesos, contrasenas y permisos'}
        </h1>
      </div>

      {esClinicas ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
              + Dar de alta clinica
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '8px',
              }}
            >
              <input
                type="text"
                value={cliNombre}
                onChange={(e) => setCliNombre(e.target.value)}
                placeholder="Nombre de la clinica *"
                required
                style={inputStyle}
              />
              <input
                type="text"
                value={cliCodigo}
                onChange={(e) => setCliCodigo(e.target.value)}
                placeholder="Codigo (ej. TUD)"
                style={inputStyle}
              />
              <input
                type="text"
                value={cliTelefono}
                onChange={(e) => setCliTelefono(e.target.value)}
                placeholder="Telefono"
                style={inputStyle}
              />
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
                placeholder="Direccion"
                style={inputStyle}
              />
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
              Guardar nueva clinica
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
              Clinicas creadas
            </h2>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {clinicas.map((cl) => {
                const esActiva = cl.id === clinicaActivaId;
                const estaEditando = editandoClinicaId === cl.id;

                return (
                  <div
                    key={cl.id}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: BRAND.panelBg,
                      border: `1px solid ${
                        esActiva ? BRAND.primary : BRAND.border
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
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
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap',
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
                            {esActiva ? `${cl.codigo} - ACTIVA` : cl.codigo} </span> <span style={{ fontSize: '13px', fontWeight: 600, color: BRAND.ink, }} > {cl.nombre} </span> <span style={{ fontSize: '11px', color: BRAND.muted }}> {`${cl.horaInicio}:0
