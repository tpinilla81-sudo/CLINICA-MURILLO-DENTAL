"use client";

import React, { useEffect, useState, useCallback } from "react";

interface PresupuestoItem {
  id: string;
  codigo: string;
  estado: string;
  totalBruto: string | number;
  descuentoImporte: string | number;
  totalFinal: string | number;
  lineasPendientesTraspaso?: number;
  paciente: {
    id: string;
    nombre: string;
    apellidos: string;
    numHistoria?: string | null;
  };
  resumen: {
    totalFinal: number;
    totalCobrado: number;
    saldoPendiente: number;
  };
}

const ESTADOS_PRESUPUESTO = [
  "BORRADOR",
  "PRESENTADO",
  "ACEPTADO",
  "EN_CURSO",
  "COMPLETADO",
  "RECHAZADO",
];

const MEDIOS_PAGO = ["EFECTIVO", "TARJETA", "TRANSFERENCIA", "FINANCIACION", "BIZUM"];

interface LineaNueva {
  concepto: string;
  piezaDental: string;
  cantidad: number;
  precioUnitario: number;
}

interface PrestacionCatalogoOpcion {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  precio: number;
}

export default function PresupuestosPage() {
  const [presupuestos, setPresupuestos] = useState<PresupuestoItem[]>([]);
  const [estadoFiltro, setEstadoFiltro] = useState("ALL");
  const [aviso, setAviso] = useState<string | null>(null);

  // Nuevo presupuesto: líneas desde el catálogo o libres
  const [pacienteId, setPacienteId] = useState("");
  const [pacientesOpciones, setPacientesOpciones] = useState<{ id: string; label: string }[]>([]);
  const [codigo, setCodigo] = useState("");
  const [lineas, setLineas] = useState<LineaNueva[]>([]);
  const [prestacionElegida, setPrestacionElegida] = useState("");
  const [catalogoOpciones, setCatalogoOpciones] = useState<PrestacionCatalogoOpcion[]>([]);
  const [descuento, setDescuento] = useState(0);

  // Cobro rápido
  const [presupuestoCobroId, setPresupuestoCobroId] = useState("");
  const [importeCobro, setImporteCobro] = useState(50);
  const [medioPago, setMedioPago] = useState("TARJETA");

  const cargarPresupuestos = useCallback(async () => {
    const params = new URLSearchParams();
    if (estadoFiltro !== "ALL") params.set("estado", estadoFiltro);

    const res = await fetch(`/api/presupuestos?${params.toString()}`);
    const data = await res.json();
    if (data.ok) {
      setPresupuestos(data.presupuestos);
      if (data.presupuestos.length > 0 && !presupuestoCobroId) {
        setPresupuestoCobroId(data.presupuestos[0].id);
      }
    }
  }, [estadoFiltro, presupuestoCobroId]);

  const cargarPacientes = useCallback(async () => {
    const res = await fetch("/api/pacientes");
    const data = await res.json();
    if (data.ok && Array.isArray(data.pacientes)) {
      const opciones = data.pacientes.map(
        (p: { id: string; nombre: string; apellidos: string }) => ({
          id: p.id,
          label: `${p.nombre} ${p.apellidos}`,
        })
      );
      setPacientesOpciones(opciones);
      if (!pacienteId && opciones.length > 0) setPacienteId(opciones[0].id);
    }
  }, [pacienteId]);

  useEffect(() => {
    cargarPresupuestos();
  }, [cargarPresupuestos]);

  useEffect(() => {
    cargarPacientes();
  }, [cargarPacientes]);

  // Catálogo de prestaciones: alimenta las líneas del presupuesto.
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/catalogo?activos=1", { cache: "no-store" });
        const data = await res.json();
        if (data.ok && Array.isArray(data.prestaciones)) {
          setCatalogoOpciones(data.prestaciones);
        }
      } catch {
        /* sin catálogo: las líneas libres siguen funcionando */
      }
    })();
  }, []);

  function anadirLineaDelCatalogo() {
    const prestacion = catalogoOpciones.find((p) => p.id === prestacionElegida);
    if (!prestacion) return;
    setLineas((prev) => [
      ...prev,
      { concepto: prestacion.nombre, piezaDental: "", cantidad: 1, precioUnitario: prestacion.precio },
    ]);
    setPrestacionElegida("");
  }

  function anadirLineaLibre() {
    setLineas((prev) => [...prev, { concepto: "", piezaDental: "", cantidad: 1, precioUnitario: 0 }]);
  }

  function editarLinea(indice: number, cambios: Partial<LineaNueva>) {
    setLineas((prev) => prev.map((l, i) => (i === indice ? { ...l, ...cambios } : l)));
  }

  async function onCrearPresupuesto(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);

    if (lineas.length === 0) {
      setAviso("Añade al menos una línea al presupuesto (del catálogo o libre).");
      return;
    }
    if (lineas.some((l) => !l.concepto.trim())) {
      setAviso("Todas las líneas necesitan concepto.");
      return;
    }

    const res = await fetch("/api/presupuestos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codigo: codigo.trim() || undefined,
        pacienteId,
        descuentoImporte: descuento,
        lineas: lineas.map((l) => ({
          fase: 1,
          concepto: l.concepto,
          piezaDental: l.piezaDental ? Number(l.piezaDental) : null,
          cantidad: l.cantidad,
          precioUnitario: l.precioUnitario,
        })),
      }),
    });

    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso(`Presupuesto ${data.presupuesto.codigo} creado.`);
      setCodigo("");
      setLineas([]);
      await cargarPresupuestos();
    } else {
      setAviso(data.error || "Error al crear presupuesto.");
    }
  }

  async function onRegistrarCobro(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const seleccionado = presupuestos.find((p) => p.id === presupuestoCobroId);
    if (!seleccionado) return;

    const res = await fetch("/api/cobros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pacienteId: seleccionado.paciente.id,
        presupuestoId: seleccionado.id,
        importe: importeCobro,
        medioPago,
        esAnticipo: false,
      }),
    });

    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso(`Cobro de ${importeCobro.toFixed(2)} € registrado en ${seleccionado.codigo}.`);
      await cargarPresupuestos();
    } else {
      setAviso(data.error || "Error al registrar cobro.");
    }
  }

  // Aceptación de presupuesto (Pilar 03 → Pilar 01): solo un presupuesto
  // aceptado se puede traspasar a la agenda planificada.
  async function onAceptarPresupuesto(presupuesto: PresupuestoItem) {
    setAviso(null);
    const res = await fetch("/api/presupuestos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: presupuesto.id, estado: "ACEPTADO" }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso(`${presupuesto.codigo} marcado como ACEPTADO. Ya puedes traspasarlo a la agenda.`);
      await cargarPresupuestos();
    } else {
      setAviso(data.error || "No se pudo aceptar el presupuesto.");
    }
  }

  // Traspaso de presupuesto aceptado a la agenda planificada:
  // [Presupuesto] → [Traspasado/Orden] → [AGENDA PLANIFICADA]
  async function onTraspasarAgenda(presupuesto: PresupuestoItem) {
    setAviso(null);
    const res = await fetch(`/api/presupuestos/${presupuesto.id}/traspasar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      const citas = (data.citas || []) as { fechaHoraInicio: string; motivo: string }[];
      const cuando = citas[0]
        ? new Date(citas[0].fechaHoraInicio).toLocaleString("es-ES", {
            dateStyle: "medium",
            timeStyle: "short",
          })
        : "";
      setAviso(
        `${presupuesto.codigo}: ${citas.length} cita(s) planificada(s) en agenda${
          cuando ? `, desde ${ cuando}` : ""
        }. Revisa la agenda para asignar gabinete y profesional.`
      );
      await cargarPresupuestos();
    } else {
      setAviso(data.error || "No se pudo traspasar el presupuesto a la agenda.");
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <header className="border-b border-slate-300 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          Presupuestos y Finanzas Clínicas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Elaboración de presupuestos, control de cobros parciales y saldos pendientes.
          Los presupuestos aceptados se traspasan a la agenda planificada y terminan en facturación.
        </p>
      </header>

      {aviso && (
        <div className="border border-slate-800 bg-slate-100 p-3 text-sm font-medium text-slate-900">
          {aviso}
        </div>
      )}

      {/* NUEVO PRESUPUESTO (líneas desde el catálogo o libres) */}
      <section className="border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Nuevo Presupuesto</h2>
        <form onSubmit={onCrearPresupuesto} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Código (vacío = automático)</label>
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="PRES-2026-0001"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Paciente</label>
            <select
              value={pacienteId}
              onChange={(e) => setPacienteId(e.target.value)}
              required
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            >
              {pacientesOpciones.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Descuento (€)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={descuento}
              onChange={(e) => setDescuento(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div className="flex items-end sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Guardar Presupuesto
            </button>
          </div>

          {/* Líneas del presupuesto: catálogo + libres */}
          <div className="sm:col-span-2 lg:col-span-4">
            <div className="mb-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <span className="text-xs font-bold uppercase text-slate-700">Líneas</span>
              <select
                value={prestacionElegida}
                onChange={(e) => setPrestacionElegida(e.target.value)}
                className="min-w-[260px] flex-1 border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="">Añadir prestación del catálogo…</option>
                {catalogoOpciones.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} · {p.nombre} — {p.precio.toFixed(2)} €
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={anadirLineaDelCatalogo}
                disabled={!prestacionElegida}
                className="border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100 disabled:opacity-40"
              >
                + Del catálogo
              </button>
              <button
                type="button"
                onClick={anadirLineaLibre}
                className="border border-slate-500 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                + Línea libre
              </button>
            </div>

            {lineas.length === 0 && (
              <p className="py-2 text-sm text-slate-500">
                Sin líneas todavía: elige tratamientos del catálogo (concepto y precio automáticos) o
                añade líneas libres.
              </p>
            )}

            {lineas.map((l, indice) => (
              <div
                key={indice}
                className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-[3fr_70px_80px_110px_44px]"
              >
                <input
                  type="text"
                  required
                  value={l.concepto}
                  onChange={(e) => editarLinea(indice, { concepto: e.target.value })}
                  placeholder="Concepto del tratamiento"
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  value={l.piezaDental}
                  onChange={(e) => editarLinea(indice, { piezaDental: e.target.value })}
                  placeholder="Pieza"
                  title="Pieza dental (opcional)"
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  value={l.cantidad}
                  onChange={(e) => editarLinea(indice, { cantidad: Number(e.target.value) || 1 })}
                  title="Cantidad"
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={l.precioUnitario}
                  onChange={(e) => editarLinea(indice, { precioUnitario: Number(e.target.value) || 0 })}
                  placeholder="€/ud"
                  className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setLineas((prev) => prev.filter((_, i) => i !== indice))}
                  title="Quitar línea"
                  className="border border-red-400 bg-red-50 px-2 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
                >
                  ✕
                </button>
              </div>
            ))}

            {lineas.length > 0 && (
              <p className="mt-1 text-right text-sm font-bold text-slate-800">
                Total líneas:{" "}
                {lineas
                  .reduce((acc, l) => acc + l.cantidad * l.precioUnitario, 0)
                  .toFixed(2)}{" "}
                €
                {descuento > 0 && (
                  <span className="ml-2 font-medium text-slate-600">
                    (−{descuento.toFixed(2)} € descuento)
                  </span>
                )}
              </p>
            )}
          </div>
        </form>
      </section>

      {/* REGISTRO RÁPIDO DE COBRO */}
      <section className="border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Registrar Cobro / Pago Parcial</h2>
        <form onSubmit={onRegistrarCobro} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Presupuesto</label>
            <select
              value={presupuestoCobroId}
              onChange={(e) => setPresupuestoCobroId(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            >
              {presupuestos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigo} — {p.paciente.nombre} {p.paciente.apellidos}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Importe cobrado (€)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={importeCobro}
              onChange={(e) => setImporteCobro(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Medio de pago</label>
            <select
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            >
              {MEDIOS_PAGO.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Registrar Cobro
            </button>
          </div>
        </form>
      </section>

      {/* FILTRO Y TABLA CON REJILLA VISIBLE */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-300 bg-slate-50 p-3">
          <span className="text-xs font-bold uppercase text-slate-800">Listado de Presupuestos y Saldos</span>
          <select
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value)}
            className="border border-slate-400 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS_PRESUPUESTO.map((est) => (
              <option key={est} value={est}>
                {est}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2.5">Código</th>
                <th className="border border-slate-700 px-3 py-2.5">Paciente</th>
                <th className="border border-slate-700 px-3 py-2.5">Estado</th>
                <th className="border border-slate-700 px-3 py-2.5">Total (€)</th>
                <th className="border border-slate-700 px-3 py-2.5">Cobrado (€)</th>
                <th className="border border-slate-700 px-3 py-2.5">Pendiente (€)</th>
                <th className="border border-slate-700 px-3 py-2.5">Agenda</th>
              </tr>
            </thead>
            <tbody>
              {presupuestos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-300 px-4 py-6 text-center text-slate-600">
                    No hay presupuestos registrados.
                  </td>
                </tr>
              ) : (
                presupuestos.map((p) => {
                  const pendientes = p.lineasPendientesTraspaso ?? 0;
                  const traspasable =
                    (p.estado === "ACEPTADO" || (p.estado === "EN_CURSO" && pendientes > 0));
                  return (
                  <tr key={p.id} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-300 px-3 py-2.5 font-bold">{p.codigo}</td>
                    <td className="border border-slate-300 px-3 py-2.5">
                      {p.paciente.nombre} {p.paciente.apellidos}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-xs font-semibold">{p.estado}</td>
                    <td className="border border-slate-300 px-3 py-2.5 font-medium">
                      {p.resumen.totalFinal.toFixed(2)} €
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 text-emerald-900 font-medium">
                      {p.resumen.totalCobrado.toFixed(2)} €
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 font-bold text-slate-900">
                      {p.resumen.saldoPendiente.toFixed(2)} €
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5">
                      {traspasable ? (
                        <button
                          type="button"
                          onClick={() => onTraspasarAgenda(p)}
                          className="border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
                          title="Crea las citas planificadas de las líneas pendientes"
                        >
                          Traspasar a agenda{pendientes > 0 ? ` (${pendientes})` : ""}
                        </button>
                      ) : p.estado === "BORRADOR" || p.estado === "PRESENTADO" || p.estado === "RECHAZADO" ? (
                        <button
                          type="button"
                          onClick={() => onAceptarPresupuesto(p)}
                          className="border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                          title="Marca el presupuesto como aceptado por el paciente"
                        >
                          Aceptar
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {p.estado === "EN_CURSO" || p.estado === "COMPLETADO" ? "Traspasado" : "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
