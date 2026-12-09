'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';

/**
 * Cuentas y permisos del equipo. Interfaz idéntica; ahora cada cambio se
 * persiste en PostgreSQL (/api/usuarios) con hash scrypt y se audita.
 * La contraseña inicial pasa a ser obligatoria porque el login la verifica.
 */

type SeccionIndice = 'agenda' | 'pacientes' | 'presupuestos' | 'operativa' | 'clinicas';

const SECCIONES_DISPONIBLES: { id: SeccionIndice; titulo: string }[] = [
  { id: 'agenda', titulo: 'Agenda' },
  { id: 'pacientes', titulo: 'Pacientes' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
  { id: 'clinicas', titulo: 'Clínicas' },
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

  // Alta nuevo profesional
  const [nombre, setNombre] = useState('');
  const [especialidadOrCargo, setEspecialidadOrCargo] = useState('Odontología General');
  const [rol, setRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [password, setPassword] = useState('');
  const [clinicaId, setClinicaId] = useState<string>('');

  // Edición (lápiz)
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editEspecialidad, setEditEspecialidad] = useState('');
  const [editRol, setEditRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [editPassword, setEditPassword] = useState('');

  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargarCuentas = useCallback(async () => {
    const data = await api<{ ok: boolean; usuarios?: CuentaUI[] }>('/api/usuarios');
    if (data.ok && data.usuarios) {
      setCuentas(data.usuarios);
    }
  }, []);

  useEffect(() => {
    void cargarCuentas();
  }, [cargarCuentas]);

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
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SeccionProfesionalesGestor;
