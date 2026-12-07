'use client';

import React, { useEffect, useState } from 'react';

interface ProfesionalBD {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicas_permitidas: string[];
  secciones_permitidas: string[];
  activo: boolean;
  tiene_password?: boolean;
}

const CLINICAS_DISPONIBLES = [
  { codigo: 'ZAZ-M157', etiqueta: 'ZAZ-M157 · Av. Madrid' },
  { codigo: 'ZAZ-C52', etiqueta: 'ZAZ-C52 · Marqués de la Cadena' },
  { codigo: 'NAV-CR2B', etiqueta: 'NAV-CR2B · Cortes' },
];

const SECCIONES_DISPONIBLES = ['Agenda', 'Pacientes', 'Presupuestos', 'Operativa'];

export function GestionProfesionalesBD() {
  const [profesionales, setProfesionales] = useState<ProfesionalBD[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado para alta nueva
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [nuevaClinica, setNuevaClinica] = useState('NAV-CR2B');
  const [nuevasSecciones, setNuevasSecciones] = useState<string[]>(['Agenda', 'Pacientes']);
  const [guardandoAlta, setGuardandoAlta] = useState(false);

  // Estado temporal de contraseñas por fila
  const [passwordsEdicion, setPasswordsEdicion] = useState<Record<string, string>>({});
  const [guardandoId, setGuardandoId] = useState<string | null>(null);

  // Filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroClinica, setFiltroClinica] = useState('TODAS');

  async function cargarProfesionales() {
    try {
      setCargando(true);
      setError(null);
      const res = await fetch('/api/profesionales', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudieron cargar los profesionales desde BD.');
        return;
      }
      setProfesionales(Array.isArray(data.profesionales) ? data.profesionales : []);
    } catch {
      setError('Error de red al cargar profesionales.');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarProfesionales();
  }, []);

  function toggleSeccionNueva(sec: string) {
    setNuevasSecciones((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  }

  async function crearProfesional(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoNombre.trim()) return;
    setGuardandoAlta(true);
    setMensaje(null);
    setError(null);

    try {
      const res = await fetch('/api/profesionales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          nombre: nuevoNombre.trim(),
          password: nuevaPassword.trim(),
          clinicas_permitidas: [nuevaClinica],
          secciones_permitidas: nuevasSecciones,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo dar de alta.');
        return;
      }
      setNuevoNombre('');
      setNuevaPassword('');
      setMensaje(`Profesional "${data.profesional.nombre}" guardado en base de datos.`);
      await cargarProfesionales();
    } catch {
      setError('Error de red al guardar el profesional.');
    } finally {
      setGuardandoAlta(false);
    }
  }

  async function actualizarProfesional(
    prof: ProfesionalBD,
    cambios: {
      clinicas_permitidas?: string[];
      secciones_permitidas?: string[];
      password?: string;
    }
  ) {
    setGuardandoId(prof.id);
    setMensaje(null);
    setError(null);

    try {
      const res = await fetch('/api/profesionales', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: prof.id,
          ...cambios,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo actualizar el profesional.');
        return;
      }

      if (cambios.password) {
        setPasswordsEdicion((prev) => ({ ...prev, [prof.id]: '' }));
        setMensaje(`Contraseña actualizada para ${prof.nombre}.`);
      } else {
        setMensaje(`Permisos actualizados para ${prof.nombre}.`);
      }

      await cargarProfesionales();
    } catch {
      setError('Error de red al actualizar.');
    } finally {
      setGuardandoId(null);
    }
  }

  function toggleClinicaFila(prof: ProfesionalBD, codigoClinica: string) {
    const actual = Array.isArray(prof.clinicas_permitidas) ? prof.clinicas_permitidas : [];
    const siguiente = actual.includes(codigoClinica)
      ? actual.filter((c) => c !== codigoClinica)
      : [...actual, codigoClinica];
    actualizarProfesional(prof, { clinicas_permitidas: siguiente });
  }

  function toggleSeccionFila(prof: ProfesionalBD, seccion: string) {
    const actual = Array.isArray(prof.secciones_permitidas) ? prof.secciones_permitidas : [];
    const siguiente = actual.includes(seccion)
      ? actual.filter((s) => s !== seccion)
      : [...actual, seccion];
    actualizarProfesional(prof, { secciones_permitidas: siguiente });
  }

  async function quitarCuenta(prof: ProfesionalBD) {
    setGuardandoId(prof.id);
    setMensaje(null);
    setError(null);
    try {
      const res = await fetch(`/api/profesionales?id=${encodeURIComponent(prof.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo desactivar la cuenta.');
        return;
      }
      setMensaje(`Cuenta desactivada para ${prof.nombre}.`);
      await cargarProfesionales();
    } catch {
      setError('Error de red al desactivar cuenta.');
    } finally {
      setGuardandoId(null);
    }
  }

  const filtrados = profesionales.filter((p) => {
    const coincideNombre = p.nombre.toLowerCase().includes(busqueda.toLowerCase().trim());
    const clinicas = Array.isArray(p.clinicas_permitidas) ? p.clinicas_permitidas : [];
    const coincideClinica = filtroClinica === 'TODAS' || clinicas.includes(filtroClinica);
    return coincideNombre && coincideClinica;
  });

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-teal-800">
            Profesionales por clínica, contraseñas y permisos del índice
          </h2>
          <p className="text-xs text-slate-500">
            Conectado a base de datos: da de alta profesionales, asigna contraseñas y marca clínicas y espacios del índice.
          </p>
        </div>
        <button
          type="button"
          onClick={cargarProfesionales}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Recargar desde BD
        </button>
      </div>

      {mensaje && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {mensaje}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      <form onSubmit={crearProfesional} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            placeholder="Nombre del profesional *"
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            required
          />
          <input
            type="password"
            placeholder="Contraseña (opcional)"
            value={nuevaPassword}
            onChange={(e) => setNuevaPassword(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <select
            value={nuevaClinica}
            onChange={(e) => setNuevaClinica(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {CLINICAS_DISPONIBLES.map((c) => (
              <option key={c.codigo} value={c.codigo}>
                {c.etiqueta}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={guardandoAlta}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {guardandoAlta ? 'Guardando...' : '+ Alta profesional y permisos'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <span className="font-medium">Permisos del índice:</span>
          {SECCIONES_DISPONIBLES.map((sec) => (
            <label key={sec} className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={nuevasSecciones.includes(sec)}
                onChange={() => toggleSeccionNueva(sec)}
              />
              {sec}
            </label>
          ))}
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap gap-3">
          <input
            type="text"
            placeholder="Buscar profesional por nombre..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="min-w-[220px] flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
          <select
            value={filtroClinica}
            onChange={(e) => setFiltroClinica(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="TODAS">Todas las clínicas</option>
            {CLINICAS_DISPONIBLES.map((c) => (
              <option key={c.codigo} value={c.codigo}>
                {c.etiqueta}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-slate-500">
          Mostrando {filtrados.length} de {profesionales.length}
        </span>
      </div>

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando profesionales de la base de datos...</p>
      ) : (
        <div className="space-y-2.5">
          {filtrados.map((prof) => {
            const clinicasProf = Array.isArray(prof.clinicas_permitidas)
              ? prof.clinicas_permitidas
              : [];
            const seccionesProf = Array.isArray(prof.secciones_permitidas)
              ? prof.secciones_permitidas
              : [];
            const passInput = passwordsEdicion[prof.id] ?? '';

            return (
              <div
                key={prof.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 lg:flex-row lg:items-center"
              >
                <div className="min-w-[170px]">
                  <div className="font-semibold text-slate-900">{prof.nombre}</div>
                  <div className="text-xs text-slate-500">
                    {prof.tiene_password ? 'Contraseña configurada' : 'Sin contraseña'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">Contraseña:</span>
                  <input
                    type="password"
                    placeholder={prof.tiene_password ? 'Nueva contraseña...' : 'Sin contraseña'}
                    value={passInput}
                    onChange={(e) =>
                      setPasswordsEdicion((prev) => ({ ...prev, [prof.id]: e.target.value }))
                    }
                    className="w-40 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!passInput.trim() || guardandoId === prof.id}
                    onClick={() => actualizarProfesional(prof, { password: passInput.trim() })}
                    className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-40"
                  >
                    Guardar clave
                  </button>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="text-slate-500">Clínicas asignadas:</div>
                  <div className="flex flex-wrap gap-3">
                    {CLINICAS_DISPONIBLES.map((c) => (
                      <label key={c.codigo} className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={clinicasProf.includes(c.codigo)}
                          disabled={guardandoId === prof.id}
                          onChange={() => toggleClinicaFila(prof, c.codigo)}
                        />
                        {c.codigo}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="text-slate-500">Espacios del índice:</div>
                  <div className="flex flex-wrap gap-3">
                    {SECCIONES_DISPONIBLES.map((sec) => (
                      <label key={sec} className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={seccionesProf.includes(sec)}
                          disabled={guardandoId === prof.id}
                          onChange={() => toggleSeccionFila(prof, sec)}
                        />
                        {sec}
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={guardandoId === prof.id}
                  onClick={() => quitarCuenta(prof)}
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  Quitar cuenta
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
