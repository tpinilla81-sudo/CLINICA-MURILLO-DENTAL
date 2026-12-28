'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';
import CalendarioVacacionesEquipo from '@/components/CalendarioVacacionesEquipo';

/**
 * Cuentas y permisos del equipo. Interfaz idéntica; ahora cada cambio se
 * persiste en PostgreSQL (/api/usuarios) con hash scrypt y se audita.
 * La contraseña inicial pasa a ser obligatoria porque el login la verifica.
 */

type SeccionIndice =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas'
  | 'catalogo'
  | 'inventario'
  | 'facturacion'
  | 'proceso'
  | 'consentimientos';

const SECCIONES_DISPONIBLES: { id: SeccionIndice; titulo: string }[] = [
  { id: 'agenda', titulo: 'Agenda' },
  { id: 'pacientes', titulo: 'Pacientes' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
  { id: 'clinicas', titulo: 'Clínicas' },
  { id: 'catalogo', titulo: 'Catálogo' },
  { id: 'inventario', titulo: 'Inventario' },
  { id: 'facturacion', titulo: 'Facturación' },
  { id: 'proceso', titulo: 'Proceso' },
  { id: 'consentimientos', titulo: 'Consentimientos (BD empresa)' },
];

interface CuentaUI {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  especialidadOrCargo: string;
  activo: boolean;
  tienePassword: boolean;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  email: string;
  telefono?: string;
}

interface AusenciaUI {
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

const TIPOS_AUSENCIA: { id: string; etiqueta: string; color: string; bg: string; borde: string }[] = [
  { id: 'VACACIONES', etiqueta: 'Vacaciones', color: '#b45309', bg: '#fffbeb', borde: '#fde68a' },
  { id: 'BAJA_MEDICA', etiqueta: 'Baja médica', color: '#b91c1c', bg: '#fef2f2', borde: '#fecaca' },
  { id: 'ASUNTO_PROPIO', etiqueta: 'Asunto propio', color: '#0369a1', bg: '#e0f2fe', borde: '#bae6fd' },
  { id: 'FORMACION', etiqueta: 'Formación', color: '#15803d', bg: '#f0fdf4', borde: '#bbf7d0' },
];

function fechaHoyISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatearFechaCorta(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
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

export function SeccionProfesionalesGestor() {
  const { clinicas } = useClinicaActiva();
  const [cuentas, setCuentas] = useState<CuentaUI[]>([]);
  const [ausencias, setAusencias] = useState<AusenciaUI[]>([]);
  const [ausenciaAbiertaId, setAusenciaAbiertaId] = useState<string | null>(null);

  // Subsecciones: gestión del equipo o calendario de vacaciones global.
  const [subseccion, setSubseccion] = useState<'equipo' | 'calendario'>('equipo');

  // Alta nueva ausencia (por profesional)
  const [nuevoTipoAusencia, setNuevoTipoAusencia] = useState('VACACIONES');
  const [nuevaAusenciaInicio, setNuevaAusenciaInicio] = useState('');
  const [nuevaAusenciaFin, setNuevaAusenciaFin] = useState('');
  const [nuevoMotivoAusencia, setNuevoMotivoAusencia] = useState('');
  const [guardandoAusencia, setGuardandoAusencia] = useState(false);

  // Alta nuevo profesional
  const [nombre, setNombre] = useState('');
  const [especialidadOrCargo, setEspecialidadOrCargo] = useState('Odontología General');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [password, setPassword] = useState('');
  const [clinicaId, setClinicaId] = useState<string>('');

  // Edición (lápiz)
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editEspecialidad, setEditEspecialidad] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRol, setEditRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [editPassword, setEditPassword] = useState('');

  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargarCuentas = useCallback(async () => {
    const data = await api<{ ok: boolean; usuarios?: CuentaUI[] }>('/api/usuarios');
    if (data.ok && data.usuarios) {
      setCuentas(data.usuarios);
    }
  }, []);

  const cargarAusencias = useCallback(async () => {
    const data = await api<{ ok: boolean; ausencias?: AusenciaUI[] }>('/api/ausencias');
    if (data.ok && Array.isArray(data.ausencias)) {
      setAusencias(data.ausencias);
    }
  }, []);

  useEffect(() => {
    void cargarCuentas();
    void cargarAusencias();
  }, [cargarCuentas, cargarAusencias]);

  useEffect(() => {
    if (clinicas.length > 0) {
      setClinicaId((prev) => (prev && clinicas.some((c) => c.id === prev) ? prev : clinicas[0].id));
    }
  }, [clinicas]);

  async function handleAltaProfesional(e: React.FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (!nombre.trim()) {
      setMensaje('Introduce el nombre del profesional para darlo de alta.');
      return;
    }
    if (password.trim() && password.trim().length < 6) {
      setMensaje('La contraseña inicial debe tener al menos 6 caracteres (o déjala vacía para asignarla después).');
      return;
    }

    const data = await api<{ ok: boolean; error?: string; usuario?: CuentaUI }>(
      '/api/usuarios',
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          especialidadOrCargo: especialidadOrCargo.trim(),
          telefono: telefono.trim(),
          email: email.trim(),
          rol,
          password: password.trim(),
          clinicasPermitidas:
            rol === 'GESTOR'
              ? clinicas.map((c) => c.id)
              : clinicaId
                ? [clinicaId]
                : [],
          seccionesPermitidas:
            rol === 'GESTOR'
              ? SECCIONES_DISPONIBLES.map((s) => s.id)
              : ['agenda', 'pacientes'],
        }),
      }
    );

    if (!data.ok) {
      setMensaje(data.error || 'No se pudo dar de alta el profesional.');
      return;
    }

    setNombre('');
    setTelefono('');
    setEmail('');
    setPassword('');
    setMensaje(
      data.usuario?.tienePassword
        ? `Profesional «${data.usuario?.nombre || nombre.trim()}» dado de alta.`
        : `Profesional «${data.usuario?.nombre || nombre.trim()}» dado de alta SIN contraseña: asígnasela desde Editar cuando quieras.`
    );
    await cargarCuentas();
  }

  function iniciarEdicion(cta: CuentaUI) {
    setEditandoId(cta.id);
    setEditNombre(cta.nombre || '');
    setEditEspecialidad(cta.especialidadOrCargo || '');
    setEditTelefono(cta.telefono || '');
    setEditEmail(cta.email || '');
    setEditRol(cta.rol);
    setEditPassword('');
    setMensaje(null);
  }

  function cancelarEdicion() {
    setEditandoId(null);
  }

  async function guardarEdicion(id: string) {
    if (!editNombre.trim()) {
      setMensaje('El nombre del profesional no puede estar vacío.');
      return;
    }

    const data = await api<{ ok: boolean; error?: string }>('/api/usuarios', {
      method: 'PATCH',
      body: JSON.stringify({
        id,
        nombre: editNombre.trim(),
        especialidadOrCargo: editEspecialidad.trim(),
        telefono: editTelefono.trim(),
        email: editEmail.trim(),
        rol: editRol,
        ...(editPassword.trim() ? { password: editPassword.trim() } : {}),
      }),
    });

    if (!data.ok) {
      setMensaje(data.error || 'No se pudieron guardar los cambios.');
      return;
    }
    setEditandoId(null);
    setMensaje('Datos del profesional actualizados.');
    await cargarCuentas();
  }

  async function handleEliminarProfesional(id: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/usuarios?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo desactivar la cuenta.');
      return;
    }
    if (editandoId === id) setEditandoId(null);
    await cargarCuentas();
  }

  async function handleReactivarProfesional(id: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string }>('/api/usuarios', {
      method: 'PATCH',
      body: JSON.stringify({ id, activo: true }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo reactivar la cuenta.');
      return;
    }
    if (editandoId === id) setEditandoId(null);
    await cargarCuentas();
  }

  async function handleBorrarCuentaDefinitivo(id: string, nombre: string) {
    setMensaje(null);
    const confirmado = window.confirm(
      `¿Eliminar definitivamente la cuenta «${nombre}»?\n\nDejará de aparecer en este listado y en la pantalla de acceso. Su rastro de auditoría se conserva. Esta acción NO se puede deshacer.`
    );
    if (!confirmado) return;
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/usuarios?id=${encodeURIComponent(id)}&modo=borrar`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo eliminar la cuenta.');
      return;
    }
    if (editandoId === id) setEditandoId(null);
    setMensaje(`Cuenta «${nombre}» eliminada definitivamente.`);
    await cargarCuentas();
  }

  async function toggleClinica(cuentaId: string, cliId: string) {
    const cta = cuentas.find((c) => c.id === cuentaId);
    if (!cta) return;
    const actuales = Array.isArray(cta.clinicasPermitidas) ? cta.clinicasPermitidas : [];
    const siguientes = actuales.includes(cliId)
      ? actuales.filter((item) => item !== cliId)
      : [...actuales, cliId];

    setCuentas((prev) =>
      prev.map((c) => (c.id === cuentaId ? { ...c, clinicasPermitidas: siguientes } : c))
    );

    const data = await api<{ ok: boolean; error?: string }>('/api/usuarios', {
      method: 'PATCH',
      body: JSON.stringify({ id: cuentaId, clinicasPermitidas: siguientes }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo actualizar la clínica.');
      await cargarCuentas();
    }
  }

  async function toggleSeccion(cuentaId: string, sec: SeccionIndice) {
    const cta = cuentas.find((c) => c.id === cuentaId);
    if (!cta) return;
    const actuales = Array.isArray(cta.seccionesPermitidas) ? cta.seccionesPermitidas : [];
    const siguientes = actuales.includes(sec)
      ? actuales.filter((item) => item !== sec)
      : [...actuales, sec];

    setCuentas((prev) =>
      prev.map((c) => (c.id === cuentaId ? { ...c, seccionesPermitidas: siguientes } : c))
    );

    const data = await api<{ ok: boolean; error?: string }>('/api/usuarios', {
      method: 'PATCH',
      body: JSON.stringify({ id: cuentaId, seccionesPermitidas: siguientes }),
    });
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo actualizar la sección.');
      await cargarCuentas();
    }
  }

  function ausenciasDe(usuarioId: string): AusenciaUI[] {
    return ausencias.filter((a) => a.usuarioId === usuarioId);
  }

  /** Ausencia vigente hoy (para la pastilla AUSENTE de la tarjeta). */
  function ausenciaVigente(usuarioId: string): AusenciaUI | undefined {
    const hoy = fechaHoyISO();
    return ausenciasDe(usuarioId).find(
      (a) => a.estado === 'APROBADA' && a.fechaInicio <= hoy && a.fechaFin >= hoy
    );
  }

  async function anadirAusencia(usuarioId: string) {
    setMensaje(null);
    if (!nuevaAusenciaInicio || !nuevaAusenciaFin) {
      setMensaje('Indica la fecha de inicio y de fin de la ausencia.');
      return;
    }
    if (nuevaAusenciaFin < nuevaAusenciaInicio) {
      setMensaje('La fecha de fin no puede ser anterior a la de inicio.');
      return;
    }
    setGuardandoAusencia(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>('/api/ausencias', {
        method: 'POST',
        body: JSON.stringify({
          usuarioId,
          tipo: nuevoTipoAusencia,
          fechaInicio: nuevaAusenciaInicio,
          fechaFin: nuevaAusenciaFin,
          motivo: nuevoMotivoAusencia.trim(),
        }),
      });
      if (!data.ok) {
        setMensaje(data.error || 'No se pudo registrar la ausencia.');
        return;
      }
      setNuevaAusenciaInicio('');
      setNuevaAusenciaFin('');
      setNuevoMotivoAusencia('');
      setMensaje('Ausencia registrada: la agenda pedirá confirmación antes de citar en esas fechas.');
      await cargarAusencias();
    } finally {
      setGuardandoAusencia(false);
    }
  }

  async function eliminarAusencia(id: string) {
    setMensaje(null);
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/ausencias?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!data.ok) {
      setMensaje(data.error || 'No se pudo eliminar la ausencia.');
      return;
    }
    setMensaje('Ausencia eliminada.');
    await cargarAusencias();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
      {/* Pestañas de la sección Profesionales */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        {[
          { id: 'equipo', titulo: 'Equipo y cuentas' },
          { id: 'calendario', titulo: 'Calendario de vacaciones' },
        ].map((tab) => {
          const activa = subseccion === (tab.id as 'equipo' | 'calendario');
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubseccion(tab.id as 'equipo' | 'calendario')}
              style={{
                padding: '9px 16px',
                borderRadius: '999px',
                border: activa
                  ? tab.id === 'calendario'
                    ? '2px solid #b45309'
                    : '2px solid #0e848d'
                  : '1px solid #cbd5e1',
                backgroundColor: activa
                  ? tab.id === 'calendario'
                    ? '#fffbeb'
                    : '#eef7f9'
                  : '#ffffff',
                color: activa ? (tab.id === 'calendario' ? '#b45309' : '#0e848d') : '#475569',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {tab.id === 'calendario' ? '🗓 ' : '👥 '}
              {tab.titulo}
            </button>
          );
        })}
        <div style={{ fontSize: '11px', color: '#64748b' }}>
          {subseccion === 'calendario'
            ? 'Vacaciones de todo el equipo de un vistazo: pinta días a clic o arrastrando.'
            : 'Altas, permisos, clínicas y ausencias por profesional.'}
        </div>
      </div>

      {subseccion === 'calendario' ? (
        <CalendarioVacacionesEquipo
          profesionales={cuentas.map((c) => ({ id: c.id, nombre: c.nombre, activo: c.activo }))}
        />
      ) : (
        <>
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
          PROFESIONALES · CUENTAS Y ALTA DE EQUIPO
        </div>
        <h2 style={{ margin: '4px 0 12px', fontSize: '17px', color: '#0f172a' }}>
          Dar de alta nuevo profesional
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
          onSubmit={handleAltaProfesional}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre y apellidos *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Especialidad o cargo"
            value={especialidadOrCargo}
            onChange={(e) => setEspecialidadOrCargo(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Teléfono de contacto"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={inputStyle}
            title="Teléfono para poder localizar al profesional si hiciera falta"
          />
          <input
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={inputStyle}
            title="Correo de contacto del profesional; si se deja vacío se genera uno interno"
          />
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value as 'GESTOR' | 'PROFESIONAL')}
            style={inputStyle}
          >
            <option value="PROFESIONAL">Profesional</option>
            <option value="GESTOR">Gestor</option>
          </select>
          <select
            value={clinicaId}
            onChange={(e) => setClinicaId(e.target.value)}
            style={inputStyle}
          >
            {clinicas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          <input
            type="password"
            placeholder="Contraseña inicial (opcional)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={inputStyle}
          />
          <div style={{ fontSize: '12px', color: '#5b6b73', marginTop: '-6px' }}>
            Puedes dejarla vacía: la cuenta aparecerá en el listado del login,
            pero no podrá entrar hasta que le asignes una contraseña desde
            Editar.
          </div>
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
            + Alta profesional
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
          Profesionales dados de alta ({cuentas.length})
        </h3>
        <div style={{ fontSize: '12px', color: '#5b6b73' }}>
          Las vacaciones y ausencias se gestionan dentro de cada profesional
          (botón «Vacaciones» de su tarjeta) o a golpe de clic en la pestaña
          «Calendario de vacaciones». Mientras duren, la agenda pedirá
          confirmación antes de permitir citarle.
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '12px',
          }}
        >
          {cuentas.map((cta) => {
            const clis = Array.isArray(cta.clinicasPermitidas) ? cta.clinicasPermitidas : [];
            const secs = Array.isArray(cta.seccionesPermitidas) ? cta.seccionesPermitidas : [];
            const estaEditando = editandoId === cta.id;
            const vigente = ausenciaVigente(cta.id);
            const abiertas = ausenciaAbiertaId === cta.id;
            const susAusencias = ausenciasDe(cta.id);

            return (
              <div
                key={cta.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  opacity: cta.activo ? 1 : 0.55,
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
                  <div>
                    <strong style={{ fontSize: '14px', color: '#0f172a' }}>{cta.nombre}</strong>{' '}
                    <span style={{ fontSize: '12px', color: '#475569' }}>
                      · {cta.rol === 'GESTOR' ? 'Gestor' : cta.especialidadOrCargo}
                    </span>
                    {!cta.activo && (
                      <span
                        style={{
                          marginLeft: '6px',
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#b91c1c',
                          backgroundColor: '#fef2f2',
                          border: '1px solid #fecaca',
                          padding: '1px 6px',
                          borderRadius: '999px',
                        }}
                      >
                        INACTIVA
                      </span>
                    )}
                    {vigente && (
                      <span
                        title={`${vigente.tipoEtiqueta} del ${vigente.fechaInicio} al ${vigente.fechaFin}`}
                        style={{
                          marginLeft: '6px',
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#b45309',
                          backgroundColor: '#fffbeb',
                          border: '1px solid #fde68a',
                          padding: '1px 6px',
                          borderRadius: '999px',
                        }}
                      >
                        {vigente.tipoEtiqueta.toUpperCase()} HASTA {vigente.fechaFin}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setAusenciaAbiertaId((prev) => (prev === cta.id ? null : cta.id))
                      }
                      title="Vacaciones y ausencias"
                      aria-label={`Vacaciones de ${cta.nombre}`}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '6px',
                        border: abiertas
                          ? '1.5px solid #b45309'
                          : vigente
                            ? '1.5px solid #fde68a'
                            : '1px solid #cbd5e1',
                        backgroundColor: abiertas
                          ? '#fffbeb'
                          : vigente
                            ? '#fffbeb'
                            : '#ffffff',
                        color: abiertas || vigente ? '#b45309' : '#0f172a',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Vacaciones
                      {susAusencias.filter((a) => a.fechaFin >= fechaHoyISO()).length > 0
                        ? ` (${susAusencias.filter((a) => a.fechaFin >= fechaHoyISO()).length})`
                        : ''}
                    </button>

                    <button
                      type="button"
                      onClick={() => (estaEditando ? cancelarEdicion() : iniciarEdicion(cta))}
                      title="Editar profesional"
                      aria-label={`Editar ${cta.nombre}`}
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

                    {cta.activo && (
                      <button
                        type="button"
                        onClick={() => void handleEliminarProfesional(cta.id)}
                        title="Desactivar cuenta"
                        aria-label={`Desactivar ${cta.nombre}`}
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
                    {!cta.activo && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleReactivarProfesional(cta.id)}
                          title="Reactivar cuenta"
                          aria-label={`Reactivar ${cta.nombre}`}
                          style={{
                            padding: '3px 7px',
                            borderRadius: '6px',
                            border: '1px solid #bbf7d0',
                            backgroundColor: '#f0fdf4',
                            color: '#15803d',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          ↺
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBorrarCuentaDefinitivo(cta.id, cta.nombre)}
                          title="Eliminar cuenta definitivamente"
                          aria-label={`Eliminar ${cta.nombre}`}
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
                          Borrar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {estaEditando && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '8px',
                      borderRadius: '8px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <input
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      placeholder="Nombre y apellidos"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <input
                      value={editEspecialidad}
                      onChange={(e) => setEditEspecialidad(e.target.value)}
                      placeholder="Especialidad o cargo"
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <input
                        value={editTelefono}
                        onChange={(e) => setEditTelefono(e.target.value)}
                        placeholder="Teléfono de contacto"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="Email (correo de acceso)"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <select
                        value={editRol}
                        onChange={(e) => setEditRol(e.target.value as 'GESTOR' | 'PROFESIONAL')}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      >
                        <option value="PROFESIONAL">Profesional</option>
                        <option value="GESTOR">Gestor</option>
                      </select>
                      <input
                        type="password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Nueva contraseña (opcional)"
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => void guardarEdicion(cta.id)}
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
                )}

                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {cta.telefono ? <>Tel: {cta.telefono} · </> : null}
                  Acceso: {cta.email} · {cta.tienePassword ? 'contraseña asignada' : 'sin contraseña'}
                </div>

                <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                  Clínicas:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {clinicas.map((c) => {
                    const marcada = clis.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => void toggleClinica(cta.id, c.id)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: marcada ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
                          backgroundColor: marcada ? '#eef7f9' : '#ffffff',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {c.nombre}
                      </button>
                    );
                  })}
                </div>

                {cta.rol === 'GESTOR' ? (
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#0e848d',
                      backgroundColor: '#eef7f9',
                      border: '1px solid #b6dce3',
                      padding: '4px 8px',
                      borderRadius: '6px',
                    }}
                  >
                    Rol gestor: acceso siempre a TODAS las secciones de la app — no
                    depende de estos botones.
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                      Secciones:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {SECCIONES_DISPONIBLES.map((s) => {
                        const activa = secs.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => void toggleSeccion(cta.id, s.id)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: activa ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                              backgroundColor: activa ? '#e0f2fe' : '#ffffff',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {s.titulo}
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>
                      Los cambios se aplican al instante: la app del profesional los
                      refleja al recargar la página, sin cerrar sesión.
                    </div>
                  </>
                )}

                {abiertas && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '10px',
                      borderRadius: '8px',
                      backgroundColor: '#fffdf5',
                      border: '1.5px solid #fde68a',
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#b45309', letterSpacing: '0.8px' }}>
                      VACACIONES Y AUSENCIAS · {cta.nombre.toUpperCase()}
                    </div>
                    <div style={{ fontSize: '11px', color: '#5b6b73' }}>
                      Se registran como aprobadas: mientras duren, la agenda
                      pedirá confirmación antes de permitir citarle.
                    </div>

                    {susAusencias.length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        Sin ausencias registradas.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {susAusencias.map((a) => {
                          const meta = TIPOS_AUSENCIA.find((t) => t.id === a.tipo);
                          return (
                            <div
                              key={a.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '5px 8px',
                                borderRadius: '6px',
                                border: `1px solid ${meta?.borde || '#fde68a'}`,
                                backgroundColor: meta?.bg || '#fffbeb',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '9px',
                                  fontWeight: 800,
                                  padding: '1px 6px',
                                  borderRadius: '999px',
                                  color: '#ffffff',
                                  backgroundColor: meta?.color || '#b45309',
                                  letterSpacing: '0.5px',
                                }}
                              >
                                {a.tipoEtiqueta.toUpperCase()}
                              </span>
                              <span style={{ fontSize: '12px', fontWeight: 700, color: '#1f2937' }}>
                                {formatearFechaCorta(a.fechaInicio)} → {formatearFechaCorta(a.fechaFin)}
                              </span>
                              {a.motivo && (
                                <span style={{ fontSize: '11px', color: '#64748b' }}>· {a.motivo}</span>
                              )}
                              <button
                                type="button"
                                onClick={() => void eliminarAusencia(a.id)}
                                title="Eliminar ausencia"
                                aria-label={`Eliminar ausencia de ${cta.nombre}`}
                                style={{
                                  marginLeft: 'auto',
                                  padding: '2px 7px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecaca',
                                  backgroundColor: '#ffffff',
                                  color: '#b91c1c',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                }}
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                        gap: '6px',
                      }}
                    >
                      <select
                        aria-label="Tipo de ausencia"
                        value={nuevoTipoAusencia}
                        onChange={(e) => setNuevoTipoAusencia(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      >
                        {TIPOS_AUSENCIA.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.etiqueta}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        aria-label="Inicio de la ausencia"
                        value={nuevaAusenciaInicio}
                        onChange={(e) => setNuevaAusenciaInicio(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        type="date"
                        aria-label="Fin de la ausencia"
                        value={nuevaAusenciaFin}
                        onChange={(e) => setNuevaAusenciaFin(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <input
                        placeholder="Motivo (opcional)"
                        value={nuevoMotivoAusencia}
                        onChange={(e) => setNuevoMotivoAusencia(e.target.value)}
                        maxLength={200}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                      />
                      <button
                        type="button"
                        disabled={guardandoAusencia}
                        onClick={() => void anadirAusencia(cta.id)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#b45309',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: guardandoAusencia ? 'wait' : 'pointer',
                        }}
                      >
                        {guardandoAusencia ? 'Guardando...' : '+ Añadir ausencia'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export default SeccionProfesionalesGestor;
