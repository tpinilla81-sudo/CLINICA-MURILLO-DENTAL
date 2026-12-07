import fs from 'node:fs';
import path from 'node:path';

const target = path.join('src', 'app', 'agenda', 'page.tsx');
fs.mkdirSync(path.dirname(target), { recursive: true });

const pageCode = `'use client';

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

const ESTADO_UI: Record<string, { label: string; dot: string }> = {
  PROGRAMADA: { label: 'Por llegar', dot: '#3b82f6' },
  CONFIRMADA_WHATSAPP: { label: 'Confirmada', dot: '#0d9488' },
  EN_SALA_ESPERA: { label: 'En espera', dot: '#eab308' },
  EN_GABINETE: { label: 'En consulta', dot: '#16a34a' },
  COMPLETADA: { label: 'Atendida', dot: '#64748b' },
  CANCELADA: { label: 'Cancelada', dot: '#dc2626' },
  NO_PRESENTADO: { label: 'No presentado', dot: '#ea580c' },
};

const DOC_COLORS = [
  { bg: '#bfdbfe', border: '#60a5fa', text: '#0f172a' },
  { bg: '#fbcfe8', border: '#f472b6', text: '#0f172a' },
  { bg: '#bbf7d0', border: '#4ade80', text: '#0f172a' },
  { bg: '#fde68a', border: '#fbbf24', text: '#0f172a' },
  { bg: '#ddd6fe', border: '#a78bfa', text: '#0f172a' },
];

const H0 = 8.5;
const H1 = 20.5;
const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'];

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

function buildMonthDays(baseIso: string) {
  const ref = baseIso ? new Date(baseIso + 'T12:00:00') : new Date();
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const first = new Date(y, m, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - startOffset);
  const list: { iso: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    list.push({
      iso: dStr(cur),
      day: cur.getDate(),
      inMonth: cur.getMonth() === m,
    });
  }
  return {
    title: ref.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }),
    days: list,
  };
}

function getFiveDays(baseIso: string) {
  const ref = baseIso ? new Date(baseIso + 'T12:00:00') : new Date();
  const diffToMon = (ref.getDay() + 6) % 7;
  const mon = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - diffToMon);
  return Array.from({ length: 5 }, (_, idx) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
    return {
      iso: dStr(d),
      label: d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }),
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

  const [vista, setVista] = useState<'VISTA_5_DIAS' | 'VISTA_DIA'>('VISTA_5_DIAS');
  const [stepMin, setStepMin] = useState<5 | 15 | 30>(5);
  const [recordarSel, setRecordarSel] = useState(true);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState({ prof: true, esp: false, desp: false });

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
      const saved = localStorage.getItem('murillo_agenda_profesionales');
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
      if (fFecha && vista === 'VISTA_DIA') q.set('fecha', fFecha);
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
      localStorage.setItem('murillo_agenda_profesionales', JSON.stringify(selectedDocs));
    } catch {}
  }, [selectedDocs, recordarSel]);

  const docColorMap = useMemo(() => {
    const map: Record<string, (typeof DOC_COLORS)[number]> = {};
    docs.forEach((d, idx) => {
      map[d.id] = DOC_COLORS[idx % DOC_COLORS.length];
    });
    map['NONE'] = { bg: '#e2e8f0', border: '#94a3b8', text: '#0f172a' };
    return map;
  }, [docs]);

  const visibleDocs = useMemo(() => {
    if (!docs.length) return [{ id: 'NONE', label: 'Consulta General' }];
    if (!selectedDocs.length) return docs;
    return docs.filter((d) => selectedDocs.includes(d.id));
  }, [docs, selectedDocs]);

  const activeDate = fFecha || dStr(new Date());
  const fiveDays = useMemo(
    () => getFiveDays(fFecha || citas[0]?.fechaHoraInicio.slice(0, 10) || dStr(new Date())),
    [fFecha, citas]
  );
  const monthGrid = useMemo(
    () => buildMonthDays(fFecha || citas[0]?.fechaHoraInicio.slice(0, 10) || dStr(new Date())),
    [fFecha, citas]
  );

  const slots = useMemo(() => {
    const out: { m: number; lbl: string; showLabel: boolean }[] = [];
    const totalMins = (H1 - H0) * 60;
    for (let m = 0; m <= totalMins; m += stepMin) {
      const abs = H0 * 60 + m;
      const hh = Math.floor(abs / 60);
      const mm = abs % 60;
      out.push({
        m,
        lbl: hh + ':' + String(mm).padStart(2, '0'),
        showLabel: stepMin === 5 ? true : mm % 15 === 0,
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
        const hay = (c.motivo + ' ' + (c.sillon?.nombre || '')).toLowerCase();
        if (!hay.includes(fEsp.toLowerCase())) return false;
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
    const b = prefIsoDate || activeDate;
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
      setMsg({ ok: true, t: 'Estado actualizado a ' + (ESTADO_UI[estado]?.label || estado) + '.' });
      if (sel?.id === id) setSel((p) => (p ? { ...p, estado } : null));
      await load();
    } else {
      setMsg({ ok: false, t: j.error || 'Error al cambiar estado.' });
    }
  }

  return (
    <div className="rounded border border-[#9cb3c9] bg-[#eef3f8] text-xs text-slate-800 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b5c7d8] bg-[#e2ebf4] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-1 text-base font-bold text-[#1e3a5f]">Agenda</h1>

          <select
            value={fEsp}
            onChange={(e) => setFEsp(e.target.value)}
            aria-label="Tipo de agenda"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700"
          >
            <option value="ALL">Consulta</option>
            <option value="Revisión">Revisión</option>
            <option value="Urgencia">Urgencia</option>
            <option value="Endodoncia">Endodoncia</option>
          </select>

          <select
            value={vista}
            onChange={(e) => setVista(e.target.value as 'VISTA_5_DIAS' | 'VISTA_DIA')}
            aria-label="Modo de agenda"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700"
          >
            <option value="VISTA_5_DIAS">Agenda (5 días)</option>
            <option value="VISTA_DIA">Agenda (Día)</option>
          </select>

          <select
            value={stepMin}
            onChange={(e) => setStepMin(Number(e.target.value) as 5 | 15 | 30)}
            aria-label="Tramo horario"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700"
          >
            <option value={5}>5 min. vis.</option>
            <option value={15}>15 min. vis.</option>
            <option value={30}>30 min. vis.</option>
          </select>

          <select
            value={fEst}
            onChange={(e) => setFEst(e.target.value)}
            aria-label="Estado de cita"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700"
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS.map((st) => (
              <option key={st} value={st}>
                {ESTADO_UI[st]?.label || st}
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

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex h-7 items-center rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'VISTA_5_DIAS' ? -7 : -1))}
              className="h-full border-r border-slate-200 px-1.5 font-bold text-slate-600 hover:bg-slate-100"
              title="Anterior"
            >
              ‹
            </button>
            <input
              type="date"
              value={fFecha}
              onChange={(e) => setFFecha(e.target.value)}
              aria-label="Fecha"
              className="h-full border-0 bg-transparent px-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'VISTA_5_DIAS' ? 7 : 1))}
              className="h-full border-l border-slate-200 px-1.5 font-bold text-slate-600 hover:bg-slate-100"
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

          <button
            type="button"
            onClick={() =>
              setVista((v) => (v === 'VISTA_5_DIAS' ? 'VISTA_DIA' : 'VISTA_5_DIAS'))
            }
            className="h-7 rounded border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {vista === 'VISTA_5_DIAS' ? 'Vista 5 Días ▾' : 'Vista Día ▾'}
          </button>

          <button
            type="button"
            onClick={() => openNew()}
            className="h-7 rounded border border-[#2c5282] bg-[#3b6e9c] px-2.5 text-xs font-semibold text-white hover:bg-[#2d587e]"
          >
            + Nueva cita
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
        <aside className="space-y-2 border-r border-[#b5c7d8] bg-[#f4f7fa] p-2 lg:col-span-2">
          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#e8eff6] px-2 py-1 text-[11px] font-bold text-[#1e3a5f]">
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, -1))}
                className="px-1 text-slate-600 hover:text-slate-900"
              >
                ‹
              </button>
              <span className="capitalize">{monthGrid.title}</span>
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, 1))}
                className="px-1 text-slate-600 hover:text-slate-900"
              >
                ›
              </button>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 py-0.5 text-center text-[10px] font-bold text-slate-500">
              {DIAS_SEMANA.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 p-1 text-center text-[10px]">
              {monthGrid.days.map((item) => {
                const isSelectedDay = item.iso === fFecha;
                const isToday = item.iso === dStr(new Date());
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => setFFecha(item.iso)}
                    className={
                      'h-5 w-full rounded-xs font-medium ' +
                      (isSelectedDay
                        ? 'bg-orange-500 font-bold text-white'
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
              onClick={() => setOpenGroups((g) => ({ ...g, prof: !g.prof }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#e8eff6] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Profesionales</span>
              <span className="text-[10px] text-slate-500">{openGroups.prof ? '▾' : '▸'}</span>
            </button>
            {openGroups.prof && (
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
                  const pal = DOC_COLORS[idx % DOC_COLORS.length];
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
                  <p className="text-[10px] text-slate-400">Sin profesionales cargados</p>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, esp: !g.esp }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#e8eff6] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Especialidades</span>
              <span className="text-[10px] text-slate-500">{openGroups.esp ? '▾' : '▸'}</span>
            </button>
            {openGroups.esp && (
              <div className="space-y-1 p-2 text-[11px]">
                {['ALL', 'Revisión', 'Urgencia', 'Endodoncia', 'Estética'].map((esp) => (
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
                    {esp === 'ALL' ? 'Todas' : esp}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, desp: !g.desp }))}
              className="flex w-full items-center justify-between border-b border-slate-200 bg-[#e8eff6] px-2 py-1.5 text-left text-[11px] font-bold text-[#1e3a5f]"
            >
              <span>Despachos</span>
              <span className="text-[10px] text-slate-500">{openGroups.desp ? '▾' : '▸'}</span>
            </button>
            {openGroups.desp && (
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
            'overflow-x-auto bg-white p-2 ' + (sel ? 'lg:col-span-7' : 'lg:col-span-10')
          }
        >
          <div className="space-y-3">
            {visibleDocs.map((prof) => {
              const pal = docColorMap[prof.id] || DOC_COLORS[0];
              const profCitas = citasFiltradas.filter((c) =>
                prof.id === 'NONE' ? !c.doctor : c.doctor?.id === prof.id
              );

              const cols =
                vista === 'VISTA_5_DIAS'
                  ? fiveDays.map((d) => ({
                      key: d.iso,
                      title: d.label,
                      match: (c: CitaItem) => dStr(new Date(c.fechaHoraInicio)) === d.iso,
                    }))
                  : [
                      {
                        key: activeDate,
                        title: new Date(activeDate + 'T12:00:00').toLocaleDateString('es-ES', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        }),
                        match: (c: CitaItem) =>
                          dStr(new Date(c.fechaHoraInicio)) === activeDate,
                      },
                    ];

              return (
                <div
                  key={prof.id}
                  className="min-w-[780px] overflow-hidden rounded border border-[#b5c7d8] bg-white"
                >
                  <div className="flex items-center justify-between border-b border-[#b5c7d8] bg-[#e8eff6] px-2.5 py-1">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-block h-3 w-3 rounded-xs border border-slate-400 bg-white" />
                      <span className="text-xs font-bold text-[#1e3a5f]">{prof.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openNew(prof.id, activeDate, '09:00')}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Cita
                    </button>
                  </div>

                  <div
                    className="grid border-b border-[#b5c7d8] bg-[#dfe8f1]"
                    style={{
                      gridTemplateColumns: '48px repeat(' + cols.length + ', minmax(145px, 1fr))',
                    }}
                  >
                    <div className="border-r border-[#b5c7d8] py-1 text-center text-[10px] font-semibold text-slate-500">
                      Hora
                    </div>
                    {cols.map((col) => (
                      <div
                        key={col.key}
                        className="border-r border-[#b5c7d8] px-2 py-1 text-center text-[11px] font-semibold capitalize text-slate-700 last:border-r-0"
                      >
                        {col.title}
                      </div>
                    ))}
                  </div>

                  <div
                    className="relative grid"
                    style={{
                      height: gridHeight + 'px',
                      gridTemplateColumns: '48px repeat(' + cols.length + ', minmax(145px, 1fr))',
                    }}
                  >
                    <div className="pointer-events-none absolute inset-0">
                      {slots.map((s) => (
                        <div
                          key={s.m}
                          style={{ top: s.m * pxPerMin + 'px' }}
                          className="absolute right-0 left-0 flex items-center"
                        >
                          <div className="w-[48px] shrink-0 pr-1.5 text-right text-[10px] text-slate-500">
                            {s.showLabel ? s.lbl : ''}
                          </div>
                          <div className="flex-1 border-t border-slate-200/80" />
                        </div>
                      ))}
                    </div>

                    <div className="relative z-10 border-r border-[#b5c7d8] bg-[#f8fafc]" />

                    {cols.map((col) => {
                      const dayItems = profCitas.filter(col.match);
                      return (
                        <div
                          key={col.key}
                          className="relative z-10 border-r border-[#b5c7d8] last:border-r-0"
                        >
                          {dayItems.map((ct) => {
                            const dt = new Date(ct.fechaHoraInicio);
                            const minsFromH0 = (dt.getHours() + dt.getMinutes() / 60 - H0) * 60;
                            const topPx = Math.max(0, minsFromH0 * pxPerMin);
                            const boxH = Math.max(36, ct.duracionMinutos * pxPerMin - 2);
                            const endDt = new Date(
                              dt.getTime() + ct.duracionMinutos * 60000
                            );
                            const rangoTxt =
                              dt.getHours() +
                              ':' +
                              String(dt.getMinutes()).padStart(2, '0') +
                              '-' +
                              endDt.getHours() +
                              ':' +
                              String(endDt.getMinutes()).padStart(2, '0') +
                              ' (' +
                              ct.duracionMinutos +
                              ' min.)';
                            const est = ESTADO_UI[ct.estado] || ESTADO_UI.PROGRAMADA;
                            const waTxt =
                              ct.recordatoriosWa[0]?.estado ||
                              (ct.paciente.aceptaWhatsapp ? 'WA Pendiente' : 'Sin WA');
                            const isSel = sel?.id === ct.id;

                            return (
                              <button
                                key={ct.id}
                                type="button"
                                onClick={() => setSel(ct)}
                                style={{
                                  top: topPx + 1 + 'px',
                                  height: boxH + 'px',
                                  backgroundColor: ct.esRevisionTetoque ? '#fecdd3' : pal.bg,
                                  borderColor: ct.esRevisionTetoque ? '#f43f5e' : pal.border,
                                  color: pal.text,
                                }}
                                className={
                                  'absolute right-1 left-1 z-20 flex flex-col justify-between overflow-hidden rounded-xs border px-1.5 py-0.5 text-left transition hover:z-30 hover:brightness-95 ' +
                                  (isSel ? 'ring-2 ring-[#1e3a5f]' : '')
                                }
                              >
                                <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
                                  <span className="truncate font-semibold text-slate-800">
                                    {rangoTxt}
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-800">
                                    <span
                                      style={{ backgroundColor: est.dot }}
                                      className="inline-block h-2 w-2 rounded-full"
                                    />
                                    {est.label}
                                  </span>
                                </div>

                                <div className="truncate text-[11px] font-medium leading-tight text-slate-900">
                                  {ct.paciente.nombre} {ct.paciente.apellidos} - {ct.motivo}
                                  {ct.sillon ? '. ' + ct.sillon.nombre : ''}
                                </div>

                                {(ct.esRevisionTetoque || ct.paciente.alergias) && (
                                  <div className="flex flex-wrap gap-1 text-[9px] font-bold leading-none">
                                    {ct.esRevisionTetoque && (
                                      <span className="rounded bg-rose-700 px-1 py-0.5 text-white">
                                        TETOQUE
                                      </span>
                                    )}
                                    {ct.paciente.alergias && (
                                      <span className="rounded bg-amber-800 px-1 py-0.5 text-white">
                                        ALERGIA: {ct.paciente.alergias}
                                      </span>
                                    )}
                                    <span className="rounded bg-white/85 px-1 py-0.5 text-slate-700">
                                      {waTxt}
                                    </span>
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}

                    {cargando && (
                      <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/60 text-xs font-semibold text-slate-700">
                        Cargando agenda...
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </main>

        {sel && (
          <aside className="space-y-3 border-l border-[#b5c7d8] bg-[#f8fafc] p-3 lg:col-span-3">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#3b6e9c]">Detalle de cita</p>
                <h2 className="text-sm font-bold text-slate-900">
                  {sel.paciente.nombre} {sel.paciente.apellidos}
                </h2>
                <p className="text-[11px] text-slate-500">{sel.paciente.telefonoMovil}</p>
              </div>
              <button
                type="button"
                onClick={() => setSel(null)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>

            {sel.paciente.alergias && (
              <div className="rounded border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-900">
                Alerta médica — Alergia: {sel.paciente.alergias}
              </div>
            )}

            <div className="space-y-1.5 rounded border border-slate-200 bg-white p-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Fecha/hora:</span>
                <span className="font-semibold text-slate-800">
                  {new Date(sel.fechaHoraInicio).toLocaleString('es-ES', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Duración:</span>
                <span className="font-semibold text-slate-800">{sel.duracionMinutos} min</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Despacho:</span>
                <span className="font-semibold text-slate-800">
                  {sel.sillon?.nombre || 'Sin asignar'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">WhatsApp:</span>
                <span className="font-semibold text-slate-800">
                  {sel.recordatoriosWa[0]?.estado ||
                    (sel.paciente.aceptaWhatsapp ? 'PENDIENTE' : 'NO_ACEPTA')}
                </span>
              </div>
              <div className="border-t border-slate-100 pt-1.5">
                <span className="block text-slate-500">Motivo:</span>
                <span className="font-semibold text-slate-900">{sel.motivo}</span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">Estado de cita</label>
              <select
                value={sel.estado}
                onChange={(e) => onStatus(sel.id, e.target.value)}
                className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
              >
                {ESTADOS.map((st) => (
                  <option key={st} value={st}>
                    {(ESTADO_UI[st]?.label || st) + ' (' + st + ')'}
                  </option>
                ))}
              </select>
            </div>

            <a
              href={'/pacientes/' + sel.paciente.id}
              className="inline-flex w-full items-center justify-center rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Abrir ficha del paciente
            </a>
          </aside>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded border border-slate-300 bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-[#1e3a5f]">Nueva cita</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">Paciente</label>
                <select
                  value={pacId}
                  onChange={(e) => setPacId(e.target.value)}
                  required
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                >
                  {pacs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">Profesional</label>
                <select
                  value={docId}
                  onChange={(e) => setDocId(e.target.value)}
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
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
                <label className="block text-[11px] font-bold text-slate-700">Despacho</label>
                <select
                  value={silId}
                  onChange={(e) => setSilId(e.target.value)}
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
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
                <label className="block text-[11px] font-bold text-slate-700">Fecha y hora</label>
                <input
                  type="datetime-local"
                  value={ini}
                  onChange={(e) => setIni(e.target.value)}
                  required
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">Duración (min)</label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={dur}
                  onChange={(e) => setDur(Number(e.target.value))}
                  required
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">Motivo</label>
                <input
                  type="text"
                  placeholder="Ej. Consulta, Revisión, Endodoncia..."
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  required
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={tet}
                    onChange={(e) => setTet(e.target.checked)}
                    className="h-3.5 w-3.5"
                  />
                  Marcar como revisión Tetoque
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-2.5 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-8 rounded border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sav}
                  className="h-8 rounded bg-[#3b6e9c] px-4 text-xs font-semibold text-white hover:bg-[#2d587e]"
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

fs.writeFileSync(target, pageCode, 'utf8');
console.log('Actualizado correctamente:', target);