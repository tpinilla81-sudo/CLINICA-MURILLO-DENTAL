'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';
import { horarioDeDia, dentroDeHorario } from '@/lib/horario';
import ModalPrepararConsentimientos from '@/components/ModalPrepararConsentimientos';

/**
 * Agenda (Pilar 01). Misma rejilla semanal que siempre, con datos reales de
 * /api/citas (PostgreSQL). Se añade el formulario «Nueva cita» — antes las
 * citas se precargaban en localStorage, así que sin él la agenda quedaría
 * vacía para siempre — y el cambio de estado con verificación en servidor.
 * Los días marcados como festivo (nacionales + locales de la clínica activa,
 * gestionados en Calendario) se resaltan en la cabecera y las celdas; el
 * horario semanal de la clínica tiñe las horas fuera de jornada.
 */

interface FestivoAgenda {
  id: string;
  fecha: string;
  tipo: 'NACIONAL' | 'LOCAL';
  nombre: string;
  clinicaNombre: string | null;
}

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
  // Código de la tanda de consentimientos viva lanzada para esta visita.
  tandaConsentimientos?: string | null;
}

interface PacienteOpcion {
  id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
}

interface AusenciaAgenda {
  id: string;
  usuarioId: string;
  usuarioNombre: string;
  tipo: string;
  tipoEtiqueta: string;
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD
  estado: string;
  motivo: string | null;
}

interface ConfirmacionCita {
  tipo: 'FESTIVO' | 'AUSENCIA_DOCTOR';
  titulo: string;
  mensaje: string;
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

export function SeccionAgendaCalendario({
  onAbrirPaciente,
}: {
  /**
   * Abre la ficha de un paciente al pinchar en el botón «Ficha» de su cita.
   * Si el panel lo gestiona cambia de sección en caliente; si no, se navega
   * a la página /pacientes/[id].
   */
  onAbrirPaciente?: (pacienteId: string) => void;
}) {
  const router = useRouter();
  const { clinicas, clinicaActiva, clinicaActivaId, seleccionarClinica } =
    useClinicaActiva();

  function abrirFichaDesdeCita(pacienteId: string) {
    if (onAbrirPaciente) onAbrirPaciente(pacienteId);
    else router.push(`/pacientes/${pacienteId}`);
  }

  const [citas, setCitas] = useState<CitaAgenda[]>([]);
  const [festivos, setFestivos] = useState<FestivoAgenda[]>([]);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() =>
    formatearFechaISO(new Date())
  );
  const [vista, setVista] = useState<'semana' | 'dia'>('semana');
  const [filtroProfesional, setFiltroProfesional] = useState<string>('ALL');
  const [filtroGabinete, setFiltroGabinete] = useState<string>('ALL');
  const [filtroEstado, setFiltroEstado] = useState<string>('ALL');
  const [aviso, setAviso] = useState<string | null>(null);
  const [ausencias, setAusencias] = useState<AusenciaAgenda[]>([]);
  const [confirmacion, setConfirmacion] = useState<ConfirmacionCita | null>(null);

  // Confirmaciones ya aceptadas para la cita en curso (se acumulan si el
  // día es festivo Y el profesional está de vacaciones a la vez).
  const [flagsConfirmados, setFlagsConfirmados] = useState<{
    aceptaFestivo: boolean;
    aceptaAusenciaDoctor: boolean;
  }>({ aceptaFestivo: false, aceptaAusenciaDoctor: false });

