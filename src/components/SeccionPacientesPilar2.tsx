'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import OdontogramaFDI, {
  CaraDental,
  EstadoPiezaDental,
  RegistroPiezaGrafico,
} from '@/components/OdontogramaFDI';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';
import { useSesion } from '@/hooks/useSesion';

/**
 * Pacientes (Pilar 02). Interfaz idéntica; los datos ya no viven en
 * localStorage sino en PostgreSQL (/api/pacientes y la ficha clínica
 * /api/pacientes/[id]/clinica con odontograma, notas y Tetoque reales).
 */

interface PacienteUI {
  id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  dni?: string;
  clinicaId?: string;
  alergias?: string;
  medicacion?: string;
  consentimientoFirmado: boolean;
  fechaAlta: string;
  numHistoria?: string;
  aceptaWhatsapp: boolean;
}

interface NotaClinicaUI {
  id: string;
  fecha: string;
  profesional: string;
  motivo: string;
  evolucion: string;
}

interface SeguimientoTetoqueUI {
  id: string;
  fechaRegistro: string;
  piezaRef?: string;
  tratamientoRef: string;
  oclusionSensibilidad: string;
  observaciones: string;
  revisionProgramadaFecha?: string;
  recordatorioWhatsappProgramado: boolean;
  resuelto: boolean;
}

interface FichaClinica {
  odontograma: {
    piezas: Record<string, EstadoPiezaDental>;
    graficos: Record<string, RegistroPiezaGrafico>;
  };
  notasClinicas: NotaClinicaUI[];
  revisionesTetoque: SeguimientoTetoqueUI[];
}

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

