'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  EstadoPiezaDental,
  NotaClinica,
  Paciente,
  SeguimientoTetoque,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
  guardarNotasClinicas,
  guardarOdontogramaPorPaciente,
  guardarPacientes,
  guardarSeguimientosTetoque,
  leerNotasClinicas,
  leerOdontogramaPorPaciente,
  leerPacientes,
  leerSeguimientosTetoque,
} from '@/lib/datosClinica';
import OdontogramaFDI, { CaraDental, RegistroPiezaGrafico } from '@/components/OdontogramaFDI';

const STORAGE_ODONTOGRAMA_GRAFICO_KEY = 'murillo_odontograma_grafico_v1';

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

function leerOdontogramaGrafico(): Record<string, Record<string, RegistroPiezaGrafico>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_ODONTOGRAMA_GRAFICO_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function guardarOdontogramaGrafico(
  data: Record<string, Record<string, RegistroPiezaGrafico>>
) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_ODONTOGRAMA_GRAFICO_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

export function SeccionPacientesPilar2({
  pacienteInicialId,
}: {
  pacienteInicialId?: string;
}) {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => obtenerClinicas());
  const [clinicaId, setClinicaId] = useState<string>(() =>
    obtenerClinicaActivaId(obtenerClinicas())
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
  const [consentimientoFirmado, setConsentimientoFirmado] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  const [odontogramas, setOdontogramas] = useState<
    Record<string, Record<string, EstadoPiezaDental>>
  >(() => leerOdontogramaPorPaciente());
  const [odontogramasGraficos, setOdontogramasGraficos] = useState<
    Record<string, Record<string, RegistroPiezaGrafico>>
  >(() => leerOdontogramaGrafico());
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
  const [profesionalNota, setProfesionalNota] = useState('Dr. Pablo Murillo');
  const [motivoNota, setMotivoNota] = useState('Consulta clínica');
  const [textoNota, setTextoNota] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSync = () => {
      const listaCli = obtenerClinicas();
      setClinicas(listaCli);
      setClinicaId(obtenerClinicaActivaId(listaCli));
      setPacientes(leerPacientes());
      setOdontogramas(leerOdontogramaPorPaciente());
      setOdontogramasGraficos(leerOdontogramaGrafico());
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

  function cambiarClinica(nextId: string) {
    setClinicaId(nextId);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, nextId);
        window.dispatchEvent(new Event('murillo-clinica-changed'));
      }
    } catch {}
  }

  function handleAltaPaciente(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (!nombre.trim() || !apellidos.trim() || !telefono.trim()) {
      setAviso('Completa nombre, apellidos y teléfono para registrar al paciente.');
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
      consentimientoFirmado,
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
    setConsentimientoFirmado(true);
    setAviso(
      `Paciente ${nuevo.nombre} ${nuevo.apellidos} registrado en padrón. Ya puede seleccionarse en Agenda.`
    );
  }

  function sincronizarEstadoGeneralPieza(
    pacId: string,
    pieza: string,
    nuevoEstado: EstadoPiezaDental
  ) {
    const prevPiezas = odontogramas[pacId] || {};
    const nextOdo = {
      ...odontogramas,
      [pacId]: {
        ...prevPiezas,
        [pieza]: nuevoEstado,
      },
    };
    setOdontogramas(nextOdo);
    guardarOdontogramaPorPaciente(nextOdo);
  }

  function handleClickPiezaGrafica(pieza: string) {
    if (!pacienteActual) return;
    setPiezaTetoque(pieza);

    const pacId = pacienteActual.id;
    const prevGrafPac = odontogramasGraficos[pacId] || {};
    const prevReg: RegistroPiezaGrafico = prevGrafPac[pieza] || {
      estadoGeneral: odontogramas[pacId]?.[pieza] || 'sano',
      caras: {},
    };

    if (estadoPiezaActiva === 'sano') {
      const nextReg: RegistroPiezaGrafico = { estadoGeneral: 'sano', caras: {} };
      const nextGraf = { ...odontogramasGraficos, [pacId]: { ...prevGrafPac, [pieza]: nextReg } };
      setOdontogramasGraficos(nextGraf);
      guardarOdontogramaGrafico(nextGraf);
      sincronizarEstadoGeneralPieza(pacId, pieza, 'sano');
      return;
    }

    if (estadoPiezaActiva === 'corona' || estadoPiezaActiva === 'implante' || estadoPiezaActiva === 'endodoncia' || estadoPiezaActiva === 'ausente') {
      const siguienteEstado: EstadoPiezaDental =
        prevReg.estadoGeneral === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;
      const nextReg: RegistroPiezaGrafico = {
        ...prevReg,
        estadoGeneral: siguienteEstado,
      };
      const nextGraf = { ...odontogramasGraficos, [pacId]: { ...prevGrafPac, [pieza]: nextReg } };
      setOdontogramasGraficos(nextGraf);
      guardarOdontogramaGrafico(nextGraf);
      sincronizarEstadoGeneralPieza(pacId, pieza, siguienteEstado);
    }
  }

  function handleClickCaraGrafica(pieza: string, cara: CaraDental) {
    if (!pacienteActual) return;
    setPiezaTetoque(pieza);

    const pacId = pacienteActual.id;
    const prevGrafPac = odontogramasGraficos[pacId] || {};
    const prevReg: RegistroPiezaGrafico = prevGrafPac[pieza] || {
      estadoGeneral: odontogramas[pacId]?.[pieza] || 'sano',
      caras: {},
    };
    const prevCaras = { ...(prevReg.caras || {}) };

    if (estadoPiezaActiva === 'sano') {
      delete prevCaras[cara];
    } else if (estadoPiezaActiva === 'caries' || estadoPiezaActiva === 'obturacion') {
      if (prevCaras[cara] === estadoPiezaActiva) {
        delete prevCaras[cara];
      } else {
        prevCaras[cara] = estadoPiezaActiva;
      }
    }

    const tieneCarasMarcadas = Object.keys(prevCaras).length > 0;
    const nuevoEstadoGeneral: EstadoPiezaDental = tieneCarasMarcadas
      ? prevCaras.O === 'caries' || Object.values(prevCaras).includes('caries')
        ? 'caries'
        : 'obturacion'
      : prevReg.estadoGeneral === 'caries' || prevReg.estadoGeneral === 'obturacion'
      ? 'sano'
      : prevReg.estadoGeneral;

    const nextReg: RegistroPiezaGrafico = {
      estadoGeneral: nuevoEstadoGeneral,
      caras: prevCaras,
    };

    const nextGraf = {
      ...odontogramasGraficos,
      [pacId]: {
        ...prevGrafPac,
        [pieza]: nextReg,
      },
    };
    setOdontogramasGraficos(nextGraf);
    guardarOdontogramaGrafico(nextGraf);
    sincronizarEstadoGeneralPieza(pacId, pieza, nuevoEstadoGeneral);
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

  function handleToggleResueltoTetoque(id: string) {
    const nextTet = tetoques.map((t) =>
      t.id === id ? { ...t, resuelto: !t.resuelto } : t
    );
    setTetoques(nextTet);
    guardarSeguimientosTetoque(nextTet);
  }

  function handleGuardarNota(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual || !textoNota.trim()) return;

    const nota: NotaClinica = {
      id: `nota-${Date.now()}`,
      pacienteId: pacienteActual.id,
      fecha: new Date().toISOString().slice(0, 10),
      profesional: profesionalNota.trim() || 'Profesional',
      motivo: motivoNota.trim() || 'Evolución clínica',
      evolucion: textoNota.trim(),
    };

    const nextNotas = [nota, ...notas];
    setNotas(nextNotas);
    guardarNotasClinicas(nextNotas);
    setTextoNota('');
  }

  const piezasActuales = pacienteActual ? odontogramas[pacienteActual.id] || {} : {};
  const registrosGraficosActuales = pacienteActual
    ? odontogramasGraficos[pacienteActual.id] || {}
    : {};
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
            Padrón de pacientes y expediente clínico del Pilar 02 ({clinicaActual?.nombre || ''}).
          </div>
        </div>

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
            style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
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
                  <div style={{ fontSize: '12px', color: '#475569' }}>Tel: {p.telefono}</div>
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
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
                    />
                    <input
                      placeholder="Tratamiento"
                      value={tratamientoTetoque}
                      onChange={(e) => setTratamientoTetoque(e.target.value)}
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
                    />
                    <select
                      value={tipoTetoque}
                      onChange={(e) =>
                        setTipoTetoque(
                          e.target.value as SeguimientoTetoque['oclusionSensibilidad']
                        )
                      }
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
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
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
                    />
                  </div>
                  <input
                    placeholder="Observaciones de ajuste o revisión"
                    value={obsTetoque}
                    onChange={(e) => setObsTetoque(e.target.value)}
                    style={{
                      padding: '7px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#fff',
                    }}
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
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleResueltoTetoque(t.id)}
                        style={{
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid #99f6e4',
                          backgroundColor: t.resuelto ? '#d1fae5' : '#f8fafc',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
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
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <input
                      placeholder="Profesional"
                      value={profesionalNota}
                      onChange={(e) => setProfesionalNota(e.target.value)}
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
                    />
                    <input
                      placeholder="Motivo"
                      value={motivoNota}
                      onChange={(e) => setMotivoNota(e.target.value)}
                      style={{
                        padding: '7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#fff',
                      }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Evolución, diagnóstico o procedimiento realizado..."
                    value={textoNota}
                    onChange={(e) => setTextoNota(e.target.value)}
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#fff',
                    }}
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
