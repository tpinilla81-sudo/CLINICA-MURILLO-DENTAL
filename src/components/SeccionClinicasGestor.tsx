'use client';

import React, { useEffect, useState } from 'react';
import { ClinicaResumen, useClinicaActiva } from '@/hooks/useClinicaActiva';

/**
 * Gestión de clínicas del panel del gestor. Interfaz idéntica; el CRUD ahora
 * es persistente en PostgreSQL (/api/clinicas) en lugar de localStorage.
 */

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
};

type ClinicaAPI = ClinicaResumen;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

export function SeccionClinicasGestor() {
  const { clinicas, clinicaActivaId, seleccionarClinica, recargar } = useClinicaActiva();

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
    if (typeof window !== 'undefined') {
      const onCambio = () => void recargar();
      window.addEventListener('murillo-clinica-changed', onCambio);
      return () => window.removeEventListener('murillo-clinica-changed', onCambio);
    }
  }, [recargar]);

  async function handleAltaClinica(e: React.FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (!nombre.trim()) {
      setMensaje('Introduce el nombre de la clínica para darla de alta.');
      return;
    }

    const hIni = Math.max(6, Math.min(22, Number(horaInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(horaFin) || 20));

    const data = await api<{ ok: boolean; error?: string; clinica?: { id: string } }>(
      '/api/clinicas',
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          codigo: codigo.trim().toUpperCase(),
          ciudad: ciudad.trim(),
          direccion: direccion.trim(),
          telefono: telefono.trim(),
          horaInicio: hIni,
          horaFin: hFin,
        }),
      }
    );

    if (!data.ok) {
      setMensaje(data.error || 'No se pudo dar de alta la clínica.');
      return;
    }

    setNombre('');
    setCodigo('');
    setCiudad('');
    setDireccion('');
    setTelefono('');
    setHoraInicio(9);
    setHoraFin(20);
    setMensaje(`Clínica «${nombre.trim()}» dada de alta con su Gabinete 1.`);
    await recargar();
    if (data.clinica?.id) seleccionarClinica(data.clinica.id);
  }

  function iniciarEdicion(cli: ClinicaAPI) {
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

  async function guardarEdicion(id: string) {
    if (!editNombre.trim()) {
      setMensaje('El nombre de la clínica no puede estar vacío.');
      return;
    }
    const hIni = Math.max(6, Math.min(22, Number(editHoraInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(editHoraFin) || 20));

    const data = await api<{ ok: boolean; error?: string }>('/api/clinicas', {
      method: 'PATCH',
      body: JSON.stringify({
        id,
        nombre: editNombre.trim(),
        codigo: editCodigo.trim().toUpperCase(),
        ciudad: editCiudad.trim(),
        direccion: editDireccion.trim(),
        telefono: editTelefono.trim(),
        horaInicio: hIni,
        horaFin: hFin,
      }),
    });

    if (!data.ok) {
      setMensaje(data.error || 'No se pudieron guardar los cambios.');
      return;
    }
    setEditandoId(null);
    setMensaje('Cambios de la clínica guardados.');
    await recargar();
  }

  async function handleToggleEstado(id: string, activa: boolean) {
    const data = await api<{ ok: boolean; error?: string }>('/api/clinicas', {
      method: 'PATCH',
      body: JSON.stringify({ id, activa: !activa }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo cambiar el estado de la clínica.');
      return;
    }
    await recargar();
  }

  async function handleEliminarClinica(id: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/clinicas?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo eliminar la clínica.');
      return;
    }
    if (editandoId === id) setEditandoId(null);
    await recargar();
  }

  const listaVisible: ClinicaAPI[] = clinicas as ClinicaAPI[];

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
            style={inputStyle}
          />
          <input
            placeholder="Código (ej. ZGZ)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Ciudad"
            value={ciudad}
            onChange={(e) => setCiudad(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Dirección"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Teléfono"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={inputStyle}
          />
          <input
            type="number"
            min={6}
            max={22}
            placeholder="Hora inicio"
            value={horaInicio}
            onChange={(e) => setHoraInicio(Number(e.target.value))}
            style={inputStyle}
          />
          <input
            type="number"
            min={8}
            max={23}
            placeholder="Hora fin"
            value={horaFin}
            onChange={(e) => setHoraFin(Number(e.target.value))}
            style={inputStyle}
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
          Clínicas dadas de alta ({listaVisible.length})
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '12px',
          }}
        >
          {listaVisible.map((cli) => {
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

                    {listaVisible.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleEliminarClinica(cli.id)}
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
                        onClick={() => void guardarEdicion(cli.id)}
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

                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Profesionales: {cli.profesionales.length} · Gabinetes: {cli.despachos.length}
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => seleccionarClinica(cli.id)}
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
                        onClick={() => void handleToggleEstado(cli.id, habilitada)}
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