export function SeccionPacientesPilar2({
  pacienteInicialId,
}: {
  pacienteInicialId?: string;
}) {
  const { clinicas, clinicaActiva, clinicaActivaId, seleccionarClinica } =
    useClinicaActiva();
  const { sesion } = useSesion();

  const [pacientes, setPacientes] = useState<PacienteUI[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [pacienteSelId, setPacienteSelId] = useState<string>(pacienteInicialId || '');
  const [soloClinicaActiva, setSoloClinicaActiva] = useState<boolean>(false);
  const [ficha, setFicha] = useState<FichaClinica | null>(null);

  // Alta en padrón
  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [telefono, setTelefono] = useState('');
  const [dni, setDni] = useState('');
  const [alergias, setAlergias] = useState('');
  const [medicacion, setMedicacion] = useState('');
  const [consentimientoFirmado, setConsentimientoFirmado] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  const [estadoPiezaActiva, setEstadoPiezaActiva] = useState<EstadoPiezaDental>('caries');
  const [piezaTetoque, setPiezaTetoque] = useState('16');
  const [guardandoOdonto, setGuardandoOdonto] = useState(false);

  // Tetoque
  const [tratamientoTetoque, setTratamientoTetoque] = useState('Corona / Prótesis');
  const [tipoTetoque, setTipoTetoque] =
    useState<'toque_oclusal' | 'sensibilidad' | 'molestia_revision' | 'sin_molestias'>('toque_oclusal');
  const [obsTetoque, setObsTetoque] = useState('');
  const [fechaRevTetoque, setFechaRevTetoque] = useState('');
  const [waTetoque, setWaTetoque] = useState(true);

  // Notas
  const [motivoNota, setMotivoNota] = useState('Consulta clínica');
  const [textoNota, setTextoNota] = useState('');

  const cargarPacientes = useCallback(async () => {
    try {
      const data = await api<{ ok: boolean; pacientes?: PacienteUI[] }>(
        `/api/pacientes?q=${encodeURIComponent(busqueda.trim())}`
      );
      if (data.ok && data.pacientes) {
        setPacientes(data.pacientes);
        setPacienteSelId((prev) => {
          if (prev && data.pacientes?.some((p) => p.id === prev)) return prev;
          return data.pacientes?.[0]?.id || '';
        });
      }
    } catch {
      // mantener listado actual
    }
  }, [busqueda]);

  const cargarFicha = useCallback(async (pacienteId: string) => {
    if (!pacienteId) {
      setFicha(null);
      return;
    }
    try {
      const data = await api<{
        ok: boolean;
        ficha?: FichaClinica & {
          alergias?: string | null;
          medicacion?: string | null;
        };
        error?: string;
      }>(`/api/pacientes/${pacienteId}/clinica`);
      if (data.ok && data.ficha) {
        setFicha({
          odontograma: data.ficha.odontograma,
          notasClinicas: data.ficha.notasClinicas,
          revisionesTetoque: data.ficha.revisionesTetoque,
        });
      } else {
        setFicha(null);
      }
    } catch {
      setFicha(null);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void cargarPacientes(), 250);
    return () => clearTimeout(t);
  }, [cargarPacientes]);

  useEffect(() => {
    void cargarFicha(pacienteSelId);
  }, [pacienteSelId, cargarFicha]);

  const pacientesFiltrados = useMemo(() => {
    return pacientes.filter((p) => {
      if (soloClinicaActiva && p.clinicaId && p.clinicaId !== clinicaActivaId) {
        return false;
      }
      return true;
    });
  }, [pacientes, soloClinicaActiva, clinicaActivaId]);

  const pacienteActual = useMemo(
    () => pacientes.find((p) => p.id === pacienteSelId) || null,
    [pacientes, pacienteSelId]
  );

  function cambiarClinica(nextId: string) {
    seleccionarClinica(nextId);
  }

  async function handleAltaPaciente(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (!nombre.trim() || !apellidos.trim() || !telefono.trim()) {
      setAviso('Completa nombre, apellidos y teléfono para registrar al paciente.');
      return;
    }

    const data = await api<{ ok: boolean; error?: string; paciente?: PacienteUI }>(
      '/api/pacientes',
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          apellidos: apellidos.trim(),
          telefono: telefono.trim(),
          dni: dni.trim(),
          clinicaId: clinicaActivaId,
          alergias: alergias.trim(),
          medicacion: medicacion.trim(),
          consentimientoFirmado,
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo registrar al paciente.');
      return;
    }

    setNombre('');
    setApellidos('');
    setTelefono('');
    setDni('');
    setAlergias('');
    setMedicacion('');
    setConsentimientoFirmado(true);
    setAviso(`Paciente registrado en padrón con nº de historia ${data.paciente?.numHistoria || '—'}.`);
    await cargarPacientes();
    if (data.paciente?.id) setPacienteSelId(data.paciente.id);
  }

  async function registrarOdontograma(
    pieza: string,
    caraDental: 'PIEZA_COMPLETA' | CaraDental,
    estadoHallazgo: EstadoPiezaDental
  ) {
    if (!pacienteActual || guardandoOdonto) return;
    setGuardandoOdonto(true);
    try {
      await api(`/api/pacientes/${pacienteActual.id}/clinica`, {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'ODONTOGRAMA',
          piezaDental: Number(pieza),
          caraDental,
          estadoHallazgo,
        }),
      });
      await cargarFicha(pacienteActual.id);
    } catch {
      // sin conexión: el estado actual sigue visible
    } finally {
      setGuardandoOdonto(false);
    }
  }

  function handleClickPiezaGrafica(pieza: string) {
    setPiezaTetoque(pieza);
    if (!pacienteActual) return;

    const estadoGeneral = ficha?.odontograma.piezas[pieza] || 'sano';

    if (estadoPiezaActiva === 'sano') {
      void registrarOdontograma(pieza, 'PIEZA_COMPLETA', 'sano');
      return;
    }
    if (
      estadoPiezaActiva === 'corona' ||
      estadoPiezaActiva === 'implante' ||
      estadoPiezaActiva === 'endodoncia' ||
      estadoPiezaActiva === 'ausente'
    ) {
      const siguiente: EstadoPiezaDental =
        estadoGeneral === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;
      void registrarOdontograma(pieza, 'PIEZA_COMPLETA', siguiente);
    }
  }

  function handleClickCaraGrafica(pieza: string, cara: CaraDental) {
    setPiezaTetoque(pieza);
    if (!pacienteActual) return;

    const prevReg = ficha?.odontograma.graficos[pieza] || { estadoGeneral: 'sano', caras: {} };
    const prevCaras = prevReg.caras || {};

    if (estadoPiezaActiva === 'sano') {
      if (prevCaras[cara]) {
        void registrarOdontograma(pieza, cara, 'sano');
      }
      return;
    }
    if (estadoPiezaActiva === 'caries' || estadoPiezaActiva === 'obturacion') {
      const nuevoEstado: EstadoPiezaDental =
        prevCaras[cara] === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;
      void registrarOdontograma(pieza, cara, nuevoEstado);
    }
  }

  async function handleGuardarTetoque(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual) return;

    const piezaNum = Number(piezaTetoque.replace(/[^0-9]/g, ''));
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/pacientes/${pacienteActual.id}/clinica`,
      {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'TETOQUE',
          tipo: tipoTetoque,
          piezaDental: Number.isInteger(piezaNum) && piezaNum > 0 ? piezaNum : null,
          descripcionSintoma:
            obsTetoque.trim() || 'Control de toque/oclusión, sensibilidad y revisión.',
          ajusteRealizado: tratamientoTetoque.trim() || 'Revisión',
          fechaCitaControl: fechaRevTetoque || null,
          requiereSeguimientoWa: waTetoque,
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo guardar el control Tetoque.');
      return;
    }
    setObsTetoque('');
    setFechaRevTetoque('');
    setAviso(
      fechaRevTetoque
        ? 'Control Tetoque guardado con cita de revisión creada en agenda.'
        : 'Control Tetoque guardado.'
    );
    await cargarFicha(pacienteActual.id);
  }

  async function handleToggleResueltoTetoque(id: string) {
    if (!pacienteActual) return;
    await api(`/api/pacientes/${pacienteActual.id}/clinica`, {
      method: 'PATCH',
      body: JSON.stringify({ tetoqueId: id }),
    });
    await cargarFicha(pacienteActual.id);
  }

  async function handleGuardarNota(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual || !textoNota.trim()) return;

    const data = await api<{ ok: boolean; error?: string }>(
      `/api/pacientes/${pacienteActual.id}/clinica`,
      {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'NOTA_CLINICA',
          titulo: motivoNota.trim() || 'Evolución clínica',
          evolucion: textoNota.trim(),
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo guardar la nota clínica.');
      return;
    }
    setTextoNota('');
    await cargarFicha(pacienteActual.id);
  }

  const piezasActuales = ficha?.odontograma.piezas || {};
  const registrosGraficosActuales = ficha?.odontograma.graficos || {};
  const tetoquesPaciente = ficha?.revisionesTetoque || [];
  const notasPaciente = ficha?.notasClinicas || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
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
              fontSize: '11px',
              fontWeight: 800,
              color: '#0e848d',
              letterSpacing: '1.5px',
            }}
          >
            SECCIÓN PACIENTES · PILAR 02 (HISTORIA CLÍNICA, ODONTOGRAMA GRÁFICO &amp; TETOQUE)
          </div>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Padrón de pacientes y expediente clínico del Pilar 02 ({clinicaActiva?.nombre || ''}).
          </div>
        </div>

        <label style={{ fontSize: '12px', fontWeight: 700 }}>
          Clínica:{' '}
          <select
            value={clinicaActivaId}
            onChange={(e) => cambiarClinica(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            {clinicas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>

      {aviso && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#eef7f9',
            border: '1px solid #bddbe2',
            color: '#09636a',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          {aviso}
        </div>
      )}

      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <h2 style={{ margin: '0 0 10px', fontSize: '17px' }}>Alta en padrón de pacientes</h2>
        <form
          onSubmit={handleAltaPaciente}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Apellidos *"
            value={apellidos}
            onChange={(e) => setApellidos(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Teléfono *"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="DNI / NIE"
            value={dni}
            onChange={(e) => setDni(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Alergias"
            value={alergias}
            onChange={(e) => setAlergias(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Medicación"
            value={medicacion}
            onChange={(e) => setMedicacion(e.target.value)}
            style={inputStyle}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <input
              type="checkbox"
              checked={consentimientoFirmado}
              onChange={(e) => setConsentimientoFirmado(e.target.checked)}
            />
            Consentimiento clínico
          </label>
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
            + Dar de alta paciente
          </button>
        </form>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 310px) 1fr', gap: '16px', alignItems: 'start' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <input
            placeholder="Buscar paciente..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={inputStyle}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569' }}>
            <input
              type="checkbox"
              checked={soloClinicaActiva}
              onChange={(e) => setSoloClinicaActiva(e.target.checked)}
            />
            Solo clínica activa
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {pacientesFiltrados.map((p) => {
              const sel = p.id === pacienteSelId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPacienteSelId(p.id)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: sel ? '1.5px solid #0e848d' : '1px solid #e2e8f0',
                    backgroundColor: sel ? '#eef7f9' : '#ffffff',
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                >
                  <strong>
                    {p.nombre} {p.apellidos}
                  </strong>
                  <div style={{ fontSize: '12px', color: '#475569' }}>
                    Tel: {p.telefono}{p.numHistoria ? ` · ${p.numHistoria}` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {!pacienteActual ? (
            <div style={{ fontSize: '14px', color: '#64748b' }}>
              Selecciona un paciente del padrón para abrir su Pilar 02.
            </div>
          ) : (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '18px' }}>
                  Expediente Pilar 02 · {pacienteActual.nombre} {pacienteActual.apellidos}
                </h2>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                  Alergias: <strong>{pacienteActual.alergias || 'Ninguna'}</strong> · Medicación:{' '}
                  <strong>{pacienteActual.medicacion || 'Ninguna'}</strong> · Consentimiento:{' '}
                  <strong>{pacienteActual.consentimientoFirmado ? 'Firmado' : 'Pendiente'}</strong>
                </div>
              </div>

              <OdontogramaFDI
                piezas={piezasActuales}
                registrosGraficos={registrosGraficosActuales}
                estadoActivo={estadoPiezaActiva}
                piezaSeleccionada={piezaTetoque}
                onCambiarEstadoActivo={setEstadoPiezaActiva}
                onClickPieza={handleClickPiezaGrafica}
                onClickCara={handleClickCaraGrafica}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                  gap: '12px',
                }}
              >
                <form
                  onSubmit={handleGuardarTetoque}
                  style={{
                    backgroundColor: '#f0fdfa',
                    border: '1px solid #99f6e4',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#0d9488' }}>
                    PILAR TETOQUE (OCLUSIÓN / SENSIBILIDAD / REVISIÓN)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <input
                      placeholder="Pieza (ej. 16)"
                      value={piezaTetoque}
                      onChange={(e) => setPiezaTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                    <input
                      placeholder="Tratamiento"
                      value={tratamientoTetoque}
                      onChange={(e) => setTratamientoTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                    <select
                      value={tipoTetoque}
                      onChange={(e) =>
                        setTipoTetoque(
                          e.target.value as 'toque_oclusal' | 'sensibilidad' | 'molestia_revision' | 'sin_molestias'
                        )
                      }
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    >
                      <option value="toque_oclusal">Toque / oclusión</option>
                      <option value="sensibilidad">Sensibilidad</option>
                      <option value="molestia_revision">Molestia / revisión</option>
                      <option value="sin_molestias">Sin molestias</option>
                    </select>
                    <input
                      type="date"
                      value={fechaRevTetoque}
                      onChange={(e) => setFechaRevTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                  </div>
                  <input
                    placeholder="Observaciones de ajuste o revisión"
                    value={obsTetoque}
                    onChange={(e) => setObsTetoque(e.target.value)}
                    style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                  />
                  <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={waTetoque}
                      onChange={(e) => setWaTetoque(e.target.checked)}
                    />
                    Recordatorio automático WhatsApp
                  </label>
                  <button
                    type="submit"
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#0d9488',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Guardar control Tetoque
                  </button>

                  {tetoquesPaciente.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        fontSize: '12px',
                        backgroundColor: '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <strong>{t.tratamientoRef}</strong> {t.piezaRef ? `(P.${t.piezaRef})` : ''} ·{' '}
                        {t.oclusionSensibilidad} · {t.observaciones}
                        {t.revisionProgramadaFecha ? (
                          <span style={{ color: '#0d9488', fontWeight: 700 }}>
                            {' '}· Revisión: {t.revisionProgramadaFecha}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleResueltoTetoque(t.id)}
                        style={{
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid #99f6e4',
                          backgroundColor: t.resuelto ? '#d1fae5' : '#f8fafc',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {t.resuelto ? 'Resuelto' : 'Pendiente'}
                      </button>
                    </div>
                  ))}
                </form>

                <form
                  onSubmit={handleGuardarNota}
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                    NOTAS CLÍNICAS Y EVOLUCIÓN
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px' }}>
                    <input
                      value={sesion?.nombre || 'Profesional'}
                      readOnly
                      title="La nota queda firmada por tu cuenta de acceso"
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', color: '#64748b' }}
                    />
                    <input
                      placeholder="Motivo"
                      value={motivoNota}
                      onChange={(e) => setMotivoNota(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Evolución, diagnóstico o procedimiento realizado..."
                    value={textoNota}
                    onChange={(e) => setTextoNota(e.target.value)}
                    style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                  />
                  <button
                    type="submit"
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#0e848d',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + Añadir nota clínica
                  </button>

                  {notasPaciente.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        fontSize: '12px',
                        backgroundColor: '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <strong>{n.fecha}</strong> · {n.profesional} ({n.motivo}): {n.evolucion}
                    </div>
                  ))}
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SeccionPacientesPilar2;
