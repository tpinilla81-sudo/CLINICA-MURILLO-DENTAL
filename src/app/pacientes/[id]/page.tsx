"use client";

import React, { useEffect, useState, useCallback, use } from "react";

interface HallazgoOdonto {
  id: string;
  piezaDental: number;
  caraDental: string;
  estadoHallazgo: string;
  notas?: string | null;
  registradoAt: string;
}

interface NotaClinicaItem {
  id: string;
  titulo: string;
  evolucion: string;
  fechaRegistro: string;
  autor?: { nombre: string; apellidos: string } | null;
}

interface TetoqueItem {
  id: string;
  tipo: string;
  piezaDental?: number | null;
  descripcionSintoma: string;
  ajusteRealizado?: string | null;
  resuelto: boolean;
  fechaRegistro: string;
}

interface FichaPaciente {
  id: string;
  legacyId?: string | null;
  numHistoria?: string | null;
  nombre: string;
  apellidos: string;
  dniNie?: string | null;
  telefonoMovil: string;
  alergias?: string | null;
  antecedentesMed?: string | null;
  historialLegado?: string | null;
  registrosOdonto: HallazgoOdonto[];
  notasClinicas: NotaClinicaItem[];
  revisionesTetoque: TetoqueItem[];
}

const TIPOS_TETOQUE = [
  "AJUSTE_OCLUSION",
  "SENSIBILIDAD_POST",
  "MOLESTIA_LEVE",
  "CONTROL_PROTESIS",
  "REVISION_CIRUGIA",
];

