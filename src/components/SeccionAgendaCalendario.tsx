'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CLINICAS_INICIALES,
  CitaAgenda,
  ClinicaItem,
  Paciente,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
  existePacienteEnPadron,
  guardarCitas,
  leerCitas,
  leerPacientes,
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

function obtenerClinicas(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_FALLBACK;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CLINICAS_FALLBACK;
}

function obtenerClinicaActivaId(lista: ClinicaItem[]): string {
  if (typeof window === 'undefined') return lista[0].id;
  try {
    const saved = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
    const found = lista.find((c) => c.id === saved);
    if (found) return found.id;
  } catch {}
  return lista[0].id;
}

function formatearFechaISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function obtenerDiasSemana(baseISO: string): string[] {
  const base = new Date(`${baseISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) {
    const hoy = new Date();
    base.setTime(hoy.getTime());
  }
  const diaSemana = base.getDay(); // 0 dom .. 6 sab
  const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  const lunes = new Date(base);
  lunes.setDate(base.getDate() + diffLunes);

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + idx);
    return formatearFechaISO(d);
  });
}

function etiquetaDiaCorto(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
}

const COLOR_ESTADO: Record<CitaAgenda['estado'], { bg: string; border: string; text: string }> = {
  programada: { bg: '#e0f2fe', border: '#7dd3fc', text: '#0369a1' },
  confirmada: { bg: '#dcfce7', border: '#86efac', text: '#15803d' },
  completada: { bg: '#f1f5f9', border: '#cbd5e1', text: '#334155' },
  cancelada: { bg: '#fee2e2', border: '#fca5a5', text: '#b91c1c' },
};

export function SeccionAgendaCalendario() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => obtenerClinicas());
  const [clinicaId, setClinicaId] = useState<string>(() =>
    obtenerClinicaActivaId(obtenerClinicas())
  );
  const [pacientes, setPacientes] = useState<Paciente[]>(() => leerPacientes());
  const [citas, setCitas] = useState<CitaAgenda[]>(() => leerCitas());

  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() =>
    formatearFechaISO(new Date())
  );
  const [vistaCalendario, setVistaCalendario] = useState<'semana' | 'dia'>('semana');
  const [filtroProfesional, setFiltroProfesional] = useState<string>('ALL');
  const [filtroGabinete, setFiltroGabinete] = useState<string>('ALL');

  // Formulario de nueva cita (exige paciente dado de alta)
  const [pacienteId, setPacienteId] = useState<string>(() => leerPacientes()[0]?.id || '');
  const [fechaCita, setFechaCita] = useState<string>(() => formatearFechaISO(new Date()));
  const [horaCita, setHoraCita] = useState<string>('10:00');
  const [duracionMin, setDuracionMin] = useState<number>(30);
  const [profesionalCita, setProfesionalCita] = useState<string>(
    CLINICAS_FALLBACK[0].profesionales?.[0]?.nombre || 'Dr. Pablo Murillo'
  );
  const [sillonCita, setSillonCita] = useState<string>(
    CLINICAS_FALLBACK[0].despachos?.[0]?.nombre || 'Gabinete 1'
  );
  const [tratamientoCita, setTratamientoCita] = useState<string>('Revisión y diagnóstico');
  const [notasCita, setNotasCita] = useState<string>('');
  const [errorCita, setErrorCita] = useState<string | null>(null);
  const [avisoCita, setAvisoCita] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sincronizar = () => {
      const listaCli = obtenerClinicas();
      setClinicas(listaCli);
      setClinicaId(obtenerClinicaActivaId(listaCli));
      const listaPac = leerPacientes();
      setPacientes(listaPac);
      setCitas(leerCitas());
    };
    window.addEventListener('storage', sincronizar);
    window.addEventListener('murillo-clinica-changed', sincronizar);
    return () => {
      window.removeEventListener('storage', sincronizar);
      window.removeEventListener('murillo-clinica-changed', sincronizar);
    };
  }, []);

  const clinicaActual = useMemo(
    () => clinicas.find((c) => c.id === clinicaId) || clinicas[0],
    [clinicas, clinicaId]
  );

  const horasClinica = useMemo(() => {
    const inicio = Number.isFinite(clinicaActual?.horaInicio) ? clinicaActual.horaInicio : 9;
    const fin = Number.isFinite(clinicaActual?.horaFin) ? clinicaActual.horaFin : 20;
    const hMin = Math.max(7, Math.min(22, inicio));
    const hMax = Math.max(hMin + 1, Math.min(23, fin));
    const lista: string[] = [];
    for (let h = hMin; h <= hMax; h++) {
      lista.push(`${String(h).padStart(2, '0')}:00`);
    }
    return lista;
  }, [clinicaActual]);

  const diasVisibles = useMemo(() => {
    if (vistaCalendario === 'dia') return [fechaSeleccionada];
    return obtenerDiasSemana(fechaSeleccionada);
  }, [vistaCalendario, fechaSeleccionada]);

  const pacientesPorId = useMemo(() => {
    const mapa: Record<string, Paciente> = {};
    for (const p of pacientes) {
      mapa[p.id] = p;
    }
    return mapa;
  }, [pacientes]);

  const citasFiltradas = useMemo(() => {
    return citas.filter((c) => {
      if (c.clinicaId && c.clinicaId !== clinicaId) return false;
      if (filtroProfesional !== 'ALL' && c.profesional !== filtroProfesional) return false;
      if (filtroGabinete !== 'ALL' && c.sillon !== filtroGabinete) return false;
      return true;
    });
  }, [citas, clinicaId, filtroProfesional, filtroGabinete]);

  function cambiarClinica(nextId: string) {
    setClinicaId(nextId);
    setFiltroProfesional('ALL');
    setFiltroGabinete('ALL');
    const cli = clinicas.find((c) => c.id === nextId);
    if (cli?.profesionales?.[0]?.nombre) {
      setProfesionalCita(cli.profesionales[0].nombre);
    }
    if (cli?.despachos?.[0]?.nombre) {
      setSillonCita(cli.despachos[0].nombre);
    }
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function seleccionarHueco(fechaISO: string, horaHHMM: string) {
    setFechaSeleccionada(fechaISO);
    setFechaCita(fechaISO);
    setHoraCita(horaHHMM);
    setErrorCita(null);
  }

  function handleCrearCita(e: React.FormEvent) {
    e.preventDefault();
    setErrorCita(null);
    setAvisoCita(null);

    if (!existePacienteEnPadron(pacienteId, pacientes)) {
      setErrorCita(
        'No se puede agendar: selecciona un paciente dado de alta en Pacientes o regístralo primero.'
      );
      return;
    }

    const nueva: CitaAgenda = {
      id: `cita-${Date.now()}`,
      pacienteId,
      clinicaId,
      fecha: fechaCita,
      hora: horaCita,
      duracionMin: Math.max(10, Number(duracionMin) || 30),
      profesional: profesionalCita,
      sillon: sillonCita,
      tratamiento: tratamientoCita.trim() || 'Consulta',
      estado: 'programada',
      notas: notasCita.trim() || undefined,
    };

    const next = [...citas, nueva];
    setCitas(next);
    guardarCitas(next);
    setFechaSeleccionada(fechaCita);
    setNotasCita('');
    setAvisoCita('Cita registrada en el calendario vinculada al paciente.');
  }

  function handleCambiarEstadoCita(citaId: string, estado: CitaAgenda['estado']) {
    const next = citas.map((c) => (c.id === citaId ? { ...c, estado } : c));
    setCitas(next);
    guardarCitas(next);
  }

  function handleEliminarCita(citaId: string) {
    const next = citas.filter((c) => c.id !== citaId);
    setCitas(next);
    guardarCitas(next);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      {/* Cabecera y controles del calendario */}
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
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#0e848d', letterSpacing: '1.5px' }}>
            SECCIÓN AGENDA · CALENDARIO Y CITAS
          </div>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            {clinicaActual?.nombre} · Alta previa obligatoria en Pacientes para agendar.
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '12px', fontWeight: 700 }}>
            Clínica:{' '}
            <select
              value={clinicaId}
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

          <input
            type="date"
            value={fechaSeleccionada}
            onChange={(e) => {
              if (!e.target.value) return;
              setFechaSeleccionada(e.target.value);
              setFechaCita(e.target.value);
            }}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          />

          <button
            type="button"
            onClick={() => {
              const hoy = formatearFechaISO(new Date());
              setFechaSeleccionada(hoy);
              setFechaCita(hoy);
            }}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Hoy
          </button>

          <button
            type="button"
            onClick={() => setVistaCalendario('dia')}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: vistaCalendario === 'dia' ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
              backgroundColor: vistaCalendario === 'dia' ? '#eef7f9' : '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Día
          </button>

          <button
            type="button"
            onClick={() => setVistaCalendario('semana')}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: vistaCalendario === 'semana' ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
              backgroundColor: vistaCalendario === 'semana' ? '#eef7f9' : '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Semana
          </button>

          <Link
            href="/pacientes"
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #0e848d',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            + Alta paciente
          </Link>
        </div>
      </div>

      {/* Filtros de profesional y gabinete */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '10px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        <label style={{ fontSize: '12px', fontWeight: 700 }}>
          Profesional:{' '}
          <select
            value={filtroProfesional}
            onChange={(e) => setFiltroProfesional(e.target.value)}
            style={{ padding: '5px 8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            <option value="ALL">Todos los profesionales</option>
            {(clinicaActual?.profesionales || []).map((pr) => (
              <option key={pr.id} value={pr.nombre}>
                {pr.nombre}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: '12px', fontWeight: 700 }}>
          Gabinete / Sillón:{' '}
          <select
            value={filtroGabinete}
            onChange={(e) => setFiltroGabinete(e.target.value)}
            style={{ padding: '5px 8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            <option value="ALL">Todos los gabinetes</option>
            {(clinicaActual?.despachos || []).map((d) => (
              <option key={d.id} value={d.nombre}>
                {d.nombre}
              </option>
            ))}
          </select>
        </label>

        <span style={{ fontSize: '12px', color: '#64748b' }}>
          Haz clic en cualquier franja horaria del calendario para cargar fecha y hora en el formulario de cita.
        </span>
      </div>

      {errorCita && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          {errorCita}
        </div>
      )}

      {avisoCita && (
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
          {avisoCita}
        </div>
      )}

      {/* Cuadrícula de Calendario + Panel lateral de nueva cita */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 330px', gap: '16px', alignItems: 'start' }}>
        {/* Calendario */}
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
            {diasVisibles.map((iso) => {
              const esSeleccionado = iso === fechaSeleccionada;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setFechaSeleccionada(iso);
                    setFechaCita(iso);
                  }}
                  style={{
                    padding: '6px 8px',
                    margin: '0 2px',
                    borderRadius: '8px',
                    border: esSeleccionado ? '1.5px solid #0e848d' : '1px solid transparent',
                    backgroundColor: esSeleccionado ? '#eef7f9' : '#f8fafc',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#0f172a',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                  }}
                >
                  {etiquetaDiaCorto(iso)}
                </button>
              );
            })}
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
                        onClick={() => seleccionarHueco(iso, horaStr)}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          backgroundColor: '#fcfdfe',
                          padding: '4px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        {citasHueco.map((ct) => {
                          const pac = pacientesPorId[ct.pacienteId];
                          const estilo = COLOR_ESTADO[ct.estado] || COLOR_ESTADO.programada;
                          return (
                            <div
                              key={ct.id}
                              onClick={(ev) => ev.stopPropagation()}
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
                                {ct.hora} · {pac ? `${pac.nombre} ${pac.apellidos}` : 'Paciente'}
                              </div>
                              <div>{ct.tratamiento}</div>
                              <div style={{ opacity: 0.85 }}>
                                {ct.profesional} · {ct.sillon}
                              </div>
                              <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                                <select
                                  value={ct.estado}
                                  onChange={(e) =>
                                    handleCambiarEstadoCita(
                                      ct.id,
                                      e.target.value as CitaAgenda['estado']
                                    )
                                  }
                                  style={{
                                    fontSize: '10px',
                                    padding: '2px 4px',
                                    borderRadius: '4px',
                                    border: '1px solid rgba(0,0,0,0.15)',
                                    backgroundColor: '#ffffff',
                                    color: '#0f172a',
                                  }}
                                >
                                  <option value="programada">Programada</option>
                                  <option value="confirmada">Confirmada</option>
                                  <option value="completada">Completada</option>
                                  <option value="cancelada">Cancelada</option>
                                </select>
                                {pac && (
                                  <Link
                                    href={`/pacientes/${encodeURIComponent(pac.id)}`}
                                    style={{
                                      fontSize: '10px',
                                      fontWeight: 700,
                                      padding: '2px 5px',
                                      borderRadius: '4px',
                                      backgroundColor: '#ffffff',
                                      color: '#0e848d',
                                      textDecoration: 'none',
                                    }}
                                  >
                                    Expediente
                                  </Link>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleEliminarCita(ct.id)}
                                  style={{
                                    fontSize: '10px',
                                    padding: '2px 5px',
                                    borderRadius: '4px',
                                    border: 'none',
                                    backgroundColor: '#ffffff',
                                    color: '#b91c1c',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  ×
                                </button>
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

        {/* Formulario lateral para agendar cita */}
        <form
          onSubmit={handleCrearCita}
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '16px' }}>Nueva cita en agenda</h2>

          <label style={{ fontSize: '12px', fontWeight: 700 }}>
            Paciente (padrón obligatorio)
            <select
              value={pacienteId}
              onChange={(e) => setPacienteId(e.target.value)}
              style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              <option value="">-- Selecciona paciente dado de alta --</option>
              {pacientes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} {p.apellidos} ({p.telefono})
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Fecha
              <input
                type="date"
                value={fechaCita}
                onChange={(e) => setFechaCita(e.target.value)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Hora
              <input
                type="time"
                value={horaCita}
                onChange={(e) => setHoraCita(e.target.value)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Profesional
              <select
                value={profesionalCita}
                onChange={(e) => setProfesionalCita(e.target.value)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              >
                {(clinicaActual?.profesionales || []).map((pr) => (
                  <option key={pr.id} value={pr.nombre}>
                    {pr.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Gabinete
              <select
                value={sillonCita}
                onChange={(e) => setSillonCita(e.target.value)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              >
                {(clinicaActual?.despachos || []).map((d) => (
                  <option key={d.id} value={d.nombre}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Tratamiento / motivo
              <input
                value={tratamientoCita}
                onChange={(e) => setTratamientoCita(e.target.value)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Minutos
              <input
                type="number"
                min={10}
                step={5}
                value={duracionMin}
                onChange={(e) => setDuracionMin(Number(e.target.value) || 30)}
                style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </label>
          </div>

          <label style={{ fontSize: '12px', fontWeight: 700 }}>
            Notas de cita
            <input
              placeholder="Opcional"
              value={notasCita}
              onChange={(e) => setNotasCita(e.target.value)}
              style={{ width: '100%', marginTop: '4px', padding: '7px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
          </label>

          <button
            type="submit"
            style={{
              padding: '10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Guardar cita en calendario
          </button>
        </form>
      </div>
    </div>
  );
}

export default SeccionAgendaCalendario;
