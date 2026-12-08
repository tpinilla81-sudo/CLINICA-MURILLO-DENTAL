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

  // Edición inline de profesional/cuenta con el lápiz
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
    const seccionesGestor: SeccionIndice[] = [
      'agenda',
      'pacientes',
      'presupuestos',
      'operativa',
      'clinicas',
    ];
    const next: CuentaAcceso[] = cuentas.map((c) => {
      if (c.id !== idCuenta) return c;
      return {
        ...c,
        nombre: editProfNombre.trim(),
        rol: editProfRol,
        especialidadOrCargo:
          editProfCargo.trim() ||
          (editProfRol === 'GESTOR' ? 'Gestion Multiclinica' : 'Odontologia'),
        password: editProfPassword,
        clinicasPermitidas: editProfRol === 'GESTOR' ? [] : editProfClinicas,
        seccionesPermitidas:
          editProfRol === 'GESTOR' ? seccionesGestor : editProfSecciones,
      };
    });
    guardarCuentas(next);
    setEditandoCuentaId(null);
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
          {/* ARRIBA: DAR DE ALTA CLINICA