export default function FichaPacientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [ficha, setFicha] = useState<FichaPaciente | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  // Estado nuevo hallazgo odontograma
  const [piezaDental, setPiezaDental] = useState(16);
  const [caraDental, setCaraDental] = useState("O");
  const [estadoHallazgo, setEstadoHallazgo] = useState("Obturación");
  const [notasOdonto, setNotasOdonto] = useState("");

  // Estado nuevo Tetoque
  const [tipoTetoque, setTipoTetoque] = useState("AJUSTE_OCLUSION");
  const [piezaTetoque, setPiezaTetoque] = useState<string>("16");
  const [sintomaTetoque, setSintomaTetoque] = useState("");
  const [ajusteTetoque, setAjusteTetoque] = useState("");
  const [fechaControl, setFechaControl] = useState("");

  // Estado nueva nota clínica
  const [tituloNota, setTituloNota] = useState("");
  const [evolucionNota, setEvolucionNota] = useState("");

  const cargarFicha = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch(`/api/pacientes/${id}/clinica`);
      const data = await res.json();
      if (data.ok) {
        setFicha(data.ficha);
      }
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargarFicha();
  }, [cargarFicha]);

  async function enviarAccion(payload: Record<string, unknown>, mensajeExito: string) {
    setAviso(null);
    const res = await fetch(`/api/pacientes/${id}/clinica`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso(mensajeExito);
      await cargarFicha();
    } else {
      setAviso(data.error || "No se pudo guardar el cambio.");
    }
  }

  async function onGuardarOdonto(e: React.FormEvent) {
    e.preventDefault();
    await enviarAccion(
      {
        tipoAccion: "ODONTOGRAMA",
        piezaDental,
        caraDental,
        estadoHallazgo,
        notas: notasOdonto,
      },
      "Hallazgo guardado en odontograma."
    );
    setNotasOdonto("");
  }

  async function onGuardarTetoque(e: React.FormEvent) {
    e.preventDefault();
    await enviarAccion(
      {
        tipoAccion: "TETOQUE",
        tipo: tipoTetoque,
        piezaDental: piezaTetoque ? Number(piezaTetoque) : null,
        descripcionSintoma: sintomaTetoque,
        ajusteRealizado: ajusteTetoque,
        fechaCitaControl: fechaControl || null,
        requiereSeguimientoWa: true,
      },
      "Revisión Tetoque registrada."
    );
    setSintomaTetoque("");
    setAjusteTetoque("");
    setFechaControl("");
  }

  async function onGuardarNota(e: React.FormEvent) {
    e.preventDefault();
    await enviarAccion(
      {
        tipoAccion: "NOTA_CLINICA",
        titulo: tituloNota,
        evolucion: evolucionNota,
      },
      "Nota clínica añadida al evolutivo."
    );
    setTituloNota("");
    setEvolucionNota("");
  }

  if (cargando) {
    return <main className="p-6 text-sm text-slate-700">Cargando historia clínica...</main>;
  }

  if (!ficha) {
    return <main className="p-6 text-sm text-red-800">No se encontró la ficha del paciente.</main>;
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      {/* CABECERA PACIENTE Y ALERTAS */}
      <header className="border-b border-slate-300 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {ficha.nombre} {ficha.apellidos}
            </h1>
            <p className="text-xs text-slate-600">
              HC: {ficha.numHistoria || "—"} · Tel: {ficha.telefonoMovil} · DNI: {ficha.dniNie || "—"}
              {ficha.legacyId ? ` · Ref. origen: ${ficha.legacyId}` : ""}
            </p>
          </div>
          {ficha.alergias && (
            <div className="border border-red-700 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-950">
              ALERTA ALERGIAS: {ficha.alergias}
            </div>
          )}
        </div>
        {ficha.antecedentesMed && (
          <p className="mt-2 text-xs text-slate-700">
            <strong>Antecedentes médicos:</strong> {ficha.antecedentesMed}
          </p>
        )}
        {ficha.historialLegado && (
          <p className="mt-1 border border-slate-300 bg-slate-50 p-2 text-xs text-slate-700">
            <strong>Histórico sistema anterior:</strong> {ficha.historialLegado}
          </p>
        )}
      </header>

      {aviso && (
        <div className="border border-slate-800 bg-slate-100 p-3 text-sm font-medium text-slate-900">
          {aviso}
        </div>
      )}

      {/* SECCIÓN 1: MÓDULO TETOQUE (REVISIONES / AJUSTES) */}
      <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">
          Módulo Tetoque — Revisiones y Ajustes Post-Tratamiento
        </h2>

        <form onSubmit={onGuardarTetoque} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Tipo Tetoque</label>
            <select
              value={tipoTetoque}
              onChange={(e) => setTipoTetoque(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            >
              {TIPOS_TETOQUE.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Pieza (FDI)</label>
            <input
              type="number"
              value={piezaTetoque}
              onChange={(e) => setPiezaTetoque(e.target.value)}
              placeholder="Ej. 16"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Cita control (opcional)</label>
            <input
              type="datetime-local"
              value={fechaControl}
              onChange={(e) => setFechaControl(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Ajuste realizado</label>
            <input
              type="text"
              value={ajusteTetoque}
              onChange={(e) => setAjusteTetoque(e.target.value)}
              placeholder="Ej. Pulido oclusal"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-bold uppercase text-slate-700">
              Síntoma o motivo de revisión
            </label>
            <input
              type="text"
              required
              value={sintomaTetoque}
              onChange={(e) => setSintomaTetoque(e.target.value)}
              placeholder="Ej. Ligero contacto prematuro al morder o sensibilidad al frío"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Registrar Tetoque
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Fecha</th>
                <th className="border border-slate-700 px-3 py-2">Tipo / Pieza</th>
                <th className="border border-slate-700 px-3 py-2">Síntoma</th>
                <th className="border border-slate-700 px-3 py-2">Ajuste</th>
                <th className="border border-slate-700 px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {ficha.revisionesTetoque.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-3 py-4 text-center text-slate-600">
                    Sin revisiones Tetoque registradas.
                  </td>
                </tr>
              ) : (
                ficha.revisionesTetoque.map((t) => (
                  <tr key={t.id} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-300 px-3 py-2 text-xs">
                      {new Date(t.fechaRegistro).toLocaleDateString("es-ES")}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-medium">
                      {t.tipo} {t.piezaDental ? `(Pieza ${t.piezaDental})` : ""}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">{t.descripcionSintoma}</td>
                    <td className="border border-slate-300 px-3 py-2">{t.ajusteRealizado || "—"}</td>
                    <td className="border border-slate-300 px-3 py-2 text-xs font-bold">
                      {t.resuelto ? "RESUELTO" : "PENDIENTE"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECCIÓN 2: ODONTOGRAMA POR PIEZA Y CARA */}
      <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Odontograma y Hallazgos por Pieza</h2>

        <form onSubmit={onGuardarOdonto} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Pieza dental (FDI)</label>
            <input
              type="number"
              required
              value={piezaDental}
              onChange={(e) => setPiezaDental(Number(e.target.value))}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Cara / Alcance</label>
            <select
              value={caraDental}
              onChange={(e) => setCaraDental(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            >
              <option value="O">O (Oclusal)</option>
              <option value="V">V (Vestibular)</option>
              <option value="L">L (Lingual)</option>
              <option value="P">P (Palatina)</option>
              <option value="M">M (Mesial)</option>
              <option value="D">D (Distal)</option>
              <option value="COMPLETA">COMPLETA</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Estado / Hallazgo</label>
            <input
              type="text"
              required
              value={estadoHallazgo}
              onChange={(e) => setEstadoHallazgo(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Notas</label>
            <input
              type="text"
              value={notasOdonto}
              onChange={(e) => setNotasOdonto(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Añadir Hallazgo al Odontograma
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border border-slate-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-white">
              <tr>
                <th className="border border-slate-700 px-3 py-2">Pieza</th>
                <th className="border border-slate-700 px-3 py-2">Cara</th>
                <th className="border border-slate-700 px-3 py-2">Hallazgo</th>
                <th className="border border-slate-700 px-3 py-2">Notas</th>
              </tr>
            </thead>
            <tbody>
              {ficha.registrosOdonto.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-slate-300 px-3 py-4 text-center text-slate-600">
                    Sin hallazgos registrados.
                  </td>
                </tr>
              ) : (
                ficha.registrosOdonto.map((r) => (
                  <tr key={r.id} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-300 px-3 py-2 font-bold">{r.piezaDental}</td>
                    <td className="border border-slate-300 px-3 py-2">{r.caraDental}</td>
                    <td className="border border-slate-300 px-3 py-2 font-medium">{r.estadoHallazgo}</td>
                    <td className="border border-slate-300 px-3 py-2">{r.notas || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECCIÓN 3: EVOLUTIVO / NOTAS CLÍNICAS */}
      <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Evolutivo Clínico</h2>

        <form onSubmit={onGuardarNota} className="grid grid-cols-1 gap-3">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Título de la actuación</label>
            <input
              type="text"
              required
              value={tituloNota}
              onChange={(e) => setTituloNota(e.target.value)}
              placeholder="Ej. Control endodoncia / Colocación provisional"
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-700">Detalle clínico</label>
            <textarea
              required
              rows={3}
              value={evolucionNota}
              onChange={(e) => setEvolucionNota(e.target.value)}
              className="mt-1 w-full border border-slate-400 bg-white px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <button
              type="submit"
              className="border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              Guardar Nota Clínica
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {ficha.notasClinicas.map((n) => (
            <article key={n.id} className="border border-slate-300 bg-slate-50 p-3">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                <strong className="text-sm text-slate-900">{n.titulo}</strong>
                <span>{new Date(n.fechaRegistro).toLocaleDateString("es-ES")}</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-800">{n.evolucion}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
