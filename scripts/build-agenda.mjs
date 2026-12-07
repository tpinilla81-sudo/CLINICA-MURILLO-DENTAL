import fs from 'node:fs';
import path from 'node:path';

const target = path.join('src', 'app', 'agenda', 'page.tsx');
fs.mkdirSync(path.dirname(target), { recursive: true });

const content = `'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';

interface CitaItem {
  id: string;
  fechaHoraInicio: string;
  duracionMinutos: number;
  motivo: string;
  estado: string;
  esRevisionTetoque: boolean;
  notasRecepcion?: string | null;
  paciente: {
    id: string;
    numHistoria?: string | null;
    nombre: string;
    apellidos: string;
    telefonoMovil: string;
    aceptaWhatsapp: boolean;
    alergias?: string | null;
  };
  doctor?: { id: string; nombre: string; apellidos: string } | null;
  sillon?: { id: string; nombre: string } | null;
  recordatoriosWa: { id: string; estado: string; tipoEnvio: string }[];
}

interface OpcionSimple {
  id: string;
  label: string;
}

const ESTADOS = [
  'PROGRAMADA',
  'CONFIRMADA_WHATSAPP',
  'EN_SALA_ESPERA',
  'EN_GABINETE',
  'COMPLETADA',
  'CANCELADA',
  'NO_PRESENTADO',
];

const BADGE: Record<
  string,
  { l: string; bg: string; bd: string; tx: string; bb: string; bl: string }
> = {
  PROGRAMADA: { l: 'Programada', bg: '#eff6ff', bd: '#93c5fd', tx: '#1d4ed8', bb: '#f0f9ff', bl: '#0284c7' },
  CONFIRMADA_WHATSAPP: { l: 'Confirmada WA', bg: '#ecfdf5', bd: '#6ee7b7', tx: '#047857', bb: '#ecfdf5', bl: '#0d9488' },
  EN_SALA_ESPERA: { l: 'En espera', bg: '#fefce8', bd: '#fde047', tx: '#a16207', bb: '#fefce8', bl: '#ca8a04' },
  EN_GABINETE: { l: 'En gabinete', bg: '#f5f3ff', bd: '#c4b5fd', tx: '#6d28d9', bb: '#f5f3ff', bl: '#7c3aed' },
  COMPLETADA: { l: 'Completada', bg: '#f1f5f9', bd: '#cbd5e1', tx: '#334155', bb: '#f8fafc', bl: '#64748b' },
  CANCELADA: { l: 'Cancelada', bg: '#fef2f2', bd: '#fca5a5', tx: '#b91c1c', bb: '#fef2f2', bl: '#dc2626' },
  NO_PRESENTADO: { l: 'No presentado', bg: '#fff7ed', bd: '#fdba74', tx: '#c2410c', bb: '#fff7ed', bl: '#ea580c' },
};

const H0 = 8.5;
const H1 = 20.5;
const STEP = 30;
const PX = 2.1;

function dStr(d: Date) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

function shiftD(s: string, n: number) {
  const b = s ? new Date(s + 'T12:00:00') : new Date();
  b.setDate(b.getDate() + n);
  return dStr(b);
}

export default function AgendaPage() {
  const [citas, setCitas] = useState<CitaItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const [fFecha, setFFecha] = useState('');
  const [fDoc, setFDoc] = useState('ALL');
  const [fEst, setFEst] = useState('ALL');
  const [soloTet, setSoloTet] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [sel, setSel] = useState<CitaItem | null>(null);

  const [pacs, setPacs] = useState<OpcionSimple[]>([]);
  const [docs, setDocs] = useState<OpcionSimple[]>([]);
  const [sils, setSils] = useState<OpcionSimple[]>([]);

  const [pacId, setPacId] = useState('');
  const [docId, setDocId] = useState('');
  const [silId, setSilId] = useState('');
  const [ini, setIni] = useState('');
  const [dur, setDur] = useState(30);
  const [mot, setMot] = useState('');
  const [tet, setTet] = useState(false);
  const [sav, setSav] = useState(false);

  const load = useCallback(async () => {
    setCargando(true);
    try {
      const q = new URLSearchParams();
      if (fFecha) q.set('fecha', fFecha);
      if (fDoc !== 'ALL') q.set('doctorId', fDoc);
      if (fEst !== 'ALL') q.set('estado', fEst);
      if (soloTet) q.set('soloTetoque', 'true');
      const r = await fetch('/api/citas?' + q.toString());
      const j = await r.json();
      if (j.ok) setCitas(j.citas || []);
    } finally {
      setCargando(false);
    }
  }, [fFecha, fDoc, fEst, soloTet]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const pm = new Map<string, string>();
    const dm = new Map<string, string>();
    const sm = new Map<string, string>();
    for (const c of citas) {
      pm.set(c.paciente.id, c.paciente.nombre + ' ' + c.paciente.apellidos);
      if (c.doctor) dm.set(c.doctor.id, 'Dr/a. ' + c.doctor.nombre + ' ' + c.doctor.apellidos);
      if (c.sillon) sm.set(c.sillon.id, c.sillon.nombre);
    }
    if (pm.size) {
      setPacs([...pm].map(([id, label]) => ({ id, label })));
      if (!pacId) setPacId([...pm.keys()][0]);
    }
    if (dm.size) {
      setDocs([...dm].map(([id, label]) => ({ id, label })));
      if (!docId) setDocId([...dm.keys()][0]);
    }
    if (sm.size) {
      setSils([...sm].map(([id, label]) => ({ id, label })));
      if (!silId) setSilId([...sm.keys()][0]);
    }
  }, [citas, pacId, docId, silId]);

  const cols = useMemo(() => {
    const m = new Map<string, { id: string; n: string }>();
    for (const s of sils) m.set(s.id, { id: s.id, n: s.label });
    for (const c of citas) {
      if (c.sillon && !m.has(c.sillon.id)) {
        m.set(c.sillon.id, { id: c.sillon.id, n: c.sillon.nombre });
      }
    }
    const list = [...m.values()];
    if (citas.some((c) => !c.sillon) || !list.length) {
      list.push({ id: 'NONE', n: 'Sin asignar / General' });
    }
    return list;
  }, [sils, citas]);

  const slots = useMemo(() => {
    const out: { m: number; lbl: string }[] = [];
    const tot = (H1 - H0) * 60;
    for (let m = 0; m <= tot; m += STEP) {
      const a = H0 * 60 + m;
      out.push({
        m,
        lbl: String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0'),
      });
    }
    return out;
  }, []);

  const hGrid = (H1 - H0) * 60 * PX;

  const fechaLbl = useMemo(() => {
    const d = fFecha
      ? new Date(fFecha + 'T12:00:00')
      : citas[0]
      ? new Date(citas[0].fechaHoraInicio)
      : new Date();
    return d.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [fFecha, citas]);

  function openNew(colId?: string, hr?: string) {
    if (colId && colId !== 'NONE') setSilId(colId);
    const b = fFecha || dStr(new Date());
    if (hr) setIni(b + 'T' + hr);
    else if (!ini) setIni(b + 'T09:30');
    setModalOpen(true);
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setSav(true);
    try {
      const r = await fetch('/api/citas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pacienteId: pacId,
          doctorId: docId || null,
          sillonId: silId || null,
          fechaHoraInicio: ini,
          duracionMinutos: dur,
          motivo: mot,
          esRevisionTetoque: tet,
          programarWhatsapp24h: true,
        }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        setMsg({ ok: false, t: j.error || 'No se pudo crear la cita.' });
        return;
      }
      setMsg({ ok: true, t: 'Cita creada y recordatorio WhatsApp programado.' });
      setMot('');
      setTet(false);
      setModalOpen(false);
      await load();
    } finally {
      setSav(false);
    }
  }

  async function onStatus(id: string, estado: string) {
    setMsg(null);
    const r = await fetch('/api/citas/' + id + '/estado', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado }),
    });
    const j = await r.json();
    if (r.ok && j.ok) {
      setMsg({ ok: true, t: 'Estado actualizado a ' + (BADGE[estado]?.l || estado) + '.' });
      if (sel?.id === id) setSel((p) => (p ? { ...p, estado } : null));
      await load();
    } else {
      setMsg({ ok: false, t: j.error || 'Error al cambiar estado.' });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Agenda diaria</h1>
            <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
              {citas.length} {citas.length === 1 ? 'cita' : 'citas'}
            </span>
          </div>
          <p className="text-xs capitalize text-slate-500">{fechaLbl}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setFFecha((p) => shiftD(p || dStr(new Date()), -1))}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
            >
              &lt; Anterior
            </button>
            <button
              type="button"
              onClick={() => setFFecha(dStr(new Date()))}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-white"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => setFFecha((p) => shiftD(p || dStr(new Date()), 1))}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
            >
              Siguiente &gt;
            </button>
          </div>

          <input
            type="date"
            value={fFecha}
            onChange={(e) => setFFecha(e.target.value)}
            aria-label="Fecha"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
          />

          <button
            type="button"
            onClick={() => openNew()}
            className="inline-flex h-9 items-center rounded-lg bg-teal-600 px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-700"
          >
            + Nueva cita
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={fDoc}
            onChange={(e) => setFDoc(e.target.value)}
            aria-label="Doctor"
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">Todos los doctores</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            value={fEst}
            onChange={(e) => setFEst(e.target.value)}
            aria-label="Estado"
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS.map((st) => (
              <option key={st} value={st}>
                {BADGE[st]?.l || st}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
            <input
              type="checkbox"
              checked={soloTet}
              onChange={(e) => setSoloTet(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-amber-400 text-amber-600"
            />
            Solo Tetoque
          </label>

          {(fFecha || fDoc !== 'ALL' || fEst !== 'ALL' || soloTet) && (
            <button
              type="button"
              onClick={() => {
                setFFecha('');
                setFDoc('ALL');
                setFEst('ALL');
                setSoloTet(false);
              }}
              className="text-xs font-semibold text-slate-500 underline hover:text-slate-800"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="hidden items-center gap-2 text-[11px] font-medium text-slate-500 xl:flex">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Programada
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-teal-600" />
            Confirmada
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            En espera
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-violet-600" />
            En gabinete
          </span>
        </div>
      </div>

      {msg && (
        <div
          className={
            'rounded-xl border px-4 py-2.5 text-xs font-semibold ' +
            (msg.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900')
          }
        >
          {msg.t}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className={
            'overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs ' +
            (sel ? 'lg:col-span-8' : 'lg:col-span-12')
          }
        >
          <div className="min-w-[680px]">
            <div
              className="grid border-b border-slate-200 bg-slate-50/90"
              style={{ gridTemplateColumns: '68px repeat(' + cols.length + ', minmax(210px, 1fr))' }}
            >
              <div className="flex items-center justify-center border-r border-slate-200 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Hora
              </div>
              {cols.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between border-r border-slate-200 px-3 py-2.5 last:border-r-0"
                >
                  <span className="text-xs font-bold text-slate-800">{c.n}</span>
                  <button
                    type="button"
                    onClick={() => openNew(c.id)}
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                  >
                    + Cita
                  </button>
                </div>
              ))}
            </div>

            <div
              className="relative grid"
              style={{
                height: hGrid + 'px',
                gridTemplateColumns: '68px repeat(' + cols.length + ', minmax(210px, 1fr))',
              }}
            >
              <div className="pointer-events-none absolute inset-0">
                {slots.map((s) => (
                  <div
                    key={s.m}
                    style={{ top: s.m * PX + 'px' }}
                    className="absolute right-0 left-0 flex items-start"
                  >
                    <div className="-mt-2 w-[68px] shrink-0 pr-2 text-right text-[11px] font-medium text-slate-400">
                      {s.lbl}
                    </div>
                    <div
                      className={
                        'flex-1 border-t ' +
                        (s.lbl.endsWith(':00') ? 'border-slate-200' : 'border-slate-100')
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="relative z-10 border-r border-slate-200 bg-slate-50/40" />

              {cols.map((c) => {
                const items = citas.filter((x) =>
                  c.id === 'NONE' ? !x.sillon : x.sillon?.id === c.id
                );
                return (
                  <div key={c.id} className="relative z-10 border-r border-slate-200 last:border-r-0">
                    {items.map((ct) => {
                      const dt = new Date(ct.fechaHoraInicio);
                      const top = Math.max(0, (dt.getHours() + dt.getMinutes() / 60 - H0) * 60 * PX);
                      const ht = Math.max(58, ct.duracionMinutos * PX - 4);
                      const st = BADGE[ct.estado] || BADGE.PROGRAMADA;
                      const wa =
                        ct.recordatoriosWa[0]?.estado ||
                        (ct.paciente.aceptaWhatsapp ? 'WA Pendiente' : 'Sin WA');
                      const active = sel?.id === ct.id;

                      return (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => setSel(ct)}
                          style={{
                            top: top + 2 + 'px',
                            height: ht + 'px',
                            backgroundColor: st.bb,
                            borderLeft: '4px solid ' + st.bl,
                          }}
                          className={
                            'absolute right-1.5 left-1.5 z-20 flex flex-col justify-between overflow-hidden rounded-lg border border-slate-200/90 p-2 text-left shadow-2xs transition hover:z-30 hover:shadow-md ' +
                            (active ? 'ring-2 ring-teal-600' : '')
                          }
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-slate-700">
                                {dt.toLocaleTimeString('es-ES', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}{' '}
                                · {ct.duracionMinutos}m
                              </span>
                              <span
                                style={{
                                  backgroundColor: st.bg,
                                  color: st.tx,
                                  borderColor: st.bd,
                                }}
                                className="rounded-full border px-1.5 py-0.5 text-[10px] font-bold"
                              >
                                {st.l}
                              </span>
                            </div>
                            <div className="truncate text-xs font-bold text-slate-900">
                              {ct.paciente.nombre} {ct.paciente.apellidos}
                            </div>
                            <div className="truncate text-[11px] font-medium text-slate-700">
                              {ct.motivo}
                            </div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {ct.doctor && (
                              <span className="truncate rounded border border-slate-200/70 bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {ct.doctor.nombre} {ct.doctor.apellidos}
                              </span>
                            )}
                            {ct.esRevisionTetoque && (
                              <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                TETOQUE
                              </span>
                            )}
                            {ct.paciente.alergias && (
                              <span className="rounded border border-red-300 bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800">
                                Alergia: {ct.paciente.alergias}
                              </span>
                            )}
                            <span className="rounded border border-slate-200/70 bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              WA: {wa}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {cargando && (
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/60 text-xs font-semibold text-slate-700">
                  Actualizando agenda...
                </div>
              )}
            </div>
          </div>
        </div>

        {sel && (
          <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                  Detalle de cita
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  {sel.paciente.nombre} {sel.paciente.apellidos}
                </h2>
                <p className="text-xs text-slate-500">{sel.paciente.telefonoMovil}</p>
              </div>
              <button
                type="button"
                onClick={() => setSel(null)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>

            {sel.paciente.alergias && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
                Alerta médica — Alergia: {sel.paciente.alergias}
              </div>
            )}

            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-500">Fecha y hora</span>
                <span className="font-semibold text-slate-800">
                  {new Date(sel.fechaHoraInicio).toLocaleString('es-ES', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-500">Duración</span>
                <span className="font-semibold text-slate-800">{sel.duracionMinutos} minutos</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-500">Sillón / Gabinete</span>
                <span className="font-semibold text-slate-800">
                  {sel.sillon?.nombre || 'Sin asignar'}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-500">Doctor</span>
                <span className="font-semibold text-slate-800">
                  {sel.doctor ? sel.doctor.nombre + ' ' + sel.doctor.apellidos : 'Sin asignar'}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-500">WhatsApp</span>
                <span className="font-semibold text-slate-800">
                  {sel.recordatoriosWa[0]?.estado ||
                    (sel.paciente.aceptaWhatsapp ? 'PENDIENTE' : 'NO_ACEPTA')}
                </span>
              </div>
              <div className="pt-1">
                <span className="mb-1 block text-slate-500">Motivo</span>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-2.5 font-medium text-slate-800">
                  {sel.motivo}
                  {sel.esRevisionTetoque && (
                    <span className="ml-2 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      TETOQUE
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-bold text-slate-700">
                Cambiar estado de la cita
              </label>
              <select
                value={sel.estado}
                onChange={(e) => onStatus(sel.id, e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
              >
                {ESTADOS.map((st) => (
                  <option key={st} value={st}>
                    {(BADGE[st]?.l || st) + ' (' + st + ')'}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2">
              <a
                href={'/pacientes/' + sel.paciente.id}
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Abrir ficha clínica del paciente
              </a>
            </div>
          </aside>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Nueva cita</h2>
                <p className="text-xs text-slate-500">
                  Se validará disponibilidad y se programará recordatorio WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={onCreate} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700">Paciente</label>
                <select
                  value={pacId}
                  onChange={(e) => setPacId(e.target.value)}
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                >
                  {pacs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Doctor / Profesional
                </label>
                <select
                  value={docId}
                  onChange={(e) => setDocId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="">Sin asignar</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Sillón / Gabinete
                </label>
                <select
                  value={silId}
                  onChange={(e) => setSilId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="">Sin asignar</option>
                  {sils.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Fecha y hora de inicio
                </label>
                <input
                  type="datetime-local"
                  value={ini}
                  onChange={(e) => setIni(e.target.value)}
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Duración (minutos)
                </label>
                <input
                  type="number"
                  min={10}
                  max={240}
                  step={5}
                  value={dur}
                  onChange={(e) => setDur(Number(e.target.value))}
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700">Motivo de consulta</label>
                <input
                  type="text"
                  placeholder="Ej. Revisión, Endodoncia, Ajuste Tetoque..."
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={tet}
                    onChange={(e) => setTet(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Marcar como revisión Tetoque (control / ajuste post-tratamiento)
                </label>
              </div>

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sav}
                  className="h-9 rounded-lg bg-teal-600 px-4 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  {sav ? 'Guardando...' : 'Guardar y programar WA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
`;

fs.writeFileSync(target, content, 'utf8');
console.log('Listo: escrito ' + target);