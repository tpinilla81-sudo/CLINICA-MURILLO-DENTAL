'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

export function EspacioPilar2Agenda() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaId, setClinicaId] = useState<string>(CLINICAS_INICIALES[0].id);
  const [soloClinicaActiva, setSoloClinicaActiva] = useState<boolean>(false);

  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [pacienteSelId, setPacienteSelId] = useState('');

  // Alta de paciente (obligatoria antes de agendar)
  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [telefono, setTelefono] = useState('');
  const [dni, setDni] = useState('');
  const [alergias, setAlergias] = useState('');
  const [medicacion, setMedicacion] = useState('');

  // Agenda (exige paciente dado de alta)
  const [citas, setCitas] = useState<CitaAgenda[]>([]);
  const [fechaCita, setFechaCita] = useState(() => new Date().toISOString().slice(0, 10));
  const [horaCita, setHoraCita] = useState('10:00');
  const [duracionMin, setDuracionMin] = useState(30);
  const [tratamientoCita, setTratamientoCita] = useState('Revisión y diagnóstico');
  const [profesionalCita, setProfesionalCita] = useState('Dr. Pablo Murillo');
  const [sillonCita, setSillonCita] = useState('Gabinete 1');
  const [errorAgenda, setErrorAgenda] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  // Pilar 02: Odontograma, Tetoque y Notas clínicas
  const [odontogramas, setOdontogramas] = useState<
    Record<string, Record<string, EstadoPiezaDental>>
  >({});
  const [estadoPiezaActiva, setEstadoPiezaActiva] = useState<EstadoPiezaDental>('caries');

  const [tetoques, setTetoques] = useState<SeguimientoTetoque[]>([]);
  const [piezaTetoque, setPiezaTetoque] = useState('16');
  const [tratamientoTetoque, setTratamientoTetoque] = useState('Corona / Prótesis');
  const [tipoTetoque, setTipoTetoque] =
    useState<SeguimientoTetoque['oclusionSensibilidad']>('toque_oclusal');
  const [obsTetoque, setObsTetoque] = useState('');
  const [fechaRevTetoque, setFechaRevTetoque] = useState('');
  const [waTetoque, setWaTetoque] = useState(true);

  const [notas, setNotas] = useState<NotaClinica[]>([]);
  const [textoNota, setTextoNota] = useState('');

  const cargarTodo = useCallback(() => {
    try {
      const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const parsedCli = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
      const listaCli =
        Array.isArray(parsedCli) && parsedCli.length ? parsedCli : CLINICAS_INICIALES;
      setClinicas(listaCli);

      const savedCliId = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      const activaValida =
        listaCli.find((c) => c.id === savedCliId)?.id || listaCli[0].id;
      setClinicaId(activaValida);
    } catch {
      setClinicas(CLINICAS_INICIALES);
    }

    const listaPac = leerPacientes();
    setPacientes(listaPac);
    setPacienteSelId((prev) =>
      listaPac.some((p) => p.id === prev) ? prev : listaPac[0]?.id || ''
    );
    setCitas(leerCitas());
    setOdontogramas(leerOdontogramaPorPaciente());
    setTetoques(leerSeguimientosTetoque());
    setNotas(leerNotasClinicas());
  }, []);

  useEffect(() => {
    cargarTodo();
    window.addEventListener('storage', cargarTodo);
    window.addEventListener('murillo-clinica-changed', cargarTodo);
    return () => {
      window.removeEventListener('storage', cargarTodo);
      window.removeEventListener('murillo-clinica-changed', cargarTodo);
    };
  }, [cargarTodo]);

  const clinicaActual = useMemo(
    () => clinicas.find((c) => c.id === clinicaId) || clinicas[0],
    [clinicas, clinicaId]
  );

  useEffect(() => {
    if (!clinicaActual) return;
    if (clinicaActual.profesionales[0]?.nombre) {
      setProfesionalCita(clinicaActual.profesionales[0].nombre);
    }
    if (clinicaActual.despachos[0]?.nombre) {
      setSillonCita(clinicaActual.despachos[0].nombre);
    }
  }, [clinicaActual]);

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
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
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

    const nota: Nota
