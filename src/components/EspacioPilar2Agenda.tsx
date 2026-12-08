'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CitaAgenda,
  EstadoPiezaDental,
  NotaClinica,
  Paciente,
  SeguimientoTetoque,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
  ClinicaItem,
  existePacienteEnPadron,
  guardarCitas,
  guardarNotasClinicas,
  guardarOdontogramaPorPaciente,
  guardarPacientes,
  guardarSeguimientosTetoque,
  leerCitas,
  leerNotasClinicas,
  leerOdontogramaPorPaciente,
  leerPacientes,
  leerSeguimientosTetoque,
} from '@/lib/datosClinica';

const PIEZAS_FDI = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38',
];

const ESTADOS_PIEZA: { value: EstadoPiezaDental; label: string; bg: string }[] = [
  { value: 'sano', label: 'Sano', bg: '#f1f5f9' },
  { value: 'caries', label: 'Caries', bg: '#fee2e2' },
  { value: 'obturacion', label: 'Obturación', bg: '#dbeafe' },
  { value: 'corona', label: 'Corona', bg: '#e0f2fe' },
  { value: 'implante', label: 'Implante', bg: '#ccfbf1' },
  { value: 'endodoncia', label: 'Endodoncia', bg: '#fef3c7' },
  { value: 'ausente', label: 'Ausente', bg: '#e5e7eb' },
];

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

function obtenerClinicasIniciales(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_FALLBACK;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CLINICAS_FALLBACK;
}

function obtenerClinicaActivaInicial(lista: ClinicaItem[]): string {
  if (typeof window === 'undefined') return lista[0].id;
  try {
    const saved = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
    const found = lista.find((c) => c.id === saved);
    if (found) return found.id;
  } catch {}
  return lista[0].id;
}

