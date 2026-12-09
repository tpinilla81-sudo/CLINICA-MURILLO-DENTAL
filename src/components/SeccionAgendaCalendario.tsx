'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';

/**
 * Agenda (Pilar 01). Misma rejilla semanal que siempre, con datos reales de
 * /api/citas (PostgreSQL). Se añade el formulario «Nueva cita» — antes las
 * citas se precargaban en localStorage, así que sin él la agenda quedaría
 * vacía para siempre — y el cambio de estado con verificación en servidor.
 */

const ESTADOS_CITA: { id: string; etiqueta: string; bg: string; border: string; text: string }[] = [
  { id: 'PROGRAMADA', etiqueta: 'Programada', bg: '#e0f2fe', border: '#7dd3fc', text: '#0369a1' },
  { id: 'CONFIRMADA_WHATSAPP', etiqueta: 'Confirmada', bg: '#dcfce7', border: '#86efac', text: '#15803d' },
  { id: 'EN_SALA_ESPERA', etiqueta: 'En sala de espera', bg: '#fef9c3', border: '#fde047', text: '#a16207' },
  { id: 'EN_GABINETE', etiqueta: 'En gabinete', bg: '#e0e7ff', border: '#a5b4fc', text: '#4338ca' },
  { id: 'COMPLETADA', etiqueta: 'Completada', bg: '#f1f5f9', border: '#cbd5e1', text: '#334155' },
  { id: 'CANCELADA', etiqueta: 'Cancelada', bg: '#fee2e2', border: '#fca5a5', text: '#b91c1c' },
  { id: 'NO_PRESENTADO', etiqueta: 'No presentado', bg: '#ffe4e6', border: '#fda4af', text: '#9f1239' },
];

const COLOR_ESTADO = Object.fromEntries(
  ESTADOS_CITA.map((e) => [e.id, { bg: e.bg, border: e.border, text: e.text }])
) as Record<string, { bg: string; border: string; text: string }>;

interface CitaAgenda {
  id: string;
  clinicaId: string | null;
  fecha: string;
  hora: string;
  fechaHoraInicio: string;
  duracionMinutos: number;
  motivo: string;
  estado: string;
  esRevisionTetoque: boolean;
  notasRecepcion?: string | null;
  enlaceWhatsapp: string | null;
  paciente: { id: string; nombre: string; apellidos: string; telefonoMovil: string; aceptaWhatsapp: boolean };
  doctor: { id: string; nombre: string } | null;
  sillon: { id: string; nombre: string } | null;
}

interface PacienteOpcion {
  id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
}

function formatearFechaISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function desplazarFechaISO(baseISO: string, dias: number): string {
  const base = new Date(`${baseISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) return formatearFechaISO(new Date());
  base.setDate(base.getDate() + dias);
  return formatearFechaISO(base);
}

function obtenerDiasSemana(baseISO: string): string[] {
  const base = new Date(`${baseISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) base.setTime(new Date().getTime());
  const diaSemana = base.getDay();
  const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  const lunes = new Date(base);
  lunes.setDate(base.getDate() + diffLunes);

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + idx);
    return formatearFechaISO(d);
  });
}

