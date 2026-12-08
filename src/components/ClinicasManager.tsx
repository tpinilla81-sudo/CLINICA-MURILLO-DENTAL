'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/lib/datosClinica';

export type {
  ClinicaItem,
  ProfesionalClinica,
  DespachoClinica,
} from '@/lib/datosClinica';
export {
  CLINICAS_INICIALES,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/lib/datosClinica';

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

export function ClinicasManager() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [activaId, setActivaId] = useState<string>(CLINICAS_INICIALES[0].id);

  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);

  const guardarClinicas = useCallback(
    (lista: ClinicaItem[], siguienteActiva?: string) => {
      setClinicas(lista);
      try {
        localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(lista));
        localStorage.setItem('murillo_clinicas', JSON.stringify(lista));
        if (siguienteActiva) {
          setActivaId(siguienteActiva);
          localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, siguienteActiva);
          localStorage.setItem('murillo_clinica_activa', siguienteActiva);
        }
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      } catch {}
    },
    []
  );

  const cargar = useCallback(() => {
    try {
      const raw =
        localStorage.getItem(STORAGE_CLINICAS_KEY) ||
        localStorage.getItem('murillo_clinicas');
      let lista: ClinicaItem[] = CLINICAS_INICIALES;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          lista = parsed.map((item: Partial<ClinicaItem>, idx: number) => ({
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
      setClinicas(lista);

      const savedActiva =
        localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY) ||
        localStorage.getItem('murillo_clinica_activa');
      const activaValida =
        savedActiva && lista.some((c) => c.id === savedActiva)
          ? savedActiva
          : lista[0]?.id || 'clinica-zaragoza-madrid';
      setActivaId(activaValida);
    } catch {
      setClinicas(CLINICAS_INICIALES);
    }
  }, []);

  useEffect(() => {
    cargar();
    window.addEventListener('storage', cargar);
    window.addEventListener('murillo-clinica-changed', cargar);
    return () => {
      window.removeEventListener('storage', cargar);
      window.removeEventListener('murillo-clinica-changed', cargar);
    };
  }, [cargar]);

  function handleCrearClinica(e: React.FormEvent) {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) return;

    const slug = nombreLimpio
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const nuevoId = `clinica-${slug || Date.now()}-${Date.now()
      .toString()
      .slice(-4)}`;
    const codigoLimpio =
      codigo.trim().toUpperCase() ||
      nombreLimpio
        .split(/\s+/)
        .map((p) => p[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 4) ||
      'CLN';

    const nueva: ClinicaItem = {
      id: nuevoId,
      codigo: codigoLimpio,
      nombre: nombreLimpio,
      ciudad: ciudad.trim() || 'Navarra / Aragón',
      direccion: direccion.trim() || 'Dirección por confirmar',
      telefono: telefono.trim() || '',
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      profesionales: [],
      despachos: [{ id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' }],
      integrantes: [],
    };

    const actualizada = [...clinicas, nueva];
    guardarClinicas(actualizada, nueva.id);
    setNombre('');
    setCodigo('');
    setCiudad('');
    setDireccion('');
    setTelefono('');
    setMensaje(`Clínica "${nueva.nombre}" añadida y seleccionada.`);
  }

  function handleSeleccionarActiva(id: string) {
    setActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      localStorage.setItem('murillo_clinica_activa', id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
    setMensaje('Clínica activa actualizada.');
  }

  function handleRestaurarDefecto() {
    guardarClinicas(CLINICAS_INICIALES, CLINICAS_INICIALES[0].id);
    setMensaje('Se han restaurado las clínicas por defecto.');
  }

  function handleEliminarClinica(id: string) {
    if (clinicas.length <= 1) return;
    const filtradas = clinicas.filter((c) => c.id !== id);
    const siguiente = activaId === id ? filtradas[0].id : activaId;
    guardarClinicas(filtradas, siguiente);
    setMensaje('Clínica eliminada.');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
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
              fontWeight: 700,
              letterSpacing: '2px',
              color: BRAND.primary,
            }}
          >
            GESTIÓN MULTICLÍNICA
          </div>
          <h2
            style={{
              margin: '2px 0 0',
              fontSize: '20px',
              fontWeight: 600,
              color: BRAND.ink,
            }}
          >
            Clínicas ({clinicas.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={handleRestaurarDefecto}
          style={{
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 600,
            color: BRAND.ink,
            backgroundColor: BRAND.panelBg,
            border: `1px solid ${BRAND.borderStrong}`,
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          Restaurar clínicas iniciales
        </button>
      </div>

      {mensaje && (
        <div
          style={{
            backgroundColor: BRAND.softBg,
            border: `1px solid ${BRAND.soft}`,
            color: BRAND.primaryDark,
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          {mensaje}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
          gap: '14px',
        }}
      >
        {clinicas.map((cl) => {
          const esActiva = cl.id === activaId;
          return (
            <div
              key={cl.id}
              style={{
                backgroundColor: BRAND.surface,
                border: `1px solid ${esActiva ? BRAND.primary : BRAND.border}`,
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: esActiva
                  ? '0 0 0 1px rgba(14,132,141,0.2)'
                  : 'none',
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
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: esActiva ? BRAND.primary : BRAND.softBg,
                    color: esActiva ? '#ffffff' : BRAND.primaryDark,
                  }}
                >
                  {cl.codigo} {esActiva ? '· ACTIVA' : ''}
                </span>
                {clinicas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleEliminarClinica(cl.id)}
                    style={{
                      fontSize: '11px',
                      color: '#b91c1c',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    Eliminar
                  </button>
                )}
              </div>

              <div
                style={{ fontSize: '15px', fontWeight: 600, color: BRAND.ink }}
              >
                {cl.nombre}
              </div>
              <div style={{ fontSize: '12px', color: BRAND.muted }}>
                {cl.ciudad} {cl.direccion ? `· ${cl.direccion}` : ''}
              </div>
              {cl.telefono && (
                <div style={{ fontSize: '12px', color: BRAND.muted }}>
                  Tel: {cl.telefono}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleSeleccionarActiva(cl.id)}
                style={{
                  marginTop: '6px',
                  height: '34px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: '6px',
                  cursor: 'pointer',
                  backgroundColor: esActiva ? BRAND.softBg : BRAND.primary,
                  color: esActiva ? BRAND.primaryDark : '#ffffff',
                  border: `1px solid ${esActiva ? BRAND.soft : BRAND.primaryDark}`,
                }}
              >
                {esActiva ? 'Clínica activa' : 'Usar esta clínica'}
              </button>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleCrearClinica}
        style={{
          backgroundColor: BRAND.surface,
          border: `1px solid ${BRAND.border}`,
          borderRadius: '10px',
          padding: '18px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          alignItems: 'end',
        }}
      >
        <label
          htmlFor="clinica-nombre"
          style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}
        >
          Nombre de la clínica *
          <input
            id="clinica-nombre"
            name="nombre"
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Clínica Tudela"
            style={{
              width: '100%',
              height: '36px',
              marginTop: '4px',
              padding: '0 10px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          />
        </label>

        <label
          htmlFor="clinica-codigo"
          style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}
        >
          Código
          <input
            id="clinica-codigo"
            name="codigo"
            type="text"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="TUD"
            style={{
              width: '100%',
              height: '36px',
              marginTop: '4px',
              padding: '0 10px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          />
        </label>

        <label
          htmlFor="clinica-ciudad"
          style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}
        >
          Ciudad
          <input
            id="clinica-ciudad"
            name="ciudad"
            type="text"
            value={ciudad}
            onChange={(e) => setCiudad(e.target.value)}
            placeholder="Tudela"
            style={{
              width: '100%',
              height: '36px',
              marginTop: '4px',
              padding: '0 10px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          />
        </label>

        <label
          htmlFor="clinica-direccion"
          style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}
        >
          Dirección
          <input
            id="clinica-direccion"
            name="direccion"
            type="text"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            placeholder="Calle / Plaza"
            style={{
              width: '100%',
              height: '36px',
              marginTop: '4px',
              padding: '0 10px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          />
        </label>

        <label
          htmlFor="clinica-telefono"
          style={{ fontSize: '12px', fontWeight: 600, color: BRAND.ink }}
        >
          Teléfono
          <input
            id="clinica-telefono"
            name="telefono"
            type="text"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="948 000 000"
            style={{
              width: '100%',
              height: '36px',
              marginTop: '4px',
              padding: '0 10px',
              fontSize: '13px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '6px',
            }}
          />
        </label>

        <button
          type="submit"
          style={{
            height: '36px',
            padding: '0 16px',
            fontSize: '13px',
            fontWeight: 600,
            color: '#ffffff',
            backgroundColor: BRAND.primary,
            border: `1px solid ${BRAND.primaryDark}`,
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          + Añadir clínica
        </button>
      </form>
    </div>
  );
}

export default ClinicasManager;
