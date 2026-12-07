import fs from 'node:fs';
import path from 'node:path';

const target = path.join('src', 'app', 'agenda', 'page.tsx');
fs.mkdirSync(path.dirname(target), { recursive: true });

const code = `'use client';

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

const ESTADO_META: Record<string, { label: string; dot: string }> = {
  PROGRAMADA: { label: 'Programada', dot: '#2563eb' },
  CONFIRMADA_WHATSAPP: { label: 'Confirmada WA', dot: '#0d9488' },
  EN_SALA_ESPERA: { label: 'En espera', dot: '#d97706' },
  EN_GABINETE: { label: 'En consulta', dot: '#7c3aed' },
  COMPLETADA: { label: 'Completada', dot: '#475569' },
  CANCELADA: { label: 'Cancelada', dot: '#dc2626' },
  NO_PRESENTADO: { label: 'No presentado', dot: '#ea580c' },
};

const DOC_PALETTE = [
  { bg: '#bfdbfe', border: '#60a5fa', text: '#0f172a' },
  { bg: '#fbcfe8', border: '#f472b6', text: '#0f172a' },
  { bg: '#bbf7d0', border: '#4ade80', text: '#0f172a' },
  { bg: '#fde68a', border: '#fbbf24', text: '#0f172a' },
  { bg: '#ddd6fe', border: '#a78bfa', text: '#0f172a' },
];

const H0 = 8.5;
const H1 = 20.5;
const DIAS_ES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'];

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

function addMonths(s: string, delta: number) {
  const b = s ? new Date(s + 'T12:00:00') : new Date();
  b.setMonth(b.getMonth() + delta);
  return dStr(b);
}

function buildMonthGrid(baseIso: string) {
  const ref = baseIso ? new Date(baseIso + 'T12:00:00') : new Date();
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const first = new Date(y, m, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - startOffset);
  const days: { iso: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push({
      iso: dStr(cur),
      day: cur.getDate(),
      inMonth: cur.getMonth() === m,
    });
  }
  return {
    title: ref.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }),
    days,
  };
}

function getWeek5Days(baseIso: string) {
  const ref = baseIso ? new Date(baseIso + 'T12:00:00') : new Date();
  const diffToMon = (ref.getDay() + 6) % 7;
  const mon = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - diffToMon);
  return Array.from({ length: 5 }, (_, idx) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
    return {
      iso: dStr(d),
      lbl: d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }),
    };
  });
}

export default function AgendaPage() {
  const [citas, setCitas] = useState<CitaItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const [fFecha, setFFecha] = useState('');
  const [fEst, setFEst] = useState('ALL');
  const [fSillon, setFSillon] = useState('ALL');
  const [fEsp, setFEsp] = useState('ALL');
  const [soloTet, setSoloTet] = useState(false);

  const [vista, setVista] = useState<'SEMANA5' | 'DIA'>('SEMANA5');
  const [stepMin, setStepMin] = useState<5 | 15 | 30>(5);
  const [recordarSel, setRecordarSel] = useState(true);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [openSec, setOpenSec] = useState({ prof: true, esp: false, desp: false });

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

  useEffect(() => {
    try {
      const saved = localStorage.getItem('murillo_agenda_docs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) setSelectedDocs(parsed);
      }
    } catch {}
  }, []);

  const load = useCallback(async () => {
    setCargando(true);
    try {
      const q = new URLSearchParams();
      if (fFecha && vista === 'DIA') q.set('fecha', fFecha);
      if (fEst !== 'ALL') q.set('estado', fEst);
      if (fSillon !== 'ALL') q.set('sillonId', fSillon);
      if (soloTet) q.set('soloTetoque', 'true');
      const r = await fetch('/api/citas?' + q.toString());
      const j = await r.json();
      if (j.ok) setCitas(j.citas || []);
    } finally {
      setCargando(false);
    }
  }, [fFecha, fEst, fSillon, soloTet, vista]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const pm = new Map<string, string>();
    const dm = new Map<string, string>();
    const sm = new Map<string, string>();
    for (const c of citas) {
      pm.set(c.paciente.id, c.paciente.nombre + ' ' + c.paciente.apellidos);
      if (c.doctor) dm.set(c.doctor.id, c.doctor.apellidos + ', ' + c.doctor.nombre);
      if (c.sillon) sm.set(c.sillon.id, c.sillon.nombre);
    }
    if (pm.size) {
      setPacs([...pm].map(([id, label]) => ({ id, label })));
      if (!pacId) setPacId([...pm.keys()][0]);
    }
    if (dm.size) {
      const listD = [...dm].map(([id, label]) => ({ id, label }));
      setDocs(listD);
      if (!docId) setDocId(listD[0].id);
      setSelectedDocs((prev) => (prev.length ? prev : listD.map((d) => d.id)));
    }
    if (sm.size) {
      const listS = [...sm].map(([id, label]) => ({ id, label }));
      setSils(listS);
      if (!silId) setSilId(listS[0].id);
    }
  }, [citas, pacId, docId, silId]);

  useEffect(() => {
    if (!recordarSel) return;
    try {
      localStorage.setItem('murillo_agenda_docs', JSON.stringify(selectedDocs));
    } catch {}
  }, [selectedDocs, recordarSel]);

  const docColorMap = useMemo(() => {
    const map: Record<string, (typeof DOC_PALETTE)[number]> = {};
    docs.forEach((d, i) => {
      map[d.id] = DOC_PALETTE[i % DOC_PALETTE.length];
    });
    map['NONE'] = { bg: '#e2e8f0', border: '#94a3b8', text: '#0f172a' };
    return map;
  }, [docs]);

  const visibleDocs = useMemo(() => {
    if (!docs.length) return [{ id: 'NONE', label: 'Consulta General' }];
    if (!selectedDocs.length) return docs;
    return docs.filter((d) => selectedDocs.includes(d.id));
  }, [docs, selectedDocs]);

  const weekDays = useMemo(
    () => getWeek5Days(fFecha || citas[0]?.fechaHoraInicio.slice(0, 10) || dStr(new Date())),
    [fFecha, citas]
  );

  const monthData = useMemo(
    () => buildMonthGrid(fFecha || citas[0]?.fechaHoraInicio.slice(0, 10) || dStr(new Date())),
    [fFecha, citas]
  );

  const slots = useMemo(() => {
    const out: { m: number; lbl: string; major: boolean }[] = [];
    const tot = (H1 - H0) * 60;
    for (let m = 0; m <= tot; m += stepMin) {
      const abs = H0 * 60 + m;
      const hh = Math.floor(abs / 60);
      const mm = abs % 60;
      out.push({
        m,
        lbl: hh + ':' + String(mm).padStart(2, '0'),
        major: mm % 30 === 0,
      });
    }
    return out;
  }, [stepMin]);

  const pxPerMin = stepMin === 5 ? 3.2 : stepMin === 15 ? 2.2 : 1.7;
  const gridHeight = (H1 - H0) * 60 * pxPerMin;

  const citasFiltradas = useMemo(() => {
    return citas.filter((c) => {
      const dKey = c.doctor?.id || 'NONE';
      if (docs.length && selectedDocs.length && !selectedDocs.includes(dKey)) return false;
      if (fEsp !== 'ALL') {
        const txt = (c.motivo + ' ' + (c.sillon?.nombre || '')).toLowerCase();
        if (!txt.includes(fEsp.toLowerCase())) return false;
      }
      return true;
    });
  }, [citas, docs.length, selectedDocs, fEsp]);

  function toggleDoc(id: string) {
    setSelectedDocs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function openNew(prefDoc?: string, prefIsoDate?: string, prefTime?: string) {
    if (prefDoc && prefDoc !== 'NONE') setDocId(prefDoc);
    const b = prefIsoDate || fFecha || dStr(new Date());
    setIni(b + 'T' + (prefTime || '09:00'));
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
      setMsg({ ok: true, t: 'Estado actualizado a ' + (ESTADO_META[estado]?.label || estado) + '.' });
      if (sel?.id === id) setSel((p) => (p ? { ...p, estado } : null));
      await load();
    } else {
      setMsg({ ok: false, t: j.error || 'Error al cambiar estado.' });
    }
  }

  const activeDate = fFecha || dStr(new Date());

  return (
    <div className="rounded border border-slate-300 bg-[#e9eff5] text-xs text-slate-800 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 bg-[#dfe7f0] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-base font-bold text-[#1e3a5f]">Agenda</h1>

          <div className="inline-flex items-center rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'SEMANA5' ? -7 : -1))}
              className="border-r border-slate-200 px-2 py-1 font-bold text-slate-600 hover:bg-slate-100"
              title="Anterior"
            >
              ‹
            </button>
            <input
              type="date"
              value={fFecha}
              onChange={(e) => setFFecha(e.target.value)}
              aria-label="Fecha"
              className="h-7 border-0 bg-transparent px-2 text-xs font-semibold text-slate-800 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'SEMANA5' ? 7 : 1))}
              className="border-l border-slate-200 px-2 py-1 font-bold text-slate-600 hover:bg-slate-100"
              title="Siguiente"
            >
              ›
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFFecha(dStr(new Date()))}
            className="h-7 rounded border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hoy
          </button>

          <select
            value={vista}
            onChange={(e) => setVista(e.target.value as 'SEMANA5' | 'DIA')}
            aria-label="Tipo de vista"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
          >
            <option value="SEMANA5">Vista 5 Días</option>
            <option value="DIA">Vista Día</option>
          </select>

          <select
            value={stepMin}
            onChange={(e) => setStepMin(Number(e.target.value) as 5 | 15 | 30)}
            aria-label="Intervalo horario"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
          >
            <option value={5}>5 min. vis.</option>
            <option value={15}>15 min. vis.</option>
            <option value={30}>30 min. vis.</option>
          </select>

          <select
            value={fEst}
            onChange={(e) => setFEst(e.target.value)}
            aria-label="Estado"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700"
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS.map((st) => (
              <option key={st} value={st}>
                {ESTADO_META[st]?.label || st}
              </option>
            ))}
          </select>

          <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 text-[11px] font-semibold text-amber-900">
            <input
              type="checkbox"
              checked={soloTet}
              onChange={(e) => setSoloTet(e.target.checked)}
              className="h-3 w-3"
            />
            Tetoque
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openNew()}
            className="h-7 rounded border border-[#2c5282] bg-[#3b6e9c] px-3 text-xs font-semibold text-white hover:bg-[#2d587e]"
          >
            + Nueva cita
          </button>
          <button
            type="button"
            onClick={() => load()}
            className="h-7 rounded border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Actualizar ({citasFiltradas.length})
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={
            'border-b px-3 py-1.5 text-xs font-semibold ' +
            (msg.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900')
          }
        >
          {msg.t}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <aside className="space-y-2 border-r border-slate-300 bg-[#f4f7fa] p-2 lg:col-span-2">
          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#eef3f8] px-2 py-1 text-[11px] font-bold text-[#1e3a5f]">
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, -1))}
                className="px-1 text-slate-600 hover:text-slate-900"
              >
                ‹
              </button>
              <span className="capitalize">{monthData.title}</span>
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, 1))}
                className="px-1 text-slate-600 hover:text-slate-900"
              >
                ›
              </button>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 py-0.5 text-center text-[10px] font-bold text-slate-500">
              {DIAS_ES.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 p-1 text-center text-[10px]">
              {monthData.days.map((item) => {
                const isSel = item.iso === fFecha;
                const isToday = item.iso === dStr(new Date());
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => setFFecha(item.iso)}
                    className={
                      'h-5 w-full rounded-xs font-medium ' +
                      (isSel
                        ? 'bg-[#3b6e9c] font-bold text-white'
                        : isToday
                        ? 'bg-amber-200 font-bold text-slate-900'
                        : item.inMonth
                        ? 'text-slate-700 hover:bg-sky-100'
                        : 'text-slate-300 hover:bg-slate-50')
                    }
                  >
                    {item.day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setOpenSec((s) => ({ ...s, prof: !s.prof }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#eef3f8] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Profesionales</span>
              <span className="text-[10px] text-slate-500">{openSec.prof ? '▾' : '▸'}</span>
            </button>
            {openSec.prof && (
              <div className="space-y-1.5 p-2">
                <label className="flex cursor-pointer items-center justify-end gap-1 text-[10px] font-medium text-slate-500">
                  <span>Recordar selección</span>
                  <input
                    type="checkbox"
                    checked={recordarSel}
                    onChange={(e) => setRecordarSel(e.target.checked)}
                    className="h-3 w-3"
                  />
                </label>
                {docs.map((d, idx) => {
                  const pal = DOC_PALETTE[idx % DOC_PALETTE.length];
                  const checked = selectedDocs.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDoc(d.id)}
                        className="h-3.5 w-3.5"
                      />
                      <span
                        style={{ backgroundColor: pal.bg, borderColor: pal.border }}
                        className="h-3 w-3 shrink-0 rounded-xs border"
                      />
                      <span className="truncate">{d.label}</span>
                    </label>
                  );
                })}
                {!docs.length && (
                  <p className="text-[10px] text-slate-400">Cargando profesionales...</p>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setOpenSec((s) => ({ ...s, esp: !s.esp }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#eef3f8] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Especialidades</span>
              <span className="text-[10px] text-slate-500">{openSec.esp ? '▾' : '▸'}</span>
            </button>
            {openSec.esp && (
              <div className="space-y-1 p-2 text-[11px]">
                {['ALL', 'Revisión', 'Endodoncia', 'Estética', 'Cirugía', 'Tetoque'].map((esp) => (
                  <button
                    key={esp}
                    type="button"
                    onClick={() => setFEsp(esp)}
                    className={
                      'block w-full rounded px-1.5 py-1 text-left ' +
                      (fEsp === esp
                        ? 'bg-[#3b6e9c] font-semibold text-white'
                        : 'text-slate-700 hover:bg-slate-100')
                    }
                  >
                    {esp === 'ALL' ? 'Todas las especialidades' : esp}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setOpenSec((s) => ({ ...s, desp: !s.desp }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#eef3f8] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Despachos / Sillones</span>
              <span className="text-[10px] text-slate-500">{openSec.desp ? '▾' : '▸'}</span>
            </button>
            {openSec.desp && (
              <div className="space-y-1 p-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFSillon('ALL')}
                  className={
                    'block w-full rounded px-1.5 py-1 text-left ' +
                    (fSillon === 'ALL'
                      ? 'bg-[#3b6e9c] font-semibold text-white'
                      : 'text-slate-700 hover:bg-slate-100')
                  }
                >
                  Todos los despachos
                </button>
                {sils.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setFSillon(s.id)}
                    className={
                      'block w-full rounded px-1.5 py-1 text-left ' +
                      (fSillon === s.id
                        ? 'bg-[#3b6e9c] font-semibold text-white'
                        : 'text-slate-700 hover:bg-slate-100')
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <main
          className={
            'overflow-x-auto bg-white p-2 ' + (sel ? 'lg:col