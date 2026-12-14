"use client";

import React, { useEffect, useState, useCallback } from "react";

interface CierreItem {
  id: string;
  titulo: string;
  fechaInicio: string;
  fechaFin: string;
  bloqueaAgenda: boolean;
  pausaWhatsapp: boolean;
}

interface LabItem {
  id: string;
  laboratorioNombre: string;
  tipoTrabajo: string;
  piezaOArcada?: string | null;
  estado: string;
}

interface StockItem {
  id: string;
  referencia: string;
  nombre: string;
  categoria: string;
  cantidadActual: number;
  stockMinimo: number;
  loteActual?: string | null;
}

interface LogItem {
  id: string;
  accion: string;
  entidad: string;
  detalle?: string | null;
  createdAt: string;
}

export default function OperativaPage() {
  const [cierres, setCierres] = useState<CierreItem[]>([]);
  const [trabajosLab, setTrabajosLab] = useState<LabItem[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  const [tituloCierre, setTituloCierre] = useState("");
  const [fechaInicioCierre, setFechaInicioCierre] = useState("");
  const [fechaFinCierre, setFechaFinCierre] = useState("");
  const [bloqueaAgenda, setBloqueaAgenda] = useState(true);
  const [pausaWhatsapp, setPausaWhatsapp] = useState(true);

  const [refStock, setRefStock] = useState("");
  const [nombreStock, setNombreStock] = useState("");
  const [catStock, setCatStock] = useState("Desechable");
  const [cantStock, setCantStock] = useState(10);
  const [minStock, setMinStock] = useState(5);

  const cargarOperativa = useCallback(async () => {
    const res = await fetch("/api/operativa");
    const data = await res.json();
    if (data.ok) {
      setCierres(data.cierres || []);
      setTrabajosLab(data.trabajosLab || []);
      setStock(data.stock || []);
      setLogs(data.logs || []);
    }
  }, []);

  useEffect(() => {
    cargarOperativa();
  }, [cargarOperativa]);

  async function onCrearCierre(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const res = await fetch("/api/operativa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipoAccion: "CIERRE_EMPRESA",
        titulo: tituloCierre,
        fechaInicio: fechaInicioCierre,
        fechaFin: fechaFinCierre,
        bloqueaAgenda,
        pausaWhatsapp,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso("Cierre de empresa registrado.");
      setTituloCierre("");
      await cargarOperativa();
    } else {
      setAviso(data.error || "Error al guardar cierre.");
    }
  }

  async function onGuardarStock(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const res = await fetch("/api/operativa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipoAccion: "STOCK",
        referencia: refStock,
        nombre: nombreStock,
        categoria: catStock,
        cantidadActual: cantStock,
        stockMinimo: minStock,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso("Artículo de stock actualizado.");
      setRefStock("");
      setNombreStock("");
      await cargarOperativa();
    } else {
      setAviso(data.error || "Error al guardar stock.");
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <header className="border-b border-slate-300 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          Cierres de Empresa, Laboratorio, Stock y Auditoría
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Bloqueo de agenda y WhatsApp en cierres, control de prótesis/stock mínimo y trazabilidad.
        </p>
      </header>

      {aviso && (
        <div className="border border-slate-800 bg-slate-100 p-3 text-sm font-medium text-slate-900">
          {aviso}
        </div>
      )}

      <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Cierres de Clínica / Festivos</h2>
        <form onSubmit={onCrearCierre} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Título del cierre</label>
            <input
              type="text"
              required
              value={tituloCierre}
              onChange={(e) => setTituloCierre(e.target.value)}
              placeholder="Ej. Festivo local o Vacaciones verano"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Fecha inicio</label>
            <input
              type="date"
              required
              value={fechaInicioCierre}
              onChange={(e) => setFechaInicioCierre(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Fecha fin</label>
            <input
              type="date"
              required
              value={fechaFinCierre}
              onChange={(e) => setFechaFinCierre(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={bloqueaAgenda}
                onChange={(e) => setBloqueaAgenda(e.target.checked)}
              />
              Bloquear agenda en esas fechas
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pausaWhatsapp}
                onChange={(e) => setPausaWhatsapp(e.target.checked)}
              />
              Pausar envíos automáticos de WhatsApp
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Guardar Cierre de Empresa
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Motivo / Título</th>
                <th className="border border-slate-700 px-3 py-2">Desde</th>
                <th className="border border-slate-700 px-3 py-2">Hasta</th>
                <th className="border border-slate-700 px-3 py-2">Agenda</th>
                <th className="border border-slate-700 px-3 py-2">WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              {cierres.map((c) => (
                <tr key={c.id} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-300 px-3 py-2 font-bold">{c.titulo}</td>
                  <td className="border border-slate-300 px-3 py-2 text-xs">
                    {new Date(c.fechaInicio).toLocaleDateString("es-ES")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-xs">
                    {new Date(c.fechaFin).toLocaleDateString("es-ES")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-xs font-semibold">
                    {c.bloqueaAgenda ? "BLOQUEADA" : "LIBRE"}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-xs font-semibold">
                    {c.pausaWhatsapp ? "PAUSADO" : "ACTIVO"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Stock Crítico y Laboratorio</h2>
        <form onSubmit={onGuardarStock} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Referencia</label>
            <input
              type="text"
              required
              value={refStock}
              onChange={(e) => setRefStock(e.target.value)}
              placeholder="MAT-001"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Artículo</label>
            <input
              type="text"
              required
              value={nombreStock}
              onChange={(e) => setNombreStock(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Categoría</label>
            <input
              type="text"
              required
              value={catStock}
              onChange={(e) => setCatStock(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Cantidad</label>
            <input
              type="number"
              value={cantStock}
              onChange={(e) => setCantStock(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Mínimo</label>
            <input
              type="number"
              value={minStock}
              onChange={(e) => setMinStock(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-5">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Guardar / Actualizar Stock
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Ref.</th>
                <th className="border border-slate-700 px-3 py-2">Artículo</th>
                <th className="border border-slate-700 px-3 py-2">Actual</th>
                <th className="border border-slate-700 px-3 py-2">Mínimo</th>
                <th className="border border-slate-700 px-3 py-2">Alerta</th>
              </tr>
            </thead>
            <tbody>
              {stock.map((s) => {
                const bajo = s.cantidadActual <= s.stockMinimo;
                return (
                  <tr key={s.id} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-300 px-3 py-2 font-mono text-xs">{s.referencia}</td>
                    <td className="border border-slate-300 px-3 py-2 font-medium">{s.nombre}</td>
                    <td className="border border-slate-300 px-3 py-2 font-bold">{s.cantidadActual}</td>
                    <td className="border border-slate-300 px-3 py-2">{s.stockMinimo}</td>
                    <td className="border border-slate-300 px-3 py-2 text-xs font-bold">
                      {bajo ? "REPONER" : "OK"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Laboratorio</th>
                <th className="border border-slate-700 px-3 py-2">Trabajo</th>
                <th className="border border-slate-700 px-3 py-2">Pieza / Arcada</th>
                <th className="border border-slate-700 px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {trabajosLab.map((t) => (
                <tr key={t.id} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-300 px-3 py-2 font-bold">{t.laboratorioNombre}</td>
                  <td className="border border-slate-300 px-3 py-2">{t.tipoTrabajo}</td>
                  <td className="border border-slate-300 px-3 py-2">{t.piezaOArcada || "—"}</td>
                  <td className="border border-slate-300 px-3 py-2 text-xs font-semibold">{t.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Registro de Auditoría y Trazabilidad</h2>
        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Fecha/Hora</th>
                <th className="border border-slate-700 px-3 py-2">Acción</th>
                <th className="border border-slate-700 px-3 py-2">Entidad</th>
                <th className="border border-slate-700 px-3 py-2">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="odd:bg-white even:bg-slate-50">
                  <td className="border border-slate-300 px-3 py-2 text-xs">
                    {new Date(l.createdAt).toLocaleString("es-ES")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 font-mono text-xs font-bold">{l.accion}</td>
                  <td className="border border-slate-300 px-3 py-2 text-xs">{l.entidad}</td>
                  <td className="border border-slate-300 px-3 py-2 text-xs">{l.detalle || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
