"use client";

import React, { useEffect, useState, useCallback } from "react";

interface PresupuestoItem {
  id: string;
  codigo: string;
  estado: string;
  totalBruto: string | number;
  descuentoImporte: string | number;
  totalFinal: string | number;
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

export default function PresupuestosPage() {
  const [presupuestos, setPresupuestos] = useState<PresupuestoItem[]>([]);
  const [estadoFiltro, setEstadoFiltro] = useState("ALL");
  const [aviso, setAviso] = useState<string | null>(null);

  // Nuevo presupuesto simple (1 línea inicial editable)
  const [pacienteId, setPacienteId] = useState("");
  const [pacientesOpciones, setPacientesOpciones] = useState<{ id: string; label: string }[]>([]);
  const [codigo, setCodigo] = useState("PRES-2026-002");
  const [concepto, setConcepto] = useState("");
  const [piezaDental, setPiezaDental] = useState("");
  const [precioUnitario, setPrecioUnitario] = useState(120);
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

  async function onCrearPresupuesto(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);

    const res = await fetch("/api/presupuestos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codigo,
        pacienteId,
        descuentoImporte: descuento,
        lineas: [
          {
            fase: 1,
            concepto,
            piezaDental: piezaDental ? Number(piezaDental) : null,
            cantidad: 1,
            precioUnitario,
          },
        ],
      }),
    });

    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso(`Presupuesto ${codigo} creado.`);
      setConcepto("");
      setPiezaDental("");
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

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <header className="border-b border-slate-300 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          Presupuestos y Finanzas Clínicas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Elaboración de presupuestos, control de cobros parciales y saldos pendientes.
        </p>
      </header>

      {aviso && (
        <div className="border border-slate-800 bg-slate-100 p-3 text-sm font-medium text-slate-900">
          {aviso}
        </div>
      )}

      {/* NUEVO PRESUPUESTO */}
      <section className="border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Nuevo Presupuesto</h2>
        <form onSubmit={onCrearPresupuesto} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Código</label>
            <input
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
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
            <label className="block text-xs font-bold uppercase text-slate-700">Tratamiento / Concepto</label>
            <input
              type="text"
              required
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej. Corona cerámica"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Pieza (opcional)</label>
            <input
              type="number"
              value={piezaDental}
              onChange={(e) => setPiezaDental(e.target.value)}
              placeholder="Ej. 16"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Importe (€)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={precioUnitario}
              onChange={(e) => setPrecioUnitario(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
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

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Guardar Presupuesto
            </button>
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
              </tr>
            </thead>
            <tbody>
              {presupuestos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-slate-300 px-4 py-6 text-center text-slate-600">
                    No hay presupuestos registrados.
                  </td>
                </tr>
              ) : (
                presupuestos.map((p) => (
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