  // Formulario nueva cita
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pacientesOpciones, setPacientesOpciones] = useState<PacienteOpcion[]>([]);
  const [nuevoPacienteId, setNuevoPacienteId] = useState('');

  // Consentimientos de la VISITA: modal lanzado desde una tarjeta de cita.
  // Al abrir se pregunta a /api/consentimientos/sugerencias qué plantillas
  // sugiere para la visita (palabrasClave de la plantilla vs motivo/tratamiento).
  const [citaConsent, setCitaConsent] = useState<CitaAgenda | null>(null);
  const [sugerenciasVisita, setSugerenciasVisita] = useState<{
    paciente: {
      id: string;
      nombre: string;
      apellidos: string;
      fechaNacimiento?: string;
      direccion?: string;
      poblacion?: string;
      tutorNombre?: string;
      tutorDni?: string;
    };
    preseleccion: string[];
    contexto: string;
    tanda: string | null;
  } | null>(null);
  const [cargandoSugerencias, setCargandoSugerencias] = useState(false);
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

  // Festivos de la clínica activa para el rango visible (nacionales + locales).
  const cargarFestivos = useCallback(async () => {
    if (!clinicaActivaId) return;
    try {
      const params = new URLSearchParams({
        desde: diasVisibles[0],
        hasta: diasVisibles[diasVisibles.length - 1],
        clinicaId: clinicaActivaId,
      });
      const res = await fetch(`/api/festivos?${params.toString()}`, { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; festivos?: FestivoAgenda[] };
      if (data.ok && Array.isArray(data.festivos)) {
        setFestivos(data.festivos);
      }
    } catch {
      // sin festivos la agenda sigue siendo usable
    }
  }, [clinicaActivaId, diasVisibles]);

  useEffect(() => {
    void cargarFestivos();
  }, [cargarFestivos]);

  const festivoDe = useCallback(
    (iso: string): FestivoAgenda | undefined => festivos.find((f) => f.fecha === iso),
    [festivos]
  );

  // Ausencias vigentes/futuras del equipo (la agenda avisa de quién está de
  // vacaciones antes de intentar la cita).
  const cargarAusencias = useCallback(async () => {
    try {
      const res = await fetch('/api/ausencias', { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; ausencias?: AusenciaAgenda[] };
      if (data.ok && Array.isArray(data.ausencias)) {
        setAusencias(data.ausencias);
      }
    } catch {
      // sin ausencias la agenda sigue siendo usable
    }
  }, []);

  useEffect(() => {
    void cargarAusencias();
  }, [cargarAusencias]);

  /** Ausencia aprobada que cubre el día indicado para ese profesional. */
  const ausenciaDe = useCallback(
    (usuarioId: string, iso: string): AusenciaAgenda | undefined =>
      ausencias.find(
        (a) =>
          a.usuarioId === usuarioId &&
          a.estado === 'APROBADA' &&
          a.fechaInicio <= iso &&
          a.fechaFin >= iso
      ),
    [ausencias]
  );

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

  async function crearCita(
    e: React.FormEvent,
    flags = flagsConfirmados
  ) {
    e.preventDefault();
    setAviso(null);

    // El festivo se pregunta en cliente cuando ya está cargado (día visible).
    if (!flags.aceptaFestivo) {
      const festivoSel = festivoDe(fechaSeleccionada);
      if (festivoSel) {
        setConfirmacion({
          tipo: 'FESTIVO',
          titulo: 'Ese día es festivo',
          mensaje:
            `El ${fechaSeleccionada} es ${
              festivoSel.tipo === 'NACIONAL'
                ? 'festivo nacional'
                : `festivo local de ${festivoSel.clinicaNombre || 'la clínica'}`
            }${festivoSel.nombre ? ` «${festivoSel.nombre}»` : ''}. ` +
            'Puedes crear la cita igualmente, pero la clínica podría estar cerrada. ¿Quieres crearla de todos modos?',
        });
        return;
      }
    }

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
          aceptaFestivo: flags.aceptaFestivo || undefined,
          aceptaAusenciaDoctor: flags.aceptaAusenciaDoctor || undefined,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        requiereConfirmacion?: 'FESTIVO' | 'AUSENCIA_DOCTOR';
        recordatorioCreado?: boolean;
        motivoRecordatorio?: string;
      };

      if (!res.ok || !data.ok) {
        if (data.requiereConfirmacion === 'FESTIVO') {
          setConfirmacion({
            tipo: 'FESTIVO',
            titulo: 'Ese día es festivo',
            mensaje: data.error || 'El día elegido es festivo. ¿Crear la cita de todos modos?',
          });
          return;
        }
        if (data.requiereConfirmacion === 'AUSENCIA_DOCTOR') {
          setConfirmacion({
            tipo: 'AUSENCIA_DOCTOR',
            titulo: 'Profesional no disponible',
            mensaje: data.error || 'El profesional está ausente en esas fechas. ¿Citarle de todos modos?',
          });
          return;
        }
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
      setConfirmacion(null);
      setFlagsConfirmados({ aceptaFestivo: false, aceptaAusenciaDoctor: false });
      await cargarCitas();
    } catch {
      setAviso('No hay conexión con el servidor.');
    } finally {
      setCreandoCita(false);
    }
  }

  /** Aceptar el aviso (festivo o vacaciones) y reintentar la creación. */
  function aceptarConfirmacion() {
    const nuevosFlags = {
      ...flagsConfirmados,
      ...(confirmacion?.tipo === 'FESTIVO' ? { aceptaFestivo: true } : {}),
      ...(confirmacion?.tipo === 'AUSENCIA_DOCTOR' ? { aceptaAusenciaDoctor: true } : {}),
    };
    setFlagsConfirmados(nuevosFlags);
    setConfirmacion(null);
    // Reintento sin evento: llamamos con los flags ya acumulados.
    void crearCita(
      { preventDefault: () => {} } as React.FormEvent,
      nuevosFlags
    );
  }

  function cancelarConfirmacion() {
    setConfirmacion(null);
    setFlagsConfirmados({ aceptaFestivo: false, aceptaAusenciaDoctor: false });
  }

  // ------------------------------------------------------------------
  // Consentimientos de la visita: abre el modal compartido con las
  // plantillas sugeridas para ESTA cita ya marcadas.
  // ------------------------------------------------------------------
  async function abrirConsentimientosCita(cita: CitaAgenda) {
    setCitaConsent(cita);
    setSugerenciasVisita(null);
    setCargandoSugerencias(true);
    try {
      const res = await fetch(
        `/api/consentimientos/sugerencias?citaId=${encodeURIComponent(cita.id)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        paciente?: {
          id: string;
          nombre: string;
          apellidos: string;
          fechaNacimiento?: string | null;
          direccion?: string | null;
          poblacion?: string | null;
          tutorNombre?: string | null;
          tutorDni?: string | null;
        };
        tratamiento?: string | null;
        doctor?: string | null;
        sugeridas?: string[];
        tanda?: { codigo: string } | null;
      };
      if (!data.ok || !data.paciente) {
        window.alert(data.error || 'No se pudo calcular las sugerencias de la visita.');
        setCitaConsent(null);
        return;
      }
      const fechaVisita = new Date(cita.fechaHoraInicio).toLocaleDateString('es-ES', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
      });
      setSugerenciasVisita({
        paciente: {
          id: data.paciente.id,
          nombre: data.paciente.nombre,
          apellidos: data.paciente.apellidos,
          fechaNacimiento: data.paciente.fechaNacimiento || undefined,
          direccion: data.paciente.direccion || undefined,
          poblacion: data.paciente.poblacion || undefined,
          tutorNombre: data.paciente.tutorNombre || undefined,
          tutorDni: data.paciente.tutorDni || undefined,
        },
        preseleccion: data.sugeridas || [],
        contexto: `Visita del ${fechaVisita} · ${cita.motivo}${
          data.tratamiento ? ` (${data.tratamiento})` : ''
        }${data.doctor ? ` · ${data.doctor}` : ''}`,
        tanda: data.tanda?.codigo || null,
      });
    } catch {
      window.alert('No se pudo calcular las sugerencias de la visita.');
      setCitaConsent(null);
    } finally {
      setCargandoSugerencias(false);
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
              {(clinicaActiva?.profesionales || []).map((pr) => {
                const ausenciaSel = ausenciaDe(pr.id, fechaSeleccionada);
                return (
                  <option key={pr.id} value={pr.id}>
                    {pr.nombre}
                    {ausenciaSel ? ` — ${ausenciaSel.tipoEtiqueta.toLowerCase()} ${ausenciaSel.fechaInicio} → ${ausenciaSel.fechaFin}` : ''}
                  </option>
                );
              })}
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

            {(() => {
              const festivoSel = festivoDe(fechaSeleccionada);
              const ausenciaSel = nuevoDoctorId
                ? ausenciaDe(nuevoDoctorId, fechaSeleccionada)
                : undefined;
              if (!festivoSel && !ausenciaSel) return null;
              return (
                <div
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  {festivoSel && (
                    <span
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                      }}
                    >
                      El {fechaSeleccionada} es festivo
                      {festivoSel.nombre ? ` «${festivoSel.nombre}»` : ''}: al
                      crear la cita se te pedirá confirmación.
                    </span>
                  )}
                  {ausenciaSel && (
                    <span
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fde68a',
                        color: '#92400e',
                      }}
                    >
                      {ausenciaSel.usuarioNombre} está de{' '}
                      {ausenciaSel.tipoEtiqueta.toLowerCase()} del{' '}
                      {ausenciaSel.fechaInicio} al {ausenciaSel.fechaFin}: al
                      crear la cita se te pedirá confirmación.
                    </span>
                  )}
                </div>
              );
            })()}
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
          {diasVisibles.map((iso) => {
            const festivo = festivoDe(iso);
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setFechaSeleccionada(iso)}
                style={{
                  padding: '6px 8px',
                  margin: '0 2px',
                  borderRadius: '8px',
                  border: iso === fechaSeleccionada ? '1.5px solid #0e848d' : '1px solid transparent',
                  backgroundColor: festivo
                    ? '#fef2f2'
                    : iso === fechaSeleccionada
                      ? '#eef7f9'
                      : '#f8fafc',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#0f172a',
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                }}
              >
                {etiquetaDia(iso)}
                {festivo && (
                  <div
                    title={`${festivo.tipo === 'NACIONAL' ? 'Festivo nacional' : 'Festivo local'}${festivo.clinicaNombre ? ` (${festivo.clinicaNombre})` : ''}${festivo.nombre ? `: ${festivo.nombre}` : ''}`}
                    style={{
                      marginTop: '3px',
                      fontSize: '9px',
                      fontWeight: 800,
                      letterSpacing: '0.5px',
                      padding: '1px 6px',
                      borderRadius: '999px',
                      backgroundColor: '#fee2e2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    FESTIVO{festivo.nombre ? ` · ${festivo.nombre}` : ''}
                  </div>
                )}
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

                  const festivo = festivoDe(iso);
                  const tramosDelDia = horarioDeDia(clinicaActiva?.horarioSemanal, iso);
                  const fueraDeJornada =
                    tramosDelDia.length > 0 && !dentroDeHorario(tramosDelDia, horaStr);

                  return (
                    <div
                      key={`${iso}-${horaStr}`}
                      title={
                        festivo
                          ? `Festivo${festivo.nombre ? `: ${festivo.nombre}` : ''}`
                          : fueraDeJornada
                            ? 'Fuera del horario de la clínica'
                            : undefined
                      }
                      style={{
                        border: `1px solid ${festivo ? '#fecaca' : '#e2e8f0'}`,
                        borderRadius: '8px',
                        backgroundColor: festivo
                          ? '#fff5f5'
                          : fueraDeJornada
                            ? '#f8fafc'
                            : '#fcfdfe',
                        opacity: fueraDeJornada ? 0.75 : 1,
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
                              {ct.paciente && (
                                <button
                                  type="button"
                                  title={`Abrir la ficha de ${ct.paciente.nombre} ${ct.paciente.apellidos} (datos, historial, consentimientos...)`}
                                  aria-label={`Abrir la ficha de ${ct.paciente.nombre} ${ct.paciente.apellidos}`}
                                  onClick={() => abrirFichaDesdeCita(ct.paciente!.id)}
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 6px',
                                    borderRadius: '5px',
                                    border: '1px solid #94a3b8',
                                    backgroundColor: 'rgba(255,255,255,0.85)',
                                    color: estilo.text,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Ficha
                                </button>
                              )}
                              <button
                                type="button"
                                title={
                                  ct.tandaConsentimientos
                                    ? `Tanda de consentimientos abierta en la tablet (código ${ct.tandaConsentimientos}) · pinchar para preparar otra`
                                    : 'Consentimientos de esta visita → tablet'
                                }
                                onClick={() => void abrirConsentimientosCita(ct)}
                                style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '2px 6px',
                                  borderRadius: '5px',
                                  border: '1px solid #0e848d',
                                  backgroundColor: ct.tandaConsentimientos ? '#0e848d' : 'rgba(255,255,255,0.6)',
                                  color: ct.tandaConsentimientos ? '#ffffff' : estilo.text,
                                  cursor: 'pointer',
                                }}
                              >
                                {ct.tandaConsentimientos ? 'Consent. ✓' : 'Consent.'}
                              </button>
                              {ct.tandaConsentimientos && (
                                <span
                                  title={`Tanda de consentimientos viva en la tablet (código ${ct.tandaConsentimientos})`}
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 6px',
                                    borderRadius: '5px',
                                    backgroundColor: '#dcfce7',
                                    color: '#166534',
                                    border: '1px solid #86efac',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {ct.tandaConsentimientos}
                                </span>
                              )}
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

      {/* Consentimientos de la visita (modal compartido con la ficha del paciente) */}
      {citaConsent && sugerenciasVisita && (
        <ModalPrepararConsentimientos
          paciente={sugerenciasVisita.paciente}
          preseleccion={sugerenciasVisita.preseleccion}
          contexto={sugerenciasVisita.contexto}
          tandaAbierta={sugerenciasVisita.tanda}
          citaId={citaConsent.id}
          clinicaId={clinicaActivaId}
          titulo="CONSENTIMIENTOS DE LA VISITA"
          cerrar={() => {
            setCitaConsent(null);
            setSugerenciasVisita(null);
          }}
          enviada={() => void cargarCitas()}
        />
      )}

      {citaConsent && !sugerenciasVisita && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1200,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '18px 22px',
              fontSize: '13px',
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            {cargandoSugerencias ? 'Calculando los consentimientos de la visita…' : 'Preparando…'}
          </div>
        </div>
      )}

      {/* Diálogo de confirmación (festivo o vacaciones del profesional) */}
      {confirmacion && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '20px',
              maxWidth: '460px',
              width: '100%',
              boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
              borderTop: `4px solid ${
                confirmacion.tipo === 'FESTIVO' ? '#b91c1c' : '#b45309'
              }`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '1.2px',
                color: confirmacion.tipo === 'FESTIVO' ? '#b91c1c' : '#b45309',
              }}
            >
              {confirmacion.tipo === 'FESTIVO'
                ? 'AVISO · DÍA FESTIVO'
                : 'AVISO · PROFESIONAL AUSENTE'}
            </div>
            <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>
              {confirmacion.titulo}
            </h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: 1.5 }}>
              {confirmacion.mensaje}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={cancelarConfirmacion}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                No, cancelar
              </button>
              <button
                type="button"
                onClick={aceptarConfirmacion}
                disabled={creandoCita}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0a7e86',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: creandoCita ? 'wait' : 'pointer',
                }}
              >
                {creandoCita ? 'Guardando...' : 'Sí, crear la cita'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SeccionAgendaCalendario;
