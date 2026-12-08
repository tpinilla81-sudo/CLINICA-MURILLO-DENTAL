'use client';

import React, { useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  STORAGE_CLINICAS_KEY,
  STORAGE_CUENTAS_KEY,
  type ClinicaItem,
  type CuentaAcceso,
  type SeccionIndice,
} from '@/lib/datosClinica';

const TODAS_SECCIONES: { id: SeccionIndice; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'operativa', label: 'Operativa' },
  { id: 'clinicas', label: 'Clínicas' },
];

export function PanelGestor() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(CUENTAS_INICIALES);

  // Estados para nueva cuenta
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoRol, setNuevoRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [nuevoCargo, setNuevoCargo] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [nuevasClinicas, setNuevasClinicas] = useState<string[]>([]);
  const [nuevasSecciones, setNuevasSecciones] = useState<SeccionIndice[]>(['agenda', 'pacientes']);

  // Estados para editar cuenta con el lápiz
  const [editandoCuentaId, setEditandoCuentaId] = useState<string | null>(null);
  const [editProfNombre, setEditProfNombre] = useState('');
  const [editProfRol, setEditProfRol] = useState<'GESTOR' | 'PROFESIONAL'>('PROFESIONAL');
  const [editProfCargo, setEditProfCargo] = useState('');
  const [editProfPassword, setEditProfPassword] = useState('');
  const [editProfClinicas, setEditProfClinicas] = useState<string[]>([]);
  const [editProfSecciones, setEditProfSecciones] = useState<SeccionIndice[]>([]);

  // Estados para nueva clínica
  const [nuevaClinicaNombre, setNuevaClinicaNombre] = useState('');
  const [nuevaClinicaCiudad, setNuevaClinicaCiudad] = useState('');

  useEffect(() => {
    try {
      const savedClinicas = localStorage.getItem(STORAGE_CLINICAS_KEY);
      if (savedClinicas) {
        setClinicas(JSON.parse(savedClinicas));
      }
      const savedCuentas = localStorage.getItem(STORAGE_CUENTAS_KEY);
      if (savedCuentas) {
        setCuentas(JSON.parse(savedCuentas));
      }
    } catch {
      // Si falla localStorage, se conservan los valores iniciales
    }
  }, []);

  function guardarClinicas(next: ClinicaItem[]) {
    setClinicas(next);
    try {
      localStorage.setItem(STORAGE_CLINICAS_KEY, JSON.stringify(next));
    } catch {
      // Ignorar error de escritura
    }
  }

  function guardarCuentas(next: CuentaAcceso[]) {
    setCuentas(next);
    try {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(next));
    } catch {
      // Ignorar error de escritura
    }
  }

  function toggleItemArray<T extends string>(lista: T[], valor: T): T[] {
    return lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor];
  }

  function crearClinica(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevaClinicaNombre.trim()) return;

    const baseSlug = nuevaClinicaNombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const nueva: ClinicaItem = {
      id: baseSlug || `clinica-${Date.now()}`,
      codigo: (baseSlug.slice(0, 3) || 'CLN').toUpperCase(),
      nombre: nuevaClinicaNombre.trim(),
      ciudad: nuevaClinicaCiudad.trim() || 'Navarra',
      direccion: '',
      telefono: '',
      activa: true,
      horaInicio: 9,
      horaFin: 20,
      profesionales: [],
      despachos: [{ id: `gab-${Date.now()}`, nombre: 'Gabinete 1', tipo: 'General' }],
      integrantes: [],
    };

    guardarClinicas([...clinicas, nueva]);
    setNuevaClinicaNombre('');
    setNuevaClinicaCiudad('');
  }

  function crearCuenta(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoNombre.trim()) return;

    const seccionesGestor: SeccionIndice[] = [
      'agenda',
      'pacientes',
      'presupuestos',
      'operativa',
      'clinicas',
    ];

    const nueva: CuentaAcceso = {
      id: `prof-${Date.now()}`,
      nombre: nuevoNombre.trim(),
      rol: nuevoRol,
      especialidadOrCargo:
        nuevoCargo.trim() || (nuevoRol === 'GESTOR' ? 'Gestión Multiclínica' : 'Odontología'),
      password: nuevaPassword,
      activo: true,
      clinicasPermitidas: nuevoRol === 'GESTOR' ? [] : nuevasClinicas,
      seccionesPermitidas: nuevoRol === 'GESTOR' ? seccionesGestor : nuevasSecciones,
    };

    guardarCuentas([...cuentas, nueva]);
    setNuevoNombre('');
    setNuevoCargo('');
    setNuevaPassword('');
    setNuevasClinicas([]);
    setNuevasSecciones(['agenda', 'pacientes']);
  }

  function iniciarEdicionCuenta(cuenta: CuentaAcceso) {
    setEditandoCuentaId(cuenta.id);
    setEditProfNombre(cuenta.nombre);
    setEditProfRol(cuenta.rol);
    setEditProfCargo(cuenta.especialidadOrCargo || '');
    setEditProfPassword(cuenta.password || '');
    setEditProfClinicas(cuenta.clinicasPermitidas || []);
    setEditProfSecciones(cuenta.seccionesPermitidas || []);
  }

  function guardarEdicionCuenta(e: React.FormEvent, idCuenta: string) {
    e.preventDefault();
    if (!idCuenta || !editProfNombre.trim()) return;

    const seccionesGestor: SeccionIndice[] = [
      'agenda',
      'pacientes',
      'presupuestos',
      'operativa',
      'clinicas',
    ];

    const next: CuentaAcceso[] = cuentas.map((c) => {
      if (c.id !== idCuenta) return c;
      return {
        ...c,
        activo: typeof c.activo === 'boolean' ? c.activo : true,
        nombre: editProfNombre.trim(),
        rol: editProfRol,
        especialidadOrCargo:
          editProfCargo.trim() ||
          (editProfRol === 'GESTOR' ? 'Gestión Multiclínica' : 'Odontología'),
        password: editProfPassword,
        clinicasPermitidas: editProfRol === 'GESTOR' ? [] : editProfClinicas,
        seccionesPermitidas: editProfRol === 'GESTOR' ? seccionesGestor : editProfSecciones,
      };
    });

    guardarCuentas(next);
    setEditandoCuentaId(null);
  }

  function eliminarCuenta(idCuenta: string) {
    if (editandoCuentaId === idCuenta) {
      setEditandoCuentaId(null);
    }
    guardarCuentas(cuentas.filter((c) => c.id !== idCuenta));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Panel de Gestor</h1>
        <p className="text-sm text-slate-600">
          Gestión de clínicas, profesionales y permisos de acceso.
        </p>
      </header>

      {/* BLOQUE PROFESIONALES / CUENTAS */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Profesionales y cuentas</h2>

        <form onSubmit={crearCuenta} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            placeholder="Nombre del profesional"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="text"
            value={nuevoCargo}
            onChange={(e) => setNuevoCargo(e.target.value)}
            placeholder="Especialidad o cargo"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={nuevaPassword}
            onChange={(e) => setNuevaPassword(e.target.value)}
            placeholder="Contraseña"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={nuevoRol}
            onChange={(e) => setNuevoRol(e.target.value as 'GESTOR' | 'PROFESIONAL')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="PROFESIONAL">PROFESIONAL</option>
            <option value="GESTOR">GESTOR</option>
          </select>

          {nuevoRol === 'PROFESIONAL' && (
            <>
              <div className="md:col-span-2">
                <p className="mb-1 text-xs font-medium text-slate-600">Clínicas permitidas:</p>
                <div className="flex flex-wrap gap-2">
                  {clinicas.map((cl) => (
                    <label key={cl.id} className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={nuevasClinicas.includes(cl.id)}
                        onChange={() => setNuevasClinicas(toggleItemArray(nuevasClinicas, cl.id))}
                      />
                      {cl.nombre}
                    </label>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <p className="mb-1 text-xs font-medium text-slate-600">Secciones permitidas:</p>
                <div className="flex flex-wrap gap-2">
                  {TODAS_SECCIONES.map((sec) => (
                    <label key={sec.id} className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={nuevasSecciones.includes(sec.id)}
                        onChange={() => setNuevasSecciones(toggleItemArray(nuevasSecciones, sec.id))}
                      />
                      {sec.label}
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="md:col-span-4">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Añadir profesional
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
          {cuentas.map((c) => {
            const estaEditando = editandoCuentaId === c.id;

            return (
              <div key={c.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {c.nombre}{' '}
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {c.rol}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {c.especialidadOrCargo}
                      {c.rol === 'PROFESIONAL' && c.clinicasPermitidas.length > 0
                        ? ` · Clínicas: ${c.clinicasPermitidas.join(', ')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => iniciarEdicionCuenta(c)}
                      title="Editar profesional"
                      aria-label={`Editar ${c.nombre}`}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-sm hover:bg-slate-100"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminarCuenta(c.id)}
                      title="Eliminar profesional"
                      className="rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                {estaEditando && (
                  <form
                    onSubmit={(e) => guardarEdicionCuenta(e, c.id)}
                    className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-4"
                  >
                    <input
                      type="text"
                      value={editProfNombre}
                      onChange={(e) => setEditProfNombre(e.target.value)}
                      placeholder="Nombre"
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={editProfCargo}
                      onChange={(e) => setEditProfCargo(e.target.value)}
                      placeholder="Especialidad o cargo"
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={editProfPassword}
                      onChange={(e) => setEditProfPassword(e.target.value)}
                      placeholder="Contraseña"
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                    <select
                      value={editProfRol}
                      onChange={(e) => setEditProfRol(e.target.value as 'GESTOR' | 'PROFESIONAL')}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="PROFESIONAL">PROFESIONAL</option>
                      <option value="GESTOR">GESTOR</option>
                    </select>

                    {editProfRol === 'PROFESIONAL' && (
                      <>
                        <div className="md:col-span-2">
                          <p className="mb-1 text-xs font-medium text-slate-600">
                            Clínicas permitidas:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {clinicas.map((cl) => (
                              <label key={cl.id} className="flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={editProfClinicas.includes(cl.id)}
                                  onChange={() =>
                                    setEditProfClinicas(toggleItemArray(editProfClinicas, cl.id))
                                  }
                                />
                                {cl.nombre}
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="md:col-span-2">
                          <p className="mb-1 text-xs font-medium text-slate-600">
                            Secciones permitidas:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {TODAS_SECCIONES.map((sec) => (
                              <label key={sec.id} className="flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={editProfSecciones.includes(sec.id)}
                                  onChange={() =>
                                    setEditProfSecciones(
                                      toggleItemArray(editProfSecciones, sec.id)
                                    )
                                  }
                                />
                                {sec.label}
                              </label>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    <div className="flex items-center gap-2 md:col-span-4">
                      <button
                        type="submit"
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Guardar cambios
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoCuentaId(null)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* BLOQUE CLÍNICAS */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Clínicas</h2>

        <form onSubmit={crearClinica} className="flex flex-wrap gap-3">
          <input
            type="text"
            value={nuevaClinicaNombre}
            onChange={(e) => setNuevaClinicaNombre(e.target.value)}
            placeholder="Nombre de la clínica"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="text"
            value={nuevaClinicaCiudad}
            onChange={(e) => setNuevaClinicaCiudad(e.target.value)}
            placeholder="Ciudad"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Añadir clínica
          </button>
        </form>

        <ul className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
          {clinicas.map((cl) => (
            <li key={cl.id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-medium text-slate-900">{cl.nombre}</p>
                <p className="text-xs text-slate-500">
                  {cl.ciudad} · {cl.codigo}
                </p>
              </div>
              <span className="text-xs text-slate-400">{cl.id}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default PanelGestor;
