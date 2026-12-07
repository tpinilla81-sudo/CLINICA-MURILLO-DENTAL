'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface ProfesionalClinica {
  id: string;
  nombre: string;
  especialidad: string;
  color: string;
}

export interface IntegranteClinica {
  id: string;
  nombre: string;
  rol: string;
  telefono?: string;
}

export interface DespachoClinica {
  id: string;
  nombre: string;
  tipo: string;
}

export interface ClinicaItem {
  id: string;
  nombre: string;
  codigo: string;
  direccion: string;
  ciudad: string;
  telefono: string;
  telefonoUrgencias?: string;
  horaInicio: number;
  horaFin: number;
  integrantes: IntegranteClinica[];
  profesionales: ProfesionalClinica[];
  despachos: DespachoClinica[];
}

export const STORAGE_CLINICAS_KEY = 'murillo_clinicas_v1';
export const STORAGE_CLINICA_ACTIVA_KEY = 'murillo_clinica_activa_id';

export const CLINICAS_INICIALES: ClinicaItem[] = [
  {
    id: 'clinica-zaragoza-madrid',
    nombre: 'Clínica Dental Dr. Pablo Murillo — Av. Madrid',
    codigo: 'ZAZ-M157',
    direccion: 'Avenida de Madrid, 157',
    ciudad: '50010 Zaragoza',
    telefono: '876 286 019',
    telefonoUrgencias: '699 429 804',
    horaInicio: 9,
    horaFin: 20,
    integrantes: [
      { id: 'int-1', nombre: 'Amalia', rol: 'Recepción y coordinación', telefono: '876 286 019' },
      { id: 'int-2', nombre: 'Carol', rol: 'Atención al paciente y ortodoncia' },
    ],
    profesionales: [
      { id: 'doc-pablo', nombre: 'Dr. Pablo Murillo', especialidad: 'Implantología y Cirugía', color: '#0e848d' },
      { id: 'doc-diego', nombre: 'Dr. Diego', especialidad: 'Ortodoncia e Invisalign', color: '#2b8a9e' },
    ],
    despachos: [
      { id: 'gab-1', nombre: 'Gabinete 1', tipo: 'Cirugía e Implantes' },
      { id: 'gab-2', nombre: 'Gabinete 2', tipo: 'Ortodoncia y General' },
    ],
  },
  {
    id: 'clinica-zaragoza-cadena',
    nombre: 'Clínica Dental Dr. Pablo Murillo — Marqués de la Cadena',
    codigo: 'ZAZ-C52',
    direccion: 'Calle del Marqués de la Cadena, 52',
    ciudad: '50014 Zaragoza',
    telefono: '876 286 018',
    telefonoUrgencias: '646 419 005',
    horaInicio: 9,
    horaFin: 20,
    integrantes: [
      { id: 'int-3', nombre: 'Cristina', rol: 'Recepción y presupuestos' },
      { id: 'int-4', nombre: 'Patricia', rol: 'Higiene y clínica' },
    ],
    profesionales: [
      { id: 'doc-patricia', nombre: 'Dra. Patricia', especialidad: 'Odontología conservadora y estética', color: '#0e848d' },
    ],
    despachos: [
      { id: 'gab-c1', nombre: 'Sillón Central', tipo: 'General y Estética' },
    ],
  },
  {
    id: 'clinica-cortes-navarra',
    nombre: 'Clínica Dental Dr. Pablo Murillo — Cortes',
    codigo: 'NAV-CR2B',
    direccion: 'Calle Blanca de Navarra, 2B',
    ciudad: '31530 Cortes (Navarra)',
    telefono: '948 800 784',
    telefonoUrgencias: '699 982 877',
    horaInicio: 9,
    horaFin: 20,
    integrantes: [
      { id: 'int-5', nombre: 'Recepción Cortes', rol: 'Administración y citas' },
    ],
    profesionales: [
      { id: 'doc-murillo-cr', nombre: 'Dr. Pablo Murillo', especialidad: 'Odontología General e Implantología', color: '#0e848d' },
    ],
    despachos: [
      { id: 'gab-cr1', nombre: 'Gabinete Principal', tipo: 'Polivalente' },
    ],
  },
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
};

const COLOR_OPTIONS = ['#0e848d', '#2b8a9e', '#3a7d8c', '#186470', '#0f766e', '#4f8696'];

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

export function ClinicasManager() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>([]);
  const [activaId, setActivaId] = useState<string>('');
  const [editId, setEditId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [direccion, setDireccion] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [telefono, setTelefono] = useState('');
  const [telefonoUrgencias, setTelefonoUrgencias] = useState('');
  const [horaInicio, setHoraInicio] = useState(9);
  const [horaFin, setHoraFin] = useState(20);

  // Listas editables de la clínica en formulario
  const [profesionales, setProfesionales] = useState<ProfesionalClinica[]>([]);
  const [integrantes, setIntegrantes] = useState<IntegranteClinica[]>([]);
  const [despachos, setDespachos] = useState<DespachoClinica[]>([]);

  // Campos para añadir nuevo profesional
  const [nuevoDocNombre, setNuevoDocNombre] = useState('');
  const [nuevoDocEsp, setNuevoDocEsp] = useState('');
  const [nuevoDocColor, setNuevoDocColor] = useState('#0e848d');

  // Campos para añadir nuevo integrante
  const [nuevoIntNombre, setNuevoIntNombre] = useState('');
  const [nuevoIntRol, setNuevoIntRol] = useState('');
  const [nuevoIntTel, setNuevoIntTel] = useState('');

  // Campos para añadir nuevo despacho
  const [nuevoGabNombre, setNuevoGabNombre] = useState('');
  const [nuevoGabTipo, setNuevoGabTipo] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const list: ClinicaItem[] = raw ? JSON.parse(raw) : CLINICAS_INICIALES;
      const validList = Array.isArray(list) && list.length ? list : CLINICAS_INICIALES;
      setClinicas(validList);
      if (!raw) {
        localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(validList));
      }
      const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      const initialActive =
        savedActive && validList.some((c) => c.id === savedActive)
          ? savedActive
          : validList[0].id;
      setActivaId(initialActive);
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, initialActive);
    } catch {
      setClinicas(CLINICAS_INICIALES);
      setActivaId(CLINICAS_INICIALES[0].id);
    }
  }, []);

  function persistClinicas(nextList: ClinicaItem[], nextActiveId?: string) {
    setClinicas(nextList);
    try {
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(nextList));
      if (nextActiveId) {
        setActivaId(nextActiveId);
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextActiveId);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function resetForm() {
    setEditId(null);
    setNombre('');
    setCodigo('');
    setDireccion('');
    setCiudad('');
    setTelefono('');
    setTelefonoUrgencias('');
    setHoraInicio(9);
    setHoraFin(20);
    setProfesionales([]);
    setIntegrantes([]);
    setDespachos([]);
    setNuevoDocNombre('');
    setNuevoDocEsp('');
    setNuevoDocColor('#0e848d');
    setNuevoIntNombre('');
    setNuevoIntRol('');
    setNuevoIntTel('');
    setNuevoGabNombre('');
    setNuevoGabTipo('');
  }

  function cargarParaEditar(c: ClinicaItem) {
    setEditId(c.id);
    setNombre(c.nombre);
    setCodigo(c.codigo);
    setDireccion(c.direccion);
    setCiudad(c.ciudad);
    setTelefono(c.telefono);
    setTelefonoUrgencias(c.telefonoUrgencias || '');
    setHoraInicio(c.horaInicio);
    setHoraFin(c.horaFin);
    setProfesionales(c.profesionales.map((p) => ({ ...p })));
    setIntegrantes(c.integrantes.map((i) => ({ ...i })));
    setDespachos(c.despachos.map((d) => ({ ...d })));
    setAviso(`Editando "${c.nombre}". Puedes modificar cualquier dato, profesional, integrante o despacho.`);
  }

  function agregarProfesional() {
    if (!nuevoDocNombre.trim()) return;
    setProfesionales((prev) => [
      ...prev,
      {
        id: `doc-${Date.now()}-${prev.length}`,
        nombre: nuevoDocNombre.trim(),
        especialidad: nuevoDocEsp.trim() || 'Odontología General',
        color: nuevoDocColor,
      },
    ]);
    setNuevoDocNombre('');
    setNuevoDocEsp('');
  }

  function actualizarProfesional(id: string, campo: keyof ProfesionalClinica, valor: string) {
    setProfesionales((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [campo]: valor } : p))
    );
  }

  function eliminarProfesional(id: string) {
    setProfesionales((prev) => prev.filter((p) => p.id !== id));
  }

  function agregarIntegrante() {
    if (!nuevoIntNombre.trim()) return;
    setIntegrantes((prev) => [
      ...prev,
      {
        id: `int-${Date.now()}-${prev.length}`,
        nombre: nuevoIntNombre.trim(),
        rol: nuevoIntRol.trim() || 'Equipo de clínica',
        telefono: nuevoIntTel.trim() || undefined,
      },
    ]);
    setNuevoIntNombre('');
    setNuevoIntRol('');
    setNuevoIntTel('');
  }

  function actualizarIntegrante(id: string, campo: keyof IntegranteClinica, valor: string) {
    setIntegrantes((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [campo]: valor } : i))
    );
  }

  function eliminarIntegrante(id: string) {
    setIntegrantes((prev) => prev.filter((i) => i.id !== id));
  }

  function agregarDespacho() {
    if (!nuevoGabNombre.trim()) return;
    setDespachos((prev) => [
      ...prev,
      {
        id: `gab-${Date.now()}-${prev.length}`,
        nombre: nuevoGabNombre.trim(),
        tipo: nuevoGabTipo.trim() || 'Gabinete dental',
      },
    ]);
    setNuevoGabNombre('');
    setNuevoGabTipo('');
  }

  function actualizarDespacho(id: string, campo: keyof DespachoClinica, valor: string) {
    setDespachos((prev) =>
      prev.map((d) => (d.id === id ? { ...d, [campo]: valor } : d))
    );
  }

  function eliminarDespacho(id: string) {
    setDespachos((prev) => prev.filter((d) => d.id !== id));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || !telefono.trim()) return;

    const item: ClinicaItem = {
      id: editId || `clinica-${Date.now()}`,
      nombre: nombre.trim(),
      codigo: codigo.trim() || `CL-${clinicas.length + 1}`,
      direccion: direccion.trim(),
      ciudad: ciudad.trim(),
      telefono: telefono.trim(),
      telefonoUrgencias: telefonoUrgencias.trim() || undefined,
      horaInicio,
      horaFin: Math.max(horaInicio + 1, horaFin),
      profesionales,
      integrantes,
      despachos,
    };

    const nextList = editId
      ? clinicas.map((c) => (c.id === editId ? item : c))
      : [...clinicas, item];

    persistClinicas(nextList, item.id);
    setAviso(
      editId
        ? `Clínica "${item.nombre}" actualizada con todos sus profesionales, integrantes y despachos.`
        : `Clínica "${item.nombre}" creada y seleccionada como activa.`
    );
    resetForm();
  }

  function seleccionarClinica(id: string) {
    setActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
    const found = clinicas.find((c) => c.id === id);
    if (found) {
      setAviso(`Clínica activa: ${found.nombre}. Su agenda y datos quedan independizados.`);
    }
  }

  function eliminarClinica(id: string) {
    if (clinicas.length <= 1) {
      setAviso('Debe mantenerse al menos una clínica registrada.');
      return;
    }
    const nextList = clinicas.filter((c) => c.id !== id);
    const nextActive = activaId === id ? nextList[0].id : activaId;
    persistClinicas(nextList, nextActive);
    if (editId === id) resetForm();
    setAviso('Clínica eliminada.');
  }

  const clinicaActiva = clinicas.find((c) => c.id === activaId) || clinicas[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '16px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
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
            CONFIGURACIÓN DE SEDES
          </div>
          <h1
            style={{
              margin: '2px 0 0',
              fontSize: '20px',
              fontWeight: 500,
              color: BRAND.primary,
            }}
          >
            Clínicas y Alta de Centros
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: BRAND.muted }}>
            Crea, edita o elimina clínicas y gestiona de forma independiente sus datos, profesionales, integrantes y despachos.
          </p>
        </div>

        {clinicaActiva && (
          <div
            style={{
              backgroundColor: BRAND.softBg,
              border: `1px solid ${BRAND.soft}`,
              borderRadius: '8px',
              padding: '10px 14px',
              minWidth: '250px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 600, color: BRAND.primary, textTransform: 'uppercase' }}>
              Clínica activa seleccionada
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: BRAND.ink, marginTop: '2px' }}>
              {clinicaActiva.nombre}
            </div>
            <div style={{ fontSize: '11px', color: BRAND.muted, marginTop: '2px' }}>
              {clinicaActiva.telefono} · {clinicaActiva.direccion}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              <Link
                href="/agenda"
                style={{
                  padding: '5px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: BRAND.primary,
                  color: '#ffffff',
                  borderRadius: '5px',
                }}
              >
                Ir a Agenda →
              </Link>
              <Link
                href="/pacientes"
                style={{
                  padding: '5px 9px',
                  fontSize: '11px',
                  fontWeight: 500,
                  backgroundColor: BRAND.surface,
                  color: BRAND.ink,
                  border: `1px solid ${BRAND.borderStrong}`,
                  borderRadius: '5px',
                }}
              >
                Pacientes
              </Link>
              <Link
                href="/presupuestos"
                style={{
                  padding: '5px 9px',
                  fontSize: '11px',
                  fontWeight: 500,
                  backgroundColor: BRAND.surface,
                  color: BRAND.ink,
                  border: `1px solid ${BRAND.borderStrong}`,
                  borderRadius: '5px',
                }}
              >
                Presupuestos
              </Link>
              <Link
                href="/operativa"
                style={{
                  padding: '5px 9px',
                  fontSize: '11px',
                  fontWeight: 500,
                  backgroundColor: BRAND.surface,
                  color: BRAND.ink,
                  border: `1px solid ${BRAND.borderStrong}`,
                  borderRadius: '5px',
                }}
              >
                Operativa
              </Link>
            </div>
          </div>
        )}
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

      {/* Listado de clínicas existentes */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '12px',
        }}
      >
        {clinicas.map((c) => {
          const isActive = c.id === activaId;
          return (
            <div
              key={c.id}
              style={{
                backgroundColor: BRAND.surface,
                border: `2px solid ${isActive ? BRAND.primary : BRAND.border}`,
                borderRadius: '8px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      backgroundColor: isActive ? BRAND.primary : BRAND.softBg,
                      color: isActive ? '#ffffff' : BRAND.primaryDark,
                    }}
                  >
                    {isActive ? 'ACTIVA' : c.codigo}
                  </span>
                  <span style={{ fontSize: '11px', color: BRAND.muted }}>
                    Horario: {String(c.horaInicio).padStart(2, '0')}:00 – {String(c.horaFin).padStart(2, '0')}:00
                  </span>
                </div>

                <h2 style={{ margin: '8px 0 4px', fontSize: '14px', fontWeight: 600, color: BRAND.ink }}>
                  {c.nombre}
                </h2>
                <div style={{ fontSize: '12px', color: BRAND.muted }}>
                  {c.direccion} · {c.ciudad}
                </div>
                <div style={{ fontSize: '12px', color: BRAND.ink, marginTop: '4px' }}>
                  <strong>Tel:</strong> {c.telefono}
                  {c.telefonoUrgencias ? ` · Urgencias: ${c.telefonoUrgencias}` : ''}
                </div>

                <div style={{ marginTop: '10px', fontSize: '11px', color: BRAND.ink }}>
                  <div>
                    <strong>Profesionales ({c.profesionales.length}):</strong>{' '}
                    {c.profesionales.map((p) => p.nombre).join(', ') || 'Ninguno'}
                  </div>
                  <div style={{ marginTop: '3px' }}>
                    <strong>Integrantes ({c.integrantes.length}):</strong>{' '}
                    {c.integrantes.map((i) => i.nombre).join(', ') || 'Ninguno'}
                  </div>
                  <div style={{ marginTop: '3px' }}>
                    <strong>Despachos ({c.despachos.length}):</strong>{' '}
                    {c.despachos.map((d) => d.nombre).join(', ') || 'Ninguno'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '8px', borderTop: `1px solid ${BRAND.border}` }}>
                <button
                  type="button"
                  onClick={() => seleccionarClinica(c.id)}
                  style={{
                    height: '30px',
                    padding: '0 11px',
                    fontSize: '11px',
                    fontWeight: 600,
                    backgroundColor: isActive ? BRAND.softBg : BRAND.primary,
                    color: isActive ? BRAND.primaryDark : '#ffffff',
                    border: `1px solid ${isActive ? BRAND.soft : BRAND.primaryDark}`,
                    borderRadius: '5px',
                    cursor: 'pointer',
                  }}
                >
                  {isActive ? '✓ Seleccionada' : 'Entrar / Activar'}
                </button>
                <button
                  type="button"
                  onClick={() => cargarParaEditar(c)}
                  style={{
                    height: '30px',
                    padding: '0 10px',
                    fontSize: '11px',
                    fontWeight: 500,
                    backgroundColor: BRAND.panelBg,
                    color: BRAND.ink,
                    border: `1px solid ${BRAND.borderStrong}`,
                    borderRadius: '5px',
                    cursor: 'pointer',
                  }}
                >
                  Editar todo
                </button>
                <button
                  type="button"
                  onClick={() => eliminarClinica(c.id)}
                  style={{
                    height: '30px',
                    padding: '0 10px',
                    fontSize: '11px',
                    fontWeight: 500,
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    borderRadius: '5px',
                    cursor: 'pointer',
                  }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Formulario completo de alta / edición */}
      <form
        onSubmit={handleSubmit}
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '8px',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: BRAND.primary }}>
              {editId ? 'Editar clínica y su equipo' : '+ Dar de alta nueva clínica'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '11px', color: BRAND.muted }}>
              Completa o modifica los datos generales y añade/edita/elimina profesionales, integrantes y despachos.
            </p>
          </div>
          {editId && (
            <button
              type="button"
              onClick={resetForm}
              style={{
                height: '30px',
                padding: '0 12px',
                fontSize: '11px',
                backgroundColor: BRAND.panelBg,
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '5px',
                cursor: 'pointer',
              }}
            >
              Cancelar edición
            </button>
          )}
        </div>

        {/* Datos generales */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Nombre de la clínica *
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Clínica Dental Dr. Murillo — Tudela"
              required
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Código / Referencia
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="Ej. NAV-TUD01"
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Teléfono principal *
            <input
              type="text"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej. 948 000 000"
              required
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Teléfono urgencias / móvil
            <input
              type="text"
              value={telefonoUrgencias}
              onChange={(e) => setTelefonoUrgencias(e.target.value)}
              placeholder="Ej. 600 000 000"
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Dirección
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Ej. Calle / Avenida y número"
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Localidad y C.P.
            <input
              type="text"
              value={ciudad}
              onChange={(e) => setCiudad(e.target.value)}
              placeholder="Ej. 31500 Tudela, Navarra"
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Hora apertura
            <input
              type="number"
              min={0}
              max={22}
              value={horaInicio}
              onChange={(e) => setHoraInicio(Number(e.target.value))}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: 500 }}>
            Hora cierre
            <input
              type="number"
              min={1}
              max={24}
              value={horaFin}
              onChange={(e) => setHoraFin(Number(e.target.value))}
              style={{ ...inputStyle, marginTop: '4px' }}
            />
          </label>
        </div>

        {/* 1. Profesionales editables */}
        <div
          style={{
            backgroundColor: BRAND.panelBg,
            border: `1px solid ${BRAND.border}`,
            borderRadius: '8px',
            padding: '12px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.primary, marginBottom: '8px' }}>
            Profesionales de la clínica ({profesionales.length})
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            {profesionales.map((p) => (
              <div
                key={p.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 110px auto',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  value={p.nombre}
                  onChange={(e) => actualizarProfesional(p.id, 'nombre', e.target.value)}
                  placeholder="Nombre del profesional"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={p.especialidad}
                  onChange={(e) => actualizarProfesional(p.id, 'especialidad', e.target.value)}
                  placeholder="Especialidad"
                  style={inputStyle}
                />
                <select
                  value={p.color}
                  onChange={(e) => actualizarProfesional(p.id, 'color', e.target.value)}
                  style={inputStyle}
                >
                  {COLOR_OPTIONS.map((col, idx) => (
                    <option key={col} value={col}>
                      Color {idx + 1}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => eliminarProfesional(p.id)}
                  style={{
                    height: '34px',
                    padding: '0 10px',
                    fontSize: '11px',
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 110px auto',
              gap: '8px',
              alignItems: 'center',
              paddingTop: '8px',
              borderTop: `1px dashed ${BRAND.borderStrong}`,
            }}
          >
            <input
              type="text"
              value={nuevoDocNombre}
              onChange={(e) => setNuevoDocNombre(e.target.value)}
              placeholder="Nuevo profesional (ej. Dra. Laura)"
              style={inputStyle}
            />
            <input
              type="text"
              value={nuevoDocEsp}
              onChange={(e) => setNuevoDocEsp(e.target.value)}
              placeholder="Especialidad (ej. Ortodoncia)"
              style={inputStyle}
            />
            <select
              value={nuevoDocColor}
              onChange={(e) => setNuevoDocColor(e.target.value)}
              style={inputStyle}
            >
              {COLOR_OPTIONS.map((col, idx) => (
                <option key={col} value={col}>
                  Color {idx + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={agregarProfesional}
              style={{
                height: '34px',
                padding: '0 12px',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: BRAND.softBg,
                color: BRAND.primaryDark,
                border: `1px solid ${BRAND.soft}`,
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              + Añadir profesional
            </button>
          </div>
        </div>

        {/* 2. Integrantes editables */}
        <div
          style={{
            backgroundColor: BRAND.panelBg,
            border: `1px solid ${BRAND.border}`,
            borderRadius: '8px',
            padding: '12px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.primary, marginBottom: '8px' }}>
            Integrantes y equipo de recepción/clínica ({integrantes.length})
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            {integrantes.map((i) => (
              <div
                key={i.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 150px auto',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  value={i.nombre}
                  onChange={(e) => actualizarIntegrante(i.id, 'nombre', e.target.value)}
                  placeholder="Nombre"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={i.rol}
                  onChange={(e) => actualizarIntegrante(i.id, 'rol', e.target.value)}
                  placeholder="Puesto / rol"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={i.telefono || ''}
                  onChange={(e) => actualizarIntegrante(i.id, 'telefono', e.target.value)}
                  placeholder="Teléfono (opcional)"
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => eliminarIntegrante(i.id)}
                  style={{
                    height: '34px',
                    padding: '0 10px',
                    fontSize: '11px',
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 150px auto',
              gap: '8px',
              alignItems: 'center',
              paddingTop: '8px',
              borderTop: `1px dashed ${BRAND.borderStrong}`,
            }}
          >
            <input
              type="text"
              value={nuevoIntNombre}
              onChange={(e) => setNuevoIntNombre(e.target.value)}
              placeholder="Nuevo integrante (ej. Marta)"
              style={inputStyle}
            />
            <input
              type="text"
              value={nuevoIntRol}
              onChange={(e) => setNuevoIntRol(e.target.value)}
              placeholder="Rol (ej. Recepción, Higienista)"
              style={inputStyle}
            />
            <input
              type="text"
              value={nuevoIntTel}
              onChange={(e) => setNuevoIntTel(e.target.value)}
              placeholder="Teléfono (opcional)"
              style={inputStyle}
            />
            <button
              type="button"
              onClick={agregarIntegrante}
              style={{
                height: '34px',
                padding: '0 12px',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: BRAND.softBg,
                color: BRAND.primaryDark,
                border: `1px solid ${BRAND.soft}`,
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              + Añadir integrante
            </button>
          </div>
        </div>

        {/* 3. Despachos editables */}
        <div
          style={{
            backgroundColor: BRAND.panelBg,
            border: `1px solid ${BRAND.border}`,
            borderRadius: '8px',
            padding: '12px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: BRAND.primary, marginBottom: '8px' }}>
            Despachos y gabinetes ({despachos.length})
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            {despachos.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr auto',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  value={d.nombre}
                  onChange={(e) => actualizarDespacho(d.id, 'nombre', e.target.value)}
                  placeholder="Nombre del despacho"
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={d.tipo}
                  onChange={(e) => actualizarDespacho(d.id, 'tipo', e.target.value)}
                  placeholder="Tipo / equipamiento"
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => eliminarDespacho(d.id)}
                  style={{
                    height: '34px',
                    padding: '0 10px',
                    fontSize: '11px',
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr auto',
              gap: '8px',
              alignItems: 'center',
              paddingTop: '8px',
              borderTop: `1px dashed ${BRAND.borderStrong}`,
            }}
          >
            <input
              type="text"
              value={nuevoGabNombre}
              onChange={(e) => setNuevoGabNombre(e.target.value)}
              placeholder="Nuevo despacho (ej. Gabinete 3)"
              style={inputStyle}
            />
            <input
              type="text"
              value={nuevoGabTipo}
              onChange={(e) => setNuevoGabTipo(e.target.value)}
              placeholder="Tipo (ej. Cirugía / Escáner 3D)"
              style={inputStyle}
            />
            <button
              type="button"
              onClick={agregarDespacho}
              style={{
                height: '34px',
                padding: '0 12px',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: BRAND.softBg,
                color: BRAND.primaryDark,
                border: `1px solid ${BRAND.soft}`,
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              + Añadir despacho
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
          <button
            type="submit"
            style={{
              height: '36px',
              padding: '0 18px',
              fontSize: '12px',
              fontWeight: 600,
              backgroundColor: BRAND.primary,
              color: '#ffffff',
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            {editId ? 'Guardar cambios de clínica' : 'Guardar y activar clínica'}
          </button>
        </div>
      </form>
    </div>
  );
}
