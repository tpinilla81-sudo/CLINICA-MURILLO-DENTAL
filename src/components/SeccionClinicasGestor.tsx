'use client';

import React, { useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
} from '@/lib/datosClinica';

const CLINICAS_BASE: ClinicaItem[] =
  Array.isArray(CLINICAS_INICIALES) && CLINICAS_INICIALES.length > 0
    ? CLINICAS_INICIALES
    : [
        {
          id: 'clinica-1',
          codigo: 'CLN1',
          nombre: 'Clínica Principal',
          ciudad: 'Madrid',
          direccion: '',
          telefono: '',
          activa: true,
          horaInicio: 9,
          horaFin: 20,
          profesionales: [],
          despachos: [],
        },
      ];

function obtenerClinicasGuardadas(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_BASE;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    if (raw === null) return CLINICAS_BASE;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : CLINICAS_BASE;
  } catch {
    return CLINICAS_BASE;
  }
}

function guardarClinicasEnStorage(lista: ClinicaItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(lista));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

function obtenerClinicaActivaGuardada(lista: ClinicaItem[]): string {
  if (typeof window === 'undefined') return lista[0]?.id || '';
  try {
    const saved =
      localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
      localStorage.getItem('murillo_clinica_activa');
    if (saved && lista.some((c) => c.id === saved)) return saved;
  } catch {}
  return lista[0]?.id || '';
}

