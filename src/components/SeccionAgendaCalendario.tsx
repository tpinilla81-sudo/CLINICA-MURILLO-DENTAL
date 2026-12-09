'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CitaAgenda,
  ClinicaItem,
  Paciente,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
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

function desplazarFechaISO(baseISO: string, dias: number): string {
  const base = new Date(`${baseISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) return formatearFechaISO(new Date());
  base.setDate(base.getDate() + dias);
  return formatearFechaISO(base);
}

function obtenerDiasSemana(baseISO: string): string[] {
  const base = new Date(`${baseISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) {
    const hoy = new Date();
    base.setTime(hoy.getTime());
  }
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
  const [vista, setVista] = useState<'semana' | 'dia'>('semana');
  const [filtroProfesional, setFiltroProfesional] = useState<string>('ALL');
  const [filtroGabinete, setFiltroGabinete] = useState<string>('ALL');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sincronizar = () => {
      const listaCli = obtenerClinicas();
      setClinicas(listaCli);
      setClinicaId(obtenerClinicaActivaId(listaCli));
      setPacientes(leerPacientes());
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
    if (vista === 'dia') return [fechaSeleccionada];
    return obtenerDiasSemana(fechaSeleccionada);
  }, [vista, fechaSeleccionada]);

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
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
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
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            &lt;
          </button>

          <button
            type="button"
            onClick={() => setFechaSeleccionada(formatearFechaISO(new Date()))}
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
            onClick={() => setFechaSeleccionada((prev) => desplazarFechaISO(prev, saltoDias))}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontWeight: 700,
              cursor: 'pointer',
            }}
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
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: vista === 'dia' ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
              backgroundColor: vista === 'dia' ? '#eef7f9' : '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Día
          </button>

          <button
            type="button"
            onClick={() => setVista('semana')}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: vista === 'semana' ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
              backgroundColor: vista === 'semana' ? '#eef7f9' : '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Semana
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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

          <select
            value={filtroProfesional}
            onChange={(e) => setFiltroProfesional(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
          >
            <option value="ALL">Todos los profesionales</option>
            {(clinicaActual?.profesionales || []).map((pr) => (
              <option key={pr.id} value={pr.nombre}>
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
            {(clinicaActual?.despachos || []).map((d) => (
              <option key={d.id} value={d.nombre}>
                {d.nombre}
              </option>
            ))}
          </select>
        </div>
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
                        const pac = pacientesPorId[ct.pacienteId];
                        const estilo = COLOR_ESTADO[ct.estado] || COLOR_ESTADO.programada;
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
                              {ct.hora} · {pac ? `${pac.nombre} ${pac.apellidos}` : 'Sin paciente'}
                            </div>
                            <div>{ct.tratamiento}</div>
                            <div style={{ opacity: 0.85 }}>
                              {ct.profesional} · {ct.sillon}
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