function etiquetaDia(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

const inputStyle: React.CSSProperties = {
  padding: '7px 9px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12px',
  backgroundColor: '#ffffff',
};

export function SeccionAgendaCalendario() {
  const { clinicas, clinicaActiva, clinicaActivaId, seleccionarClinica } =
    useClinicaActiva();

  const [citas, setCitas] = useState<CitaAgenda[]>([]);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() =>
    formatearFechaISO(new Date())
  );
  const [vista, setVista] = useState<'semana' | 'dia'>('semana');
  const [filtroProfesional, setFiltroProfesional] = useState<string>('ALL');
  const [filtroGabinete, setFiltroGabinete] = useState<string>('ALL');
  const [filtroEstado, setFiltroEstado] = useState<string>('ALL');
  const [aviso, setAviso] = useState<string | null>(null);

  // Formulario nueva cita
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pacientesOpciones, setPacientesOpciones] = useState<PacienteOpcion[]>([]);
  const [nuevoPacienteId, setNuevoPacienteId] = useState('');
  const [nuevaHora, setNuevaHora] = useState('10:00');
  const [nuevaDuracion, setNuevaDuracion] = useState(30);
  const [nuevoMotivo, setNuevoMotivo] = useState('');
  const [nuevoDoctorId, setNuevoDoctorId] = useState('');
  const [nuevoSillonId, setNuevoSillonId] = useState('');
  const [creandoCita, setCreandoCita] = useState(false);

  const diasVisibles = useMemo(() => {
    if (vista === 'dia') return [fechaSeleccionada];
    return obtenerDiasSemana(fechaSeleccionada);
  }, [vista, fechaSeleccionada]);

  const cargarCitas = useCallback(async () => {
    if (!clinicaActivaId) return;
    try {
      const params = new URLSearchParams({ clinicaId: clinicaActivaId });
      if (vista === 'dia') {
        params.set('fecha', fechaSeleccionada);
      } else {
        params.set('desde', diasVisibles[0]);
        params.set('hasta', diasVisibles[diasVisibles.length - 1]);
      }
      const res = await fetch(`/api/citas?${params.toString()}`, { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; citas?: CitaAgenda[] };
      if (data.ok && data.citas) {
        setCitas(data.citas);
      }
    } catch {
      // mantener citas cargadas
    }
  }, [clinicaActivaId, vista, fechaSeleccionada, diasVisibles]);

  useEffect(() => {
    void cargarCitas();
  }, [cargarCitas]);

  const horasClinica = useMemo(() => {
    const inicio = Number.isFinite(clinicaActiva?.horaInicio) ? clinicaActiva?.horaInicio ?? 9 : 9;
    const fin = Number.isFinite(clinicaActiva?.horaFin) ? clinicaActiva?.horaFin ?? 20 : 20;
    const hMin = Math.max(7, Math.min(22, inicio));
    const hMax = Math.max(hMin + 1, Math.min(23, fin));
    const lista: string[] = [];
    for (let h = hMin; h <= hMax; h++) {
      lista.push(`${String(h).padStart(2, '0')}:00`);
    }
    return lista;
  }, [clinicaActiva]);

  const citasFiltradas = useMemo(() => {
    return citas.filter((c) => {
      if (filtroProfesional !== 'ALL' && c.doctor?.id !== filtroProfesional) return false;
      if (filtroGabinete !== 'ALL' && c.sillon?.id !== filtroGabinete) return false;
      if (filtroEstado !== 'ALL' && c.estado !== filtroEstado) return false;
      return true;
    });
  }, [citas, filtroProfesional, filtroGabinete, filtroEstado]);

  async function buscarPacientes(q: string) {
    try {
      const res = await fetch(`/api/pacientes?q=${encodeURIComponent(q)}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        ok: boolean;
        pacientes?: { id: string; nombre: string; apellidos: string; telefono: string }[];
      };
      if (data.ok && data.pacientes) {
        setPacientesOpciones(data.pacientes);
      }
    } catch {
      setPacientesOpciones([]);
    }
  }

  useEffect(() => {
    if (mostrandoForm) {
      const t = setTimeout(() => void buscarPacientes(buscaPaciente), 250);
      return () => clearTimeout(t);
    }
  }, [buscaPaciente, mostrandoForm]);

  async function crearCita(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    setCreandoCita(true);

    try {
      const res = await fetch('/api/citas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicaId: clinicaActivaId,
          pacienteId: nuevoPacienteId,
          fecha: fechaSeleccionada,
          hora: nuevaHora,
          duracionMinutos: nuevaDuracion,
          motivo: nuevoMotivo || 'Consulta',
          doctorId: nuevoDoctorId || null,
          sillonId: nuevoSillonId || null,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        recordatorioCreado?: boolean;
        motivoRecordatorio?: string;
      };

      if (!res.ok || !data.ok) {
        setAviso(data.error || 'No se pudo crear la cita.');
        return;
      }

      setAviso(
        data.recordatorioCreado
          ? 'Cita creada con recordatorio de WhatsApp programado.'
          : `Cita creada. Sin recordatorio de WhatsApp: ${data.motivoRecordatorio || 'no aplica'}.`
      );
      setMostrandoForm(false);
      setNuevoPacienteId('');
      setNuevoMotivo('');
      setBuscaPaciente('');
      await cargarCitas();
    } catch {
      setAviso('No hay conexión con el servidor.');
    } finally {
      setCreandoCita(false);
    }
  }

  async function cambiarEstadoCita(citaId: string, nuevoEstado: string) {
    setAviso(null);
    try {
      const res = await fetch('/api/citas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: citaId, estado: nuevoEstado }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAviso(data.error || 'No se pudo actualizar el estado.');
        return;
      }
      await cargarCitas();
    } catch {
      setAviso('No hay conexión con el servidor.');
    }
  }

  const saltoDias = vista === 'semana' ? 7 : 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
      {/* Barra superior del calendario */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setFechaSeleccionada((prev) => desplazarFechaISO(prev, -saltoDias))}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 700, cursor: 'pointer' }}
          >
            &lt;
          </button>

          <button
            type="button"
            onClick={() => setFechaSeleccionada(formatearFechaISO(new Date()))}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Hoy
          </button>

          <button
            type="button"
            onClick={() => setFechaSeleccionada((prev) => desplazarFechaISO(prev, saltoDias))}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 700, cursor: 'pointer' }}
          >
            &gt;
          </button>

          <input
            type="date"
            value={fechaSeleccionada}
            onChange={(e) => {
              if (e.target.value) setFechaSeleccionada(e.target.value);
            }}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          />

          <button
            type="button"
            onClick={() => setVista('dia')}
            style={{ padding: '6px 10px', borderRadius: '8px', border: vista === 'dia' ? '1.5px solid #0e848d' : '1px solid #cbd5e1', backgroundColor: vista === 'dia' ? '#eef7f9' : '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Día
          </button>

          <button
            type="button"
            onClick={() => setVista('semana')}
            style={{ padding: '6px 10px', borderRadius: '8px', border: vista === 'semana' ? '1.5px solid #0e848d' : '1px solid #cbd5e1', backgroundColor: vista === 'semana' ? '#eef7f9' : '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Semana
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '12px', fontWeight: 700 }}>
            Clínica:{' '}
            <select
              value={clinicaActivaId}
              onChange={(e) => {
                seleccionarClinica(e.target.value);
                setFiltroProfesional('ALL');
                setFiltroGabinete('ALL');
              }}
              style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>

          <select
            value={filtroProfesional}
            onChange={(e) => setFiltroProfesional(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          >
            <option value="ALL">Todos los profesionales</option>
            {(clinicaActiva?.profesionales || []).map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.nombre}
              </option>
            ))}
          </select>

          <select
            value={filtroGabinete}
            onChange={(e) => setFiltroGabinete(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          >
            <option value="ALL">Todos los gabinetes</option>
            {(clinicaActiva?.despachos || []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </select>

          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS_CITA.map((est) => (
              <option key={est.id} value={est.id}>
                {est.etiqueta}
              </option>
            ))}
          </select>
        </div>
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

      {/* Nueva cita */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#0e848d', letterSpacing: '1px' }}>
            NUEVA CITA · {clinicaActiva ? clinicaActiva.nombre : ''}
          </div>
          <button
            type="button"
            onClick={() => setMostrandoForm((prev) => !prev)}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: mostrandoForm ? '#f1f5f9' : '#0e848d',
              color: mostrandoForm ? '#334155' : '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {mostrandoForm ? 'Cancelar' : '+ Nueva cita'}
          </button>
        </div>

        {mostrandoForm && (
          <form
            onSubmit={crearCita}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '8px',
            }}
          >
            <input
              placeholder="Buscar paciente por nombre, teléfono o DNI..."
              value={buscaPaciente}
              onChange={(e) => {
                setBuscaPaciente(e.target.value);
                setNuevoPacienteId('');
              }}
              style={inputStyle}
            />
            <select
              required
              value={nuevoPacienteId}
              onChange={(e) => setNuevoPacienteId(e.target.value)}
              style={inputStyle}
            >
              <option value="">Selecciona paciente...</option>
              {pacientesOpciones.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} {p.apellidos} · {p.telefono}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={fechaSeleccionada}
              onChange={(e) => setFechaSeleccionada(e.target.value)}
              style={inputStyle}
            />
            <input
              type="time"
              required
              value={nuevaHora}
              onChange={(e) => setNuevaHora(e.target.value)}
              style={inputStyle}
            />
            <select
              value={nuevaDuracion}
              onChange={(e) => setNuevaDuracion(Number(e.target.value))}
              style={inputStyle}
            >
              {[15, 30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
            <input
              placeholder="Tratamiento / motivo"
              value={nuevoMotivo}
              onChange={(e) => setNuevoMotivo(e.target.value)}
              style={inputStyle}
            />
            <select
              value={nuevoDoctorId}
              onChange={(e) => setNuevoDoctorId(e.target.value)}
              style={inputStyle}
            >
              <option value="">Profesional (opcional)</option>
              {(clinicaActiva?.profesionales || []).map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.nombre}
                </option>
              ))}
            </select>
            <select
              value={nuevoSillonId}
              onChange={(e) => setNuevoSillonId(e.target.value)}
              style={inputStyle}
            >
              <option value="">Gabinete (opcional)</option>
              {(clinicaActiva?.despachos || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creandoCita}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#0a7e86',
                color: '#ffffff',
                fontWeight: 700,
                cursor: creandoCita ? 'wait' : 'pointer',
                fontSize: '12px',
              }}
            >
              {creandoCita ? 'Guardando...' : 'Crear cita'}
            </button>
          </form>
        )}
      </div>

      {/* Calendario horario */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '12px',
          overflowX: 'auto',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `72px repeat(${diasVisibles.length}, minmax(130px, 1fr))`,
            borderBottom: '1px solid #e2e8f0',
            paddingBottom: '8px',
            marginBottom: '6px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>HORA</div>
          {diasVisibles.map((iso) => (
            <button
              key={iso}
              type="button"
              onClick={() => setFechaSeleccionada(iso)}
              style={{
                padding: '6px 8px',
                margin: '0 2px',
                borderRadius: '8px',
                border: iso === fechaSeleccionada ? '1.5px solid #0e848d' : '1px solid transparent',
                backgroundColor: iso === fechaSeleccionada ? '#eef7f9' : '#f8fafc',
                fontSize: '12px',
                fontWeight: 700,
                color: '#0f172a',
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {etiquetaDia(iso)}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {horasClinica.map((horaStr) => {
            const horaNum = Number(horaStr.split(':')[0]);
            return (
              <div
                key={horaStr}
                style={{
                  display: 'grid',
                  gridTemplateColumns: `72px repeat(${diasVisibles.length}, minmax(130px, 1fr))`,
                  gap: '4px',
                  minHeight: '54px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', paddingTop: '6px' }}>
                  {horaStr}
                </div>

                {diasVisibles.map((iso) => {
                  const citasHueco = citasFiltradas.filter((c) => {
                    if (c.fecha !== iso) return false;
                    const cHoraNum = Number((c.hora || '00:00').split(':')[0]);
                    return cHoraNum === horaNum;
                  });

                  return (
                    <div
                      key={`${iso}-${horaStr}`}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        backgroundColor: '#fcfdfe',
                        padding: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      {citasHueco.map((ct) => {
                        const estilo = COLOR_ESTADO[ct.estado] || COLOR_ESTADO.PROGRAMADA;
                        return (
                          <div
                            key={ct.id}
                            style={{
                              backgroundColor: estilo.bg,
                              border: `1px solid ${estilo.border}`,
                              color: estilo.text,
                              borderRadius: '6px',
                              padding: '5px 7px',
                              fontSize: '11px',
                            }}
                          >
                            <div style={{ fontWeight: 800 }}>
                              {ct.hora} · {ct.paciente ? `${ct.paciente.nombre} ${ct.paciente.apellidos}` : 'Sin paciente'}
                            </div>
                            <div>{ct.motivo}{ct.esRevisionTetoque ? ' · Revisión Tetoque' : ''}</div>
                            <div style={{ opacity: 0.85 }}>
                              {ct.doctor?.nombre || 'Sin asignar'} · {ct.sillon?.nombre || 'Sin gabinete'}
                            </div>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                marginTop: '4px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <select
                                aria-label="Cambiar estado de la cita"
                                value={ct.estado}
                                onChange={(e) => void cambiarEstadoCita(ct.id, e.target.value)}
                                style={{
                                  fontSize: '10px',
                                  padding: '2px 4px',
                                  borderRadius: '5px',
                                  border: '1px solid currentColor',
                                  backgroundColor: 'rgba(255,255,255,0.6)',
                                  color: estilo.text,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {ESTADOS_CITA.map((est) => (
                                  <option key={est.id} value={est.id}>
                                    {est.etiqueta}
                                  </option>
                                ))}
                              </select>
                              {ct.enlaceWhatsapp && (
                                <a
                                  href={ct.enlaceWhatsapp}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Enviar recordatorio por WhatsApp"
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 6px',
                                    borderRadius: '5px',
                                    backgroundColor: '#25D366',
                                    color: '#ffffff',
                                    textDecoration: 'none',
                                  }}
                                >
                                  WA
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SeccionAgendaCalendario;
