'use client';

import React, { useEffect, useState } from 'react';
import { ClinicaResumen, useClinicaActiva } from '@/hooks/useClinicaActiva';
import {
  DIAS_SEMANA,
  DiaHorario,
  TramoHorario,
  opcionesCuartoHora,
  validarHorarioSemanal,
} from '@/lib/horario';

/**
 * Gestión de clínicas del panel del gestor. Interfaz idéntica; el CRUD ahora
 * es persistente en PostgreSQL (/api/clinicas) en lugar de localStorage.
 * Incluye el editor de horario semanal (seguido o partido, 15 minutos).
 */

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
};

const selectHoraStyle: React.CSSProperties = {
  padding: '4px 6px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '12px',
};

const OPCIONES_HORA = opcionesCuartoHora(6 * 60, 23 * 60 + 45);

const LETRAS_DIA: Record<number, string> = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 0: 'D' };

/** Resumen compacto: «L-V: 09:00 a 14:00 y 16:00 a 20:00 · S: 09:00 a 14:00 · D: Cerrado». */
function resumenHorarioSemanal(horario: unknown): string | null {
  if (!Array.isArray(horario) || horario.length === 0) return null;
  const dias = DIAS_SEMANA.map(({ dia }) => {
    const d = (horario as DiaHorario[]).find((x) => x?.dia === dia);
    return {
      dia,
      texto: d && d.tramos?.length ? d.tramos.map((t) => `${t.desde} a ${t.hasta}`).join(' y ') : 'Cerrado',
    };
  });
  const grupos: { dias: number[]; texto: string }[] = [];
  for (const d of dias) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.texto === d.texto) ultimo.dias.push(d.dia);
    else grupos.push({ dias: [d.dia], texto: d.texto });
  }
  return grupos
    .map((g) => {
      const etiqueta =
        g.dias.length === 1
          ? LETRAS_DIA[g.dias[0]]
          : `${LETRAS_DIA[g.dias[0]]}-${LETRAS_DIA[g.dias[g.dias.length - 1]]}`;
      return `${etiqueta}: ${g.texto}`;
    })
    .join(' · ');
}

/** Borrador de 7 días a partir de lo guardado (o del rango simple heredado). */
function horarioBorradorDeClinica(cli: ClinicaResumen): DiaHorario[] {
  const validado = validarHorarioSemanal(cli.horarioSemanal);
  if (validado.ok && validado.valor && validado.valor.length > 0) {
    return DIAS_SEMANA.map(({ dia }) =>
      validado.valor!.find((x) => x.dia === dia) ?? { dia, tramos: [] }
    );
  }
  const desde = `${String(cli.horaInicio ?? 9).padStart(2, '0')}:00`;
  const hasta = `${String(cli.horaFin ?? 20).padStart(2, '0')}:00`;
  return DIAS_SEMANA.map(({ dia }) => ({ dia, tramos: [{ desde, hasta }] }));
}

type ClinicaAPI = ClinicaResumen;

