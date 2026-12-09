'use client';

import React, { useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
} from '@/lib/datosClinica';

const CLINICAS_FALLBACK: ClinicaItem[] =
  Array.isArray(CLINICAS_INICIALES) && CLINICAS_INICIALES.length > 0
    ? CLINICAS_INICIALES
    : [
        {
          id: 'clinica-zaragoza-madrid',
          codigo: 'ZGM',
          nombre: 'Clínica Zaragoza - Madrid',
          ciudad: 'Zaragoza',
          direccion: 'Pº Independencia / Zona Centro',
          telefono: '976 000 101',
          activa: true,
          horaInicio: 9,
          horaFin: 20,
          profesionales: [{ id: 'prof-pablo', nombre: 'Dr. Pablo Murillo' }],
          despachos: [{ id: 'gab-1', nombre: 'Gabinete 1' }],
        },
      ];

function leerClinicasLocal(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_FALLBACK;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CLINICAS_FALLBACK;
}

function guardarClinicasLocal(lista: ClinicaItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(lista));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

function leerActivaLocal(lista: ClinicaItem[]): string {
  if (typeof window === 'undefined') return lista[0].id;
  try {
    const saved = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
    if (saved && lista.some((c) => c.id === saved)) return saved;
  } catch {}
  return lista[0].id;
}

export function SeccionClinicasGestor() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => leerClinicasLocal());
  const [activaId, setActivaId] = useState<string>(() => leerActivaLocal(leerClinicasLocal()));
  const [nombre, setNombre] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [horaInicio, setHoraInicio] = useState(9);
  const [horaFin, setHoraFin] = useState(20);
  const [nuevoGabinete, setNuevoGabinete] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const lista = leerClinicasLocal();
      setClinicas(lista);
      setActivaId(leerActivaLocal(lista));
    };
    window.addEventListener('storage', sync);
    window.addEventListener('murillo-clinica-changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('murillo-clinica-changed', sync);
    };
  }, []);

  function seleccionarClinicaActiva(id: string) {
    setActivaId(id);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function handleCrearClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const id = `clinica-${Date.now()}`;
    const codigo = nombre
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .toUpperCase()
      .slice(0, 4) || 'CLN';

    const nueva: ClinicaItem = {
      id,
      codigo,
      nombre: nombre.trim(),
      ciudad: ciudad.trim() || 'General',
      direccion: direccion.trim() || 'Sin dirección indicada',
      telefono: telefono.trim() || '',
      activa: true,
      horaInicio: Math.max(6, Math.min(22, Number(horaInicio) || 9)),
      horaFin: Math.max(8, Math.min(23, Number(horaFin) || 20)),
      profesionales: [],
      despachos: [{ id: `gab-${Date.now()}`, nombre: 'Gabinete 1' }],
    };

    const next = [...clinicas, nueva];
    setClinicas(next);
    guardarClinicasLocal(next);
    seleccionarClinicaActiva(id);
    setNombre('');
    setCiudad('');
    setDireccion('');
    setTelefono('');
  }

  function handleToggleActiva(id: string) {
    const next = clinicas.map((c) => (c.id === id ? { ...c, activa: !c.activa } : c));
    setClinicas(next);
    guardarClinicasLocal(next);
  }

  function handleAnadirGabinete(id: string) {
    const txt = nuevoGabinete.trim();
    if (!txt) return;
    const next = clinicas.map((c) => {
      if (c.id !== id) return c;
      const actuales = Array.isArray(c.despachos) ? c.despachos : [];
      return {
        ...c,
        despachos: [...actuales, { id: `gab-${Date.now()}`, nombre: txt }],
      };
    });
    setClinicas(next);
    guardarClinicasLocal(next);
    setNuevoGabinete('');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#0e848d', letterSpacing: '1.5px' }}>
          SECCIÓN CLÍNICAS · CENTROS Y GABINETES
        </div>
        <div style={{ fontSize: '13px', color: '#475569' }}>
          Alta, activación, horario y gabinetes por centro clínico.
        </div>
      </div>

      <form
        onSubmit={handleCrearClinica}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '8px',
        }}
      >
        <input
          placeholder="Nombre de clínica *"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          placeholder="Ciudad"
          value={ciudad}
          onChange={(e) => setCiudad(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          placeholder="Dirección"
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          placeholder="Teléfono"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="number"
          min={6}
          max={22}
          value={horaInicio}
          onChange={(e) => setHoraInicio(Number(e.target.value))}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="number"
          min={8}
          max={23}
          value={horaFin}
          onChange={(e) => setHoraFin(Number(e.target.value))}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <button
          type="submit"
          style={{
            padding: '9px 12px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: '#0e848d',
            color: '#ffffff',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          + Nueva clínica
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '12px' }}>
        {clinicas.map((c) => {
          const esActiva = c.id === activaId;
          return (
            <div
              key={c.id}
              style={{
                backgroundColor: '#ffffff',
                border: esActiva ? '1.5px solid #0e848d' : '1px solid #d6e3e7',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong>{c.nombre}</strong>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: c.activa !== false ? '#dcfce7' : '#f1f5f9',
                    color: c.activa !== false ? '#15803d' : '#475569',
                  }}
                >
                  {c.activa !== false ? 'Activa' : 'Inactiva'}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                {c.ciudad || ''} {c.direccion ? `· ${c.direccion}` : ''} {c.telefono ? `· Tel: ${c.telefono}` : ''}
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                Horario: {c.horaInicio}:00 – {c.horaFin}:00 · Gabinetes:{' '}
                {(c.despachos || []).map((d) => d.nombre).join(', ') || 'Ninguno'}
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => seleccionarClinicaActiva(c.id)}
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
                  {esActiva ? 'Clínica seleccionada' : 'Activar centro'}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActiva(c.id)}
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
                  {c.activa !== false ? 'Desactivar' : 'Habilitar'}
                </button>
              </div>
              {esActiva && (
                <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                  <input
                    placeholder="Nuevo gabinete (ej. Gabinete 2)"
                    value={nuevoGabinete}
                    onChange={(e) => setNuevoGabinete(e.target.value)}
                    style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAnadirGabinete(c.id)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + Gabinete
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SeccionClinicasGestor;