export function EspacioPilar2Agenda({
  pacienteInicialId,
}: {
  pacienteInicialId?: string;
}) {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => obtenerClinicasIniciales());
  const [clinicaId, setClinicaId] = useState<string>(() =>
    obtenerClinicaActivaInicial(obtenerClinicasIniciales())
  );
  const [soloClinicaActiva, setSoloClinicaActiva] = useState<boolean>(false);

  const [pacientes, setPacientes] = useState<Paciente[]>(() => leerPacientes());
  const [busqueda, setBusqueda] = useState('');
  const [pacienteSelId, setPacienteSelId] = useState<string>(() => {
    const lista = leerPacientes();
    if (pacienteInicialId && lista.some((p) => p.id === pacienteInicialId)) {
      return pacienteInicialId;
    }
    return lista[0]?.id || '';
  });

  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [telefono, setTelefono] = useState('');
  const [dni, setDni] = useState('');
  const [alergias, setAlergias] = useState('');
  const [medicacion, setMedicacion] = useState('');

  const [citas, setCitas] = useState<CitaAgenda[]>(() => leerCitas());
  const [fechaCita, setFechaCita] = useState(() => new Date().toISOString().slice(0, 10));
  const [horaCita, setHoraCita] = useState('10:00');
  const [duracionMin, setDuracionMin] = useState(30);
  const [tratamientoCita, setTratamientoCita] = useState('Revisión y diagnóstico');
  const [profesionalCita, setProfesionalCita] = useState(
    CLINICAS_FALLBACK[0].profesionales?.[0]?.nombre || 'Dr. Pablo Murillo'
  );
  const [sillonCita, setSillonCita] = useState(
    CLINICAS_FALLBACK[0].despachos?.[0]?.nombre || 'Gabinete 1'
  );
  const [errorAgenda, setErrorAgenda] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const [odontogramas, setOdontogramas] = useState<
    Record<string, Record<string, EstadoPiezaDental>>
  >(() => leerOdontogramaPorPaciente());
  const [estadoPiezaActiva, setEstadoPiezaActiva] = useState<EstadoPiezaDental>('caries');

  const [tetoques, setTetoques] = useState<SeguimientoTetoque[]>(() =>
    leerSeguimientosTetoque()
  );
  const [piezaTetoque, setPiezaTetoque] = useState('16');
  const [tratamientoTetoque, setTratamientoTetoque] = useState('Corona / Prótesis');
  const [tipoTetoque, setTipoTetoque] =
    useState<SeguimientoTetoque['oclusionSensibilidad']>('toque_oclusal');
  const [obsTetoque, setObsTetoque] = useState('');
  const [fechaRevTetoque, setFechaRevTetoque] = useState('');
  const [waTetoque, setWaTetoque] = useState(true);

  const [notas, setNotas] = useState<NotaClinica[]>(() => leerNotasClinicas());
  const [textoNota, setTextoNota] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSync = () => {
      const listaCli = obtenerClinicasIniciales();
      setClinicas(listaCli);
      setClinicaId(obtenerClinicaActivaInicial(listaCli));
      const listaPac = leerPacientes();
      setPacientes(listaPac);
      setCitas(leerCitas());
      setOdontogramas(leerOdontogramaPorPaciente());
      setTetoques(leerSeguimientosTetoque());
      setNotas(leerNotasClinicas());
    };
    window.addEventListener('storage', onSync);
    window.addEventListener('murillo-clinica-changed', onSync);
    return () => {
      window.removeEventListener('storage', onSync);
      window.removeEventListener('murillo-clinica-changed', onSync);
    };
  }, []);

  const clinicaActual = useMemo(
    () => clinicas.find((c) => c.id === clinicaId) || clinicas[0],
    [clinicas, clinicaId]
  );

  const pacientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return pacientes.filter((p) => {
      if (soloClinicaActiva && p.clinicaId && p.clinicaId !== clinicaId) {
        return false;
      }
      if (!q) return true;
      return `${p.nombre} ${p.apellidos} ${p.telefono} ${p.dni || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [pacientes, busqueda, soloClinicaActiva, clinicaId]);

  const pacienteActual = useMemo(
    () => pacientes.find((p) => p.id === pacienteSelId) || null,
    [pacientes, pacienteSelId]
  );

  const pacientesPorId = useMemo(() => {
    const map: Record<string, Paciente> = {};
    for (const p of pacientes) map[p.id] = p;
    return map;
  }, [pacientes]);

  function cambiarClinicaActiva(nextId: string) {
    setClinicaId(nextId);
    const nextCli = clinicas.find((c) => c.id === nextId);
    if (nextCli?.profesionales?.[0]?.nombre) {
      setProfesionalCita(nextCli.profesionales[0].nombre);
    }
    if (nextCli?.despachos?.[0]?.nombre) {
      setSillonCita(nextCli.despachos[0].nombre);
    }
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function handleAltaPaciente(e: React.FormEvent) {
    e.preventDefault();
    setErrorAgenda(null);
    if (!nombre.trim() || !apellidos.trim() || !telefono.trim()) {
      setErrorAgenda('Indica nombre, apellidos y teléfono para dar de alta al paciente.');
      return;
    }

    const nuevo: Paciente = {
      id: `pac-${Date.now()}`,
      nombre: nombre.trim(),
      apellidos: apellidos.trim(),
      telefono: telefono.trim(),
      dni: dni.trim() || undefined,
      clinicaId,
      alergias: alergias.trim() || 'Ninguna conocida',
      medicacion: medicacion.trim() || 'Ninguna',
      consentimientoFirmado: true,
      fechaAlta: new Date().toISOString().slice(0, 10),
    };

    const nextPacientes = [nuevo, ...pacientes];
    guardarPacientes(nextPacientes);
    setPacientes(nextPacientes);
    setPacienteSelId(nuevo.id);
    setNombre('');
    setApellidos('');
    setTelefono('');
    setDni('');
    setAlergias('');
    setMedicacion('');
    setMensajeOk(
      `Alta completada: ${nuevo.nombre} ${nuevo.apellidos} ya está disponible para agendar.`
    );
  }

  function handleAgendarCita(e: React.FormEvent) {
    e.preventDefault();
    setErrorAgenda(null);
    setMensajeOk(null);

    if (!existePacienteEnPadron(pacienteSelId, pacientes)) {
      setErrorAgenda(
        'Bloqueado: primero debes dar de alta y seleccionar un paciente existente en Pacientes.'
      );
      return;
    }

    const nuevaCita: CitaAgenda = {
      id: `cita-${Date.now()}`,
      pacienteId: pacienteSelId,
      clinicaId,
      fecha: fechaCita,
      hora: horaCita,
      duracionMin,
      profesional: profesionalCita,
      sillon: sillonCita,
      tratamiento: tratamientoCita.trim() || 'Consulta',
      estado: 'programada',
    };

    const nextCitas = [nuevaCita, ...citas];
    guardarCitas(nextCitas);
    setCitas(nextCitas);
    setMensajeOk('Cita guardada en Agenda vinculada al paciente.');
  }

  function handleTogglePieza(pieza: string) {
    if (!pacienteActual) return;
    const prevPiezas = odontogramas[pacienteActual.id] || {};
    const siguiente: EstadoPiezaDental =
      prevPiezas[pieza] === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;

    const nextOdo = {
      ...odontogramas,
      [pacienteActual.id]: {
        ...prevPiezas,
        [pieza]: siguiente,
      },
    };
    setOdontogramas(nextOdo);
    guardarOdontogramaPorPaciente(nextOdo);
  }

  function handleGuardarTetoque(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual) return;

    const item: SeguimientoTetoque = {
      id: `tet-${Date.now()}`,
      pacienteId: pacienteActual.id,
      fechaRegistro: new Date().toISOString().slice(0, 10),
      piezaRef: piezaTetoque.trim() || undefined,
      tratamientoRef: tratamientoTetoque.trim() || 'Revisión',
      oclusionSensibilidad: tipoTetoque,
      observaciones:
        obsTetoque.trim() || 'Control de toque/oclusión, sensibilidad y revisión.',
      revisionProgramadaFecha: fechaRevTetoque || undefined,
      recordatorioWhatsappProgramado: waTetoque,
      resuelto: false,
    };

    const nextTet = [item, ...tetoques];
    setTetoques(nextTet);
    guardarSeguimientosTetoque(nextTet);
    setObsTetoque('');
    setFechaRevTetoque('');
  }

  function handleGuardarNota(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual || !textoNota.trim()) return;

    const nota: NotaClinica = {
      id: `nota-${Date.now()}`,
      pacienteId: pacienteActual.id,
      fecha: new Date().toISOString().slice(0, 10),
      profesional: profesionalCita,
      motivo: tratamientoCita || 'Evolución clínica',
      evolucion: textoNota.trim(),
    };

    const nextNotas = [nota, ...notas];
    setNotas(nextNotas);
    guardarNotasClinicas(nextNotas);
    setTextoNota('');
  }

  const piezasActuales = pacienteActual ? odontogramas[pacienteActual.id] || {} : {};
  const tetoquesPaciente = pacienteActual
    ? tetoques.filter((t) => t.pacienteId === pacienteActual.id)
    : [];
  const notasPaciente = pacienteActual
    ? notas.filter((n) => n.pacienteId === pacienteActual.id)
    : [];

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
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#0e848d', letterSpacing: '1.5px' }}>
            PACIENTES + AGENDA + PILAR 02 (ODONTOGRAMA &amp; TETOQUE)
          </div>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Regla activa: para agendar cita el paciente debe estar dado de alta en Pacientes.
          </div>
        </div>

        <label style={{ fontSize: '12px', fontWeight: 700 }}>
          Clínica activa:{' '}
          <select
            value={clinicaId}
            onChange={(e) => cambiarClinicaActiva(e.target.value)}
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

      {errorAgenda && (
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
          {errorAgenda}
        </div>
      )}

      {mensajeOk && (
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
          {mensajeOk}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
        <div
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
          <h2 style={{ margin: 0, fontSize: '17px' }}>1. Alta y padrón de pacientes</h2>

          <form onSubmit={handleAltaPaciente} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <input
              placeholder="Nombre *"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              placeholder="Apellidos *"
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              placeholder="Teléfono *"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              placeholder="DNI / NIE"
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              placeholder="Alergias"
              value={alergias}
              onChange={(e) => setAlergias(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              placeholder="Medicación"
              value={medicacion}
              onChange={(e) => setMedicacion(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <button
              type="submit"
              style={{
                gridColumn: '1 / -1',
                padding: '9px',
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

          <input
            placeholder="Buscar paciente dado de alta..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569' }}>
            <input
              type="checkbox"
              checked={soloClinicaActiva}
              onChange={(e) => setSoloClinicaActiva(e.target.checked)}
            />
            Filtrar solo clínica activa
          </label>

          <div style={{ maxHeight: '170px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                  <strong>{p.nombre} {p.apellidos}</strong> · {p.telefono}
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
            gap: '10px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '17px' }}>2. Agenda (requiere alta previa)</h2>

          <form onSubmit={handleAgendarCita} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <select
              value={pacienteSelId}
              onChange={(e) => setPacienteSelId(e.target.value)}
              style={{ gridColumn: '1 / -1', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              <option value="">-- Selecciona paciente dado de alta --</option>
              {pacientes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} {p.apellidos} ({p.telefono})
                </option>
              ))}
            </select>

            <input
              type="date"
              value={fechaCita}
              onChange={(e) => setFechaCita(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              type="time"
              value={horaCita}
              onChange={(e) => setHoraCita(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />

            <select
              value={profesionalCita}
              onChange={(e) => setProfesionalCita(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              {(clinicaActual?.profesionales || []).map((pr) => (
                <option key={pr.id} value={pr.nombre}>
                  {pr.nombre}
                </option>
              ))}
            </select>

            <select
              value={sillonCita}
              onChange={(e) => setSillonCita(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              {(clinicaActual?.despachos || []).map((d) => (
                <option key={d.id} value={d.nombre}>
                  {d.nombre}
                </option>
              ))}
            </select>

            <input
              placeholder="Tratamiento / motivo"
              value={tratamientoCita}
              onChange={(e) => setTratamientoCita(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              type="number"
              min={10}
              step={5}
              value={duracionMin}
              onChange={(e) => setDuracionMin(Number(e.target.value) || 30)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />

            <button
              type="submit"
              style={{
                gridColumn: '1 / -1',
                padding: '9px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Agendar cita
            </button>
          </form>

          <div style={{ maxHeight: '150px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {citas.map((c) => {
              const pac = pacientesPorId[c.pacienteId];
              return (
                <div
                  key={c.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div>
                    <strong>{pac ? `${pac.nombre} ${pac.apellidos}` : 'Sin paciente'}</strong> ·{' '}
                    {c.fecha} {c.hora} · {c.tratamiento} ({c.profesional} / {c.sillon})
                  </div>
                  {c.pacienteId && pac && (
                    <button
                      type="button"
                      onClick={() => setPacienteSelId(c.pacienteId)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid #99f6e4',
                        backgroundColor: '#f0fdfa',
                        color: '#0d9488',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Ver Pilar 02
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {pacienteActual && (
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
          <div>
            <h2 style={{ margin: 0, fontSize: '17px' }}>
              3. Pilar 02 · Expediente de {pacienteActual.nombre} {pacienteActual.apellidos}
            </h2>
            <div style={{ fontSize: '12px', color: '#475569' }}>
              Alergias: <strong>{pacienteActual.alergias || 'Ninguna'}</strong> · Medicación:{' '}
              <strong>{pacienteActual.medicacion || 'Ninguna'}</strong>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
              {ESTADOS_PIEZA.map((est) => (
                <button
                  key={est.value}
                  type="button"
                  onClick={() => setEstadoPiezaActiva(est.value)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    backgroundColor: est.bg,
                    border: estadoPiezaActiva === est.value ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {est.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(36px, 1fr))', gap: '6px' }}>
              {PIEZAS_FDI.map((pz) => {
                const st = piezasActuales[pz] || 'sano';
                const info = ESTADOS_PIEZA.find((e) => e.value === st) || ESTADOS_PIEZA[0];
                return (
                  <button
                    key={pz}
                    type="button"
                    onClick={() => handleTogglePieza(pz)}
                    style={{
                      padding: '6px 4px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: info.bg,
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <div>{pz}</div>
                    <div style={{ fontSize: '10px', fontWeight: 500 }}>{info.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '12px' }}>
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
                    setTipoTetoque(e.target.value as SeguimientoTetoque['oclusionSensibilidad'])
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
                <div key={t.id} style={{ fontSize: '12px', backgroundColor: '#fff', padding: '6px 8px', borderRadius: '6px' }}>
                  <strong>{t.tratamientoRef}</strong> {t.piezaRef ? `(P.${t.piezaRef})` : ''} · {t.oclusionSensibilidad} · {t.observaciones}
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
                <div key={n.id} style={{ fontSize: '12px', backgroundColor: '#fff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <strong>{n.fecha}</strong> · {n.profesional}: {n.evolucion}
                </div>
              ))}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default EspacioPilar2Agenda;