export function SeccionClinicasGestor() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() =>
    obtenerClinicasGuardadas()
  );
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(() =>
    obtenerClinicaActivaGuardada(obtenerClinicasGuardadas())
  );

  // Alta nueva clínica
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [horaInicio, setHoraInicio] = useState<number>(9);
  const [horaFin, setHoraFin] = useState<number>(20);

  // Edición (lápiz)
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editCodigo, setEditCodigo] = useState('');
  const [editCiudad, setEditCiudad] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editHoraInicio, setEditHoraInicio] = useState<number>(9);
  const [editHoraFin, setEditHoraFin] = useState<number>(20);

  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sincronizar = () => {
      const lista = obtenerClinicasGuardadas();
      setClinicas(lista);
      setClinicaActivaId(obtenerClinicaActivaGuardada(lista));
    };
    window.addEventListener('storage', sincronizar);
    window.addEventListener('murillo-clinica-changed', sincronizar);
    return () => {
      window.removeEventListener('storage', sincronizar);
      window.removeEventListener('murillo-clinica-changed', sincronizar);
    };
  }, []);

  function marcarActiva(id: string) {
    setClinicaActivaId(id);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
        localStorage.setItem('murillo_clinica_activa', id);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function handleAltaClinica(e: React.FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (!nombre.trim()) {
      setMensaje('Introduce el nombre de la clínica para darla de alta.');
      return;
    }

    const id = `clinica-${Date.now()}`;
    const codigoGenerado =
      codigo.trim().toUpperCase() ||
      nombre
        .trim()
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .toUpperCase()
        .slice(0, 4) ||
      'CLN';

    const hIni = Math.max(6, Math.min(22, Number(horaInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(horaFin) || 20));

    const nuevaClinica: ClinicaItem = {
      id,
      codigo: codigoGenerado,
      nombre: nombre.trim(),
      ciudad: ciudad.trim() || '',
      direccion: direccion.trim() || '',
      telefono: telefono.trim() || '',
      activa: true,
      horaInicio: hIni,
      horaFin: hFin,
      profesionales: [],
      despachos: [{ id: `gab-${Date.now()}`, nombre: 'Gabinete 1' }],
    };

    const actualizada = [...clinicas, nuevaClinica];
    setClinicas(actualizada);
    guardarClinicasEnStorage(actualizada);
    marcarActiva(id);

    setNombre('');
    setCodigo('');
    setCiudad('');
    setDireccion('');
    setTelefono('');
    setHoraInicio(9);
    setHoraFin(20);
    setMensaje(`Clínica "${nuevaClinica.nombre}" dada de alta.`);
  }

  function iniciarEdicion(cli: ClinicaItem) {
    setEditandoId(cli.id);
    setEditNombre(cli.nombre || '');
    setEditCodigo(cli.codigo || '');
    setEditCiudad(cli.ciudad || '');
    setEditDireccion(cli.direccion || '');
    setEditTelefono(cli.telefono || '');
    setEditHoraInicio(cli.horaInicio ?? 9);
    setEditHoraFin(cli.horaFin ?? 20);
    setMensaje(null);
  }

  function cancelarEdicion() {
    setEditandoId(null);
  }

  function guardarEdicion(id: string) {
    if (!editNombre.trim()) {
      setMensaje('El nombre de la clínica no puede estar vacío.');
      return;
    }
    const hIni = Math.max(6, Math.min(22, Number(editHoraInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(editHoraFin) || 20));

    const actualizada = clinicas.map((c) =>
      c.id === id
        ? {
            ...c,
            nombre: editNombre.trim(),
            codigo: editCodigo.trim().toUpperCase() || c.codigo,
            ciudad: editCiudad.trim(),
            direccion: editDireccion.trim(),
            telefono: editTelefono.trim(),
            horaInicio: hIni,
            horaFin: hFin,
          }
        : c
    );
    setClinicas(actualizada);
    guardarClinicasEnStorage(actualizada);
    setEditandoId(null);
    setMensaje('Cambios de la clínica guardados.');
  }

  function handleToggleEstado(id: string) {
    const actualizada = clinicas.map((c) =>
      c.id === id ? { ...c, activa: c.activa === false ? true : false } : c
    );
    setClinicas(actualizada);
    guardarClinicasEnStorage(actualizada);
  }

  function handleEliminarClinica(id: string) {
    if (clinicas.length <= 1) {
      setMensaje('Debe mantenerse al menos una clínica dada de alta.');
      return;
    }
    const restante = clinicas.filter((c) => c.id !== id);
    setClinicas(restante);
    guardarClinicasEnStorage(restante);
    if (editandoId === id) setEditandoId(null);
    if (clinicaActivaId === id && restante[0]) {
      marcarActiva(restante[0].id);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#0e848d',
            letterSpacing: '1.5px',
          }}
        >
          CLÍNICAS · ALTA Y CENTROS DADOS DE ALTA
        </div>
        <h2 style={{ margin: '4px 0 12px', fontSize: '17px', color: '#0f172a' }}>
          Dar de alta nueva clínica
        </h2>

        {mensaje && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              color: '#09636a',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {mensaje}
          </div>
        )}

        <form
          onSubmit={handleAltaClinica}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre de clínica *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            placeholder="Código (ej. ZGZ)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            placeholder="Ciudad"
            value={ciudad}
            onChange={(e) => setCiudad(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            placeholder="Dirección"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            placeholder="Teléfono"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            type="number"
            min={6}
            max={22}
            placeholder="Hora inicio"
            value={horaInicio}
            onChange={(e) => setHoraInicio(Number(e.target.value))}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            type="number"
            min={8}
            max={23}
            placeholder="Hora fin"
            value={horaFin}
            onChange={(e) => setHoraFin(Number(e.target.value))}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <button
            type="submit"
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Alta clínica
          </button>
        </form>
      </div>

      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>
          Clínicas dadas de alta ({clinicas.length})
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '12px',
          }}
        >
          {clinicas.map((cli) => {
            const esActiva = cli.id === clinicaActivaId;
            const habilitada = cli.activa !== false;
            const estaEditando = editandoId === cli.id;

            return (
              <div
                key={cli.id}
                style={{
                  border: esActiva ? '1.5px solid #0e848d' : '1px solid #e2e8f0',
                  backgroundColor: esActiva ? '#f8fcfd' : '#ffffff',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                    {cli.nombre} {cli.codigo ? `(${cli.codigo})` : ''}
                  </strong>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor: habilitada ? '#dcfce7' : '#f1f5f9',
                        color: habilitada ? '#15803d' : '#475569',
                      }}
                    >
                      {habilitada ? 'Activa' : 'Inactiva'}
                    </span>

                    <button
                      type="button"
                      onClick={() => (estaEditando ? cancelarEdicion() : iniciarEdicion(cli))}
                      title="Editar clínica"
                      aria-label={`Editar ${cli.nombre}`}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: estaEditando ? '#e0f2fe' : '#ffffff',
                        color: '#0f172a',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✎
                    </button>

                    {clinicas.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleEliminarClinica(cli.id)}
                        title="Eliminar clínica"
                        aria-label={`Eliminar ${cli.nombre}`}
                        style={{
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          color: '#b91c1c',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {estaEditando ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <input
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      placeholder="Nombre"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <input
                        value={editCodigo}
                        onChange={(e) => setEditCodigo(e.target.value)}
                        placeholder="Código"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        value={editCiudad}
                        onChange={(e) => setEditCiudad(e.target.value)}
                        placeholder="Ciudad"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <input
                      value={editDireccion}
                      onChange={(e) => setEditDireccion(e.target.value)}
                      placeholder="Dirección"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px 70px', gap: '6px' }}>
                      <input
                        value={editTelefono}
                        onChange={(e) => setEditTelefono(e.target.value)}
                        placeholder="Teléfono"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        type="number"
                        min={6}
                        max={22}
                        value={editHoraInicio}
                        onChange={(e) => setEditHoraInicio(Number(e.target.value))}
                        style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        type="number"
                        min={8}
                        max={23}
                        value={editHoraFin}
                        onChange={(e) => setEditHoraFin(Number(e.target.value))}
                        style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => guardarEdicion(cli.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#0e848d',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      {[cli.ciudad, cli.direccion, cli.telefono ? `Tel: ${cli.telefono}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'Sin datos adicionales'}
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      Horario: {cli.horaInicio ?? 9}:00 – {cli.horaFin ?? 20}:00
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => marcarActiva(cli.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #0e848d',
                          backgroundColor: esActiva ? '#0e848d' : '#ffffff',
                          color: esActiva ? '#ffffff' : '#0e848d',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {esActiva ? 'Seleccionada' : 'Seleccionar'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleEstado(cli.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f8fafc',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {habilitada ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SeccionClinicasGestor;