interface GabineteUI {
  id: string;
  nombre: string;
  tipo?: string;
  citas: number;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

export function SeccionClinicasGestor() {
  const { clinicas, clinicaActivaId, seleccionarClinica, recargar } = useClinicaActiva();

  // Alta nueva clínica
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [horaInicio, setHoraInicio] = useState<number>(9);
  const [horaFin, setHoraFin] = useState<number>(20);

  // Edición (lápiz)
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editCodigo, setEditCodigo] = useState('');
  const [editCiudad, setEditCiudad] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editHoraInicio, setEditHoraInicio] = useState<number>(9);
  const [editHoraFin, setEditHoraFin] = useState<number>(20);

  // Edición de horario semanal (seguido/partido, 15 min)
  const [editandoHorarioId, setEditandoHorarioId] = useState<string | null>(null);
  const [horarioBorrador, setHorarioBorrador] = useState<DiaHorario[]>([]);

  // Editor de gabinetes por clínica (añadir / renombrar / quitar)
  const [editandoGabinetesId, setEditandoGabinetesId] = useState<string | null>(null);
  const [gabinetesLista, setGabinetesLista] = useState<GabineteUI[]>([]);
  const [nombresBorrador, setNombresBorrador] = useState<Record<string, string>>({});
  const [cargandoGabinetes, setCargandoGabinetes] = useState(false);
  const [nuevoGabineteNombre, setNuevoGabineteNombre] = useState('');

  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const onCambio = () => void recargar();
      window.addEventListener('murillo-clinica-changed', onCambio);
      return () => window.removeEventListener('murillo-clinica-changed', onCambio);
    }
  }, [recargar]);

  async function handleAltaClinica(e: React.FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (!nombre.trim()) {
      setMensaje('Introduce el nombre de la clínica para darla de alta.');
      return;
    }

    const hIni = Math.max(6, Math.min(22, Number(horaInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(horaFin) || 20));

    const data = await api<{ ok: boolean; error?: string; clinica?: { id: string } }>(
      '/api/clinicas',
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          codigo: codigo.trim().toUpperCase(),
          ciudad: ciudad.trim(),
          direccion: direccion.trim(),
          telefono: telefono.trim(),
          horaInicio: hIni,
          horaFin: hFin,
        }),
      }
    );

    if (!data.ok) {
      setMensaje(data.error || 'No se pudo dar de alta la clínica.');
      return;
    }

    setNombre('');
    setCodigo('');
    setCiudad('');
    setDireccion('');
    setTelefono('');
    setHoraInicio(9);
    setHoraFin(20);
    setMensaje(`Clínica «${nombre.trim()}» dada de alta con su Gabinete 1.`);
    await recargar();
    if (data.clinica?.id) seleccionarClinica(data.clinica.id);
  }

  function iniciarEdicion(cli: ClinicaAPI) {
    setEditandoId(cli.id);
    setEditandoHorarioId(null);
    setEditandoGabinetesId(null);
    setEditNombre(cli.nombre || '');
    setEditCodigo(cli.codigo || '');
    setEditCiudad(cli.ciudad || '');
    setEditDireccion(cli.direccion || '');
    setEditTelefono(cli.telefono || '');
    setEditHoraInicio(cli.horaInicio ?? 9);
    setEditHoraFin(cli.horaFin ?? 20);
    setMensaje(null);
  }

  function cancelarEdicion() {
    setEditandoId(null);
  }

  async function guardarEdicion(id: string) {
    if (!editNombre.trim()) {
      setMensaje('El nombre de la clínica no puede estar vacío.');
      return;
    }
    const hIni = Math.max(6, Math.min(22, Number(editHoraInicio) || 9));
    const hFin = Math.max(hIni + 1, Math.min(23, Number(editHoraFin) || 20));

    const data = await api<{ ok: boolean; error?: string }>('/api/clinicas', {
      method: 'PATCH',
      body: JSON.stringify({
        id,
        nombre: editNombre.trim(),
        codigo: editCodigo.trim().toUpperCase(),
        ciudad: editCiudad.trim(),
        direccion: editDireccion.trim(),
        telefono: editTelefono.trim(),
        horaInicio: hIni,
        horaFin: hFin,
      }),
    });

    if (!data.ok) {
      setMensaje(data.error || 'No se pudieron guardar los cambios.');
      return;
    }
    setEditandoId(null);
    setMensaje('Cambios de la clínica guardados.');
    await recargar();
  }

  async function handleToggleEstado(id: string, activa: boolean) {
    const data = await api<{ ok: boolean; error?: string }>('/api/clinicas', {
      method: 'PATCH',
      body: JSON.stringify({ id, activa: !activa }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo cambiar el estado de la clínica.');
      return;
    }
    await recargar();
  }

  async function handleEliminarClinica(id: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/clinicas?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo eliminar la clínica.');
      return;
    }
    if (editandoId === id) setEditandoId(null);
    if (editandoHorarioId === id) setEditandoHorarioId(null);
    await recargar();
  }

  function abrirEditorHorario(cli: ClinicaAPI) {
    setEditandoId(null);
    setEditandoGabinetesId(null);
    setEditandoHorarioId(cli.id);
    setHorarioBorrador(horarioBorradorDeClinica(cli));
    setMensaje(null);
  }

  async function guardarHorario(id: string) {
    const validado = validarHorarioSemanal(horarioBorrador);
    if (!validado.ok || !validado.valor) {
      setMensaje(validado.error || 'Revisa el horario: hay tramos que no cuadran.');
      return;
    }
    const data = await api<{ ok: boolean; error?: string }>('/api/clinicas', {
      method: 'PATCH',
      body: JSON.stringify({ id, horarioSemanal: validado.valor }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo guardar el horario.');
      return;
    }
    setEditandoHorarioId(null);
    setMensaje('Horario de la clínica guardado.');
    await recargar();
  }

  function cambiarTramosDia(dia: number, tramos: TramoHorario[]) {
    setHorarioBorrador((prev) => prev.map((h) => (h.dia === dia ? { dia, tramos } : h)));
  }

  // ── Gabinetes de la clínica ────────────────────────────────────────────────

  function aplicarGabinetes(lista: GabineteUI[] | undefined) {
    if (Array.isArray(lista)) {
      setGabinetesLista(lista);
      setNombresBorrador(Object.fromEntries(lista.map((g) => [g.id, g.nombre])));
    }
  }

  async function abrirGabinetes(cli: ClinicaAPI) {
    setEditandoId(null);
    setEditandoHorarioId(null);
    setEditandoGabinetesId(cli.id);
    setGabinetesLista([]);
    setNombresBorrador({});
    setNuevoGabineteNombre('');
    setMensaje(null);
    setCargandoGabinetes(true);
    try {
      const data = await api<{ ok: boolean; error?: string; gabinetes?: GabineteUI[] }>(
        `/api/clinicas/gabinetes?clinicaId=${encodeURIComponent(cli.id)}`
      );
      if (!data.ok) {
        setMensaje(data.error || 'No se pudieron cargar los gabinetes.');
        setEditandoGabinetesId(null);
        return;
      }
      aplicarGabinetes(data.gabinetes);
    } finally {
      setCargandoGabinetes(false);
    }
  }

  function cerrarGabinetes() {
    setEditandoGabinetesId(null);
    void recargar(); // refresca el recuento «Gabinetes: N» de las tarjetas
  }

  async function anadirGabinete(clinicaId: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string; gabinetes?: GabineteUI[] }>(
      '/api/clinicas/gabinetes',
      {
        method: 'POST',
        body: JSON.stringify({
          clinicaId,
          nombre: nuevoGabineteNombre.trim() || undefined,
        }),
      }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo añadir el gabinete.');
      return;
    }
    setNuevoGabineteNombre('');
    aplicarGabinetes(data.gabinetes);
  }

  async function renombrarGabinete(g: GabineteUI) {
    const nombre = (nombresBorrador[g.id] ?? '').trim();
    if (!nombre) {
      setMensaje('El nombre del gabinete no puede estar vacío.');
      return;
    }
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string; gabinetes?: GabineteUI[] }>(
      '/api/clinicas/gabinetes',
      { method: 'PATCH', body: JSON.stringify({ id: g.id, nombre }) }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo guardar el nombre del gabinete.');
      return;
    }
    aplicarGabinetes(data.gabinetes);
  }

  async function quitarGabinete(g: GabineteUI) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string; gabinetes?: GabineteUI[] }>(
      `/api/clinicas/gabinetes?id=${encodeURIComponent(g.id)}`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo quitar el gabinete.');
      return;
    }
    aplicarGabinetes(data.gabinetes);
  }

  const listaVisible: ClinicaAPI[] = clinicas as ClinicaAPI[];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#0e848d',
            letterSpacing: '1.5px',
          }}
        >
          CLÍNICAS · ALTA Y CENTROS DADOS DE ALTA
        </div>
        <h2 style={{ margin: '4px 0 12px', fontSize: '17px', color: '#0f172a' }}>
          Dar de alta nueva clínica
        </h2>

        {mensaje && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              color: '#09636a',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {mensaje}
          </div>
        )}

        <form
          onSubmit={handleAltaClinica}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre de clínica *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Código (ej. ZGZ)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Ciudad"
            value={ciudad}
            onChange={(e) => setCiudad(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Dirección"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Teléfono"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={inputStyle}
          />
          <input
            type="number"
            min={6}
            max={22}
            placeholder="Hora inicio"
            value={horaInicio}
            onChange={(e) => setHoraInicio(Number(e.target.value))}
            style={inputStyle}
          />
          <input
            type="number"
            min={8}
            max={23}
            placeholder="Hora fin"
            value={horaFin}
            onChange={(e) => setHoraFin(Number(e.target.value))}
            style={inputStyle}
          />
          <button
            type="submit"
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Alta clínica
          </button>
        </form>
      </div>

      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>
          Clínicas dadas de alta ({listaVisible.length})
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '12px',
          }}
        >
          {listaVisible.map((cli) => {
            const esActiva = cli.id === clinicaActivaId;
            const habilitada = cli.activa !== false;
            const estaEditando = editandoId === cli.id;
            const editandoHorario = editandoHorarioId === cli.id;
            const editandoGabinetes = editandoGabinetesId === cli.id;

            return (
              <div
                key={cli.id}
                style={{
                  border: esActiva ? '1.5px solid #0e848d' : '1px solid #e2e8f0',
                  backgroundColor: esActiva ? '#f8fcfd' : '#ffffff',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                    {cli.nombre} {cli.codigo ? `(${cli.codigo})` : ''}
                  </strong>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor: habilitada ? '#dcfce7' : '#f1f5f9',
                        color: habilitada ? '#15803d' : '#475569',
                      }}
                    >
                      {habilitada ? 'Activa' : 'Inactiva'}
                    </span>

                    <button
                      type="button"
                      onClick={() => (estaEditando ? cancelarEdicion() : iniciarEdicion(cli))}
                      title="Editar clínica"
                      aria-label={`Editar ${cli.nombre}`}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: estaEditando ? '#e0f2fe' : '#ffffff',
                        color: '#0f172a',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✎
                    </button>

                    <button
                      type="button"
                      onClick={() => (editandoGabinetes ? cerrarGabinetes() : void abrirGabinetes(cli))}
                      title="Gabinetes: añadir, quitar y renombrar"
                      aria-label={`Gabinetes de ${cli.nombre}`}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '6px',
                        border: editandoGabinetes ? '1.5px solid #7c3aed' : '1px solid #e9d5ff',
                        backgroundColor: editandoGabinetes ? '#f5f3ff' : '#ffffff',
                        color: editandoGabinetes ? '#6d28d9' : '#0f172a',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🪑
                    </button>

                    <button
                      type="button"
                      onClick={() => abrirEditorHorario(cli)}
                      title="Horario semanal (seguido o partido, 15 min)"
                      aria-label={`Horario de ${cli.nombre}`}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '6px',
                        border: '1px solid #bbf7d0',
                        backgroundColor: editandoHorarioId === cli.id ? '#f0fdf4' : '#ffffff',
                        color: '#166534',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🕒
                    </button>

                    {listaVisible.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleEliminarClinica(cli.id)}
                        title="Eliminar clínica"
                        aria-label={`Eliminar ${cli.nombre}`}
                        style={{
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          color: '#b91c1c',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {editandoHorario ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Horario semanal: marca los días abiertos y elige jornada
                      seguida o partida. Horas en pasos de 15 minutos.
                    </div>
                    {DIAS_SEMANA.map(({ dia, etiqueta }) => {
                      const fila = horarioBorrador.find((h) => h.dia === dia);
                      const tramos: TramoHorario[] = fila?.tramos ?? [];
                      const abierto = tramos.length > 0;
                      const partido = tramos.length === 2;
                      const t1 = tramos[0] ?? { desde: '09:00', hasta: '20:00' };
                      const t2 = tramos[1] ?? { desde: '16:00', hasta: '20:00' };
                      return (
                        <div
                          key={dia}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 0',
                            borderBottom: '1px solid #f1f5f9',
                          }}
                        >
                          <label
                            style={{
                              display: 'flex',
                              gap: '5px',
                              alignItems: 'center',
                              fontSize: '12px',
                              fontWeight: 700,
                              color: '#1f2937',
                              width: '96px',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={abierto}
                              onChange={(e) =>
                                cambiarTramosDia(dia, e.target.checked ? [t1] : [])
                              }
                              aria-label={`${etiqueta} abierto`}
                            />
                            {etiqueta}
                          </label>
                          {abierto ? (
                            <>
                              <select
                                value={partido ? 'partido' : 'seguido'}
                                onChange={(e) =>
                                  cambiarTramosDia(
                                    dia,
                                    e.target.value === 'partido' ? [t1, t2] : [t1]
                                  )
                                }
                                aria-label={`Tipo de jornada del ${etiqueta}`}
                                style={selectHoraStyle}
                              >
                                <option value="seguido">Seguido</option>
                                <option value="partido">Partido</option>
                              </select>
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>de</span>
                              <select
                                value={t1.desde}
                                onChange={(e) =>
                                  cambiarTramosDia(dia, [
                                    { desde: e.target.value, hasta: t1.hasta },
                                    ...(partido ? [t2] : []),
                                  ])
                                }
                                aria-label={`Inicio de jornada del ${etiqueta}`}
                                style={selectHoraStyle}
                              >
                                {OPCIONES_HORA.map((o) => (
                                  <option key={o} value={o}>
                                    {o}
                                  </option>
                                ))}
                              </select>
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>a</span>
                              <select
                                value={t1.hasta}
                                onChange={(e) =>
                                  cambiarTramosDia(dia, [
                                    { desde: t1.desde, hasta: e.target.value },
                                    ...(partido ? [t2] : []),
                                  ])
                                }
                                aria-label={`Fin de jornada del ${etiqueta}`}
                                style={selectHoraStyle}
                              >
                                {OPCIONES_HORA.map((o) => (
                                  <option key={o} value={o}>
                                    {o}
                                  </option>
                                ))}
                              </select>
                              {partido && (
                                <>
                                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>y de</span>
                                  <select
                                    value={t2.desde}
                                    onChange={(e) =>
                                      cambiarTramosDia(dia, [
                                        t1,
                                        { desde: e.target.value, hasta: t2.hasta },
                                      ])
                                    }
                                    aria-label={`Inicio de la segunda jornada del ${etiqueta}`}
                                    style={selectHoraStyle}
                                  >
                                    {OPCIONES_HORA.map((o) => (
                                      <option key={o} value={o}>
                                        {o}
                                      </option>
                                    ))}
                                  </select>
                                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>a</span>
                                  <select
                                    value={t2.hasta}
                                    onChange={(e) =>
                                      cambiarTramosDia(dia, [
                                        t1,
                                        { desde: t2.desde, hasta: e.target.value },
                                      ])
                                    }
                                    aria-label={`Fin de la segunda jornada del ${etiqueta}`}
                                    style={selectHoraStyle}
                                  >
                                    {OPCIONES_HORA.map((o) => (
                                      <option key={o} value={o}>
                                        {o}
                                      </option>
                                    ))}
                                  </select>
                                </>
                              )}
                            </>
                          ) : (
                            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Cerrado</span>
                          )}
                        </div>
                      );
                    })}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                      <button
                        type="button"
                        onClick={() => void guardarHorario(cli.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#0e848d',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Guardar horario
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoHorarioId(null)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : editandoGabinetes ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#7c3aed',
                        letterSpacing: '0.8px',
                      }}
                    >
                      GABINETES · {cli.nombre.toUpperCase()}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Añade gabinetes, renómbralos (✓) o quítalos (✕). Los que ya
                      tienen citas se archivan en vez de borrarse para no perder
                      el histórico.
                    </div>

                    {cargandoGabinetes ? (
                      <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                        Cargando gabinetes...
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {gabinetesLista.map((g) => {
                          const borrador = nombresBorrador[g.id] ?? g.nombre;
                          const modificado =
                            borrador.trim() !== g.nombre && borrador.trim() !== '';
                          return (
                            <div
                              key={g.id}
                              style={{
                                display: 'flex',
                                gap: '6px',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                padding: '4px 6px',
                                borderRadius: '6px',
                                border: '1px solid #ede9fe',
                                backgroundColor: '#faf5ff',
                              }}
                            >
                              <input
                                value={borrador}
                                onChange={(e) =>
                                  setNombresBorrador((prev) => ({
                                    ...prev,
                                    [g.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && modificado)
                                    void renombrarGabinete(g);
                                }}
                                aria-label={`Nombre del gabinete ${g.nombre}`}
                                maxLength={80}
                                style={{
                                  flex: '1 1 120px',
                                  padding: '6px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #d8b4fe',
                                  fontSize: '12px',
                                }}
                              />
                              <span
                                title={`${g.citas} cita(s) asignadas a este gabinete`}
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: g.citas > 0 ? '#b45309' : '#94a3b8',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {g.citas} cita{g.citas === 1 ? '' : 's'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void renombrarGabinete(g)}
                                disabled={!modificado}
                                title={
                                  modificado
                                    ? 'Guardar el nuevo nombre'
                                    : 'Cambia el nombre para guardarlo'
                                }
                                aria-label={`Guardar nombre del gabinete ${g.nombre}`}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #a78bfa',
                                  backgroundColor: modificado ? '#7c3aed' : '#ffffff',
                                  color: modificado ? '#ffffff' : '#c4b5fd',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                  cursor: modificado ? 'pointer' : 'default',
                                }}
                              >
                                ✓
                              </button>
                              <button
                                type="button"
                                onClick={() => void quitarGabinete(g)}
                                title={
                                  g.citas > 0
                                    ? `Archivar (tiene ${g.citas} cita(s) en el histórico)`
                                    : 'Quitar gabinete'
                                }
                                aria-label={`Quitar gabinete ${g.nombre}`}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecaca',
                                  backgroundColor: '#fef2f2',
                                  color: '#b91c1c',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                        {gabinetesLista.length === 0 && (
                          <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                            Sin gabinetes: añade el primero abajo.
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <input
                        value={nuevoGabineteNombre}
                        onChange={(e) => setNuevoGabineteNombre(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void anadirGabinete(cli.id);
                          }
                        }}
                        placeholder="Nombre (opcional, ej. Gabinete 3)"
                        maxLength={80}
                        aria-label="Nombre del nuevo gabinete"
                        style={{
                          flex: '1 1 140px',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => void anadirGabinete(cli.id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#7c3aed',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + Añadir gabinete
                      </button>
                      <button
                        type="button"
                        onClick={cerrarGabinetes}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Hecho
                      </button>
                    </div>
                  </div>
                ) : estaEditando ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <input
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      placeholder="Nombre"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <input
                        value={editCodigo}
                        onChange={(e) => setEditCodigo(e.target.value)}
                        placeholder="Código"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        value={editCiudad}
                        onChange={(e) => setEditCiudad(e.target.value)}
                        placeholder="Ciudad"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <input
                      value={editDireccion}
                      onChange={(e) => setEditDireccion(e.target.value)}
                      placeholder="Dirección"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px 70px', gap: '6px' }}>
                      <input
                        value={editTelefono}
                        onChange={(e) => setEditTelefono(e.target.value)}
                        placeholder="Teléfono"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        type="number"
                        min={6}
                        max={22}
                        value={editHoraInicio}
                        onChange={(e) => setEditHoraInicio(Number(e.target.value))}
                        style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        type="number"
                        min={8}
                        max={23}
                        value={editHoraFin}
                        onChange={(e) => setEditHoraFin(Number(e.target.value))}
                        style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => void guardarEdicion(cli.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#0e848d',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      {[cli.ciudad, cli.direccion, cli.telefono ? `Tel: ${cli.telefono}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'Sin datos adicionales'}
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      Horario:{' '}
                      {resumenHorarioSemanal(cli.horarioSemanal) ||
                        `${cli.horaInicio ?? 9}:00 – ${cli.horaFin ?? 20}:00`}
                    </div>

                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Profesionales: {cli.profesionales.length} · Gabinetes: {cli.despachos.length}
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                      <button
                        type="button"
                        onClick={() => seleccionarClinica(cli.id)}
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
                        {esActiva ? 'Seleccionada' : 'Seleccionar'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleEstado(cli.id, habilitada)}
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
                        {habilitada ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SeccionClinicasGestor;
