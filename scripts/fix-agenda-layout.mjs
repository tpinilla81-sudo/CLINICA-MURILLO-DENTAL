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
  PROGRAMADA: { label: 'Por llegar', dot: '#2563eb' },
  CONFIRMADA_WHATSAPP: { label: 'Confirmada WA', dot: '#0d9488' },
  EN_SALA_ESPERA: { label: 'En espera', dot: '#eab308' },
  EN_GABINETE: { label: 'En consulta', dot: '#16a34a' },
  COMPLETADA: { label: 'Completada', dot: '#64748b' },
  CANCELADA: { label: 'Cancelada', dot: '#dc2626' },
  NO_PRESENTADO: { label: 'No presentado', dot: '#ea580c' },
};

const DOC_COLORS = [
  { bg: '#a8d1f5', border: '#5a9bd4', header: '#8bbde8', text: '#0f2942' },
  { bg: '#f4b6c2', border: '#d97b93', header: '#eb9bad', text: '#3b0d1b' },
  { bg: '#b7e4c7', border: '#6bbf8e', header: '#95d5b2', text: '#0b3b22' },
  { bg: '#fde2a7', border: '#e5b85c', header: '#fbd38d', text: '#3d2906' },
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
    map['NONE'] = { bg: '#d9e4f0', border: '#8fa9c4', header: '#bfd3e8', text: '#0f2942' };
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

  const pxPerMin = stepMin === 5 ? 3.1 : stepMin === 15 ? 2.1 : 1.6;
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

  const fechaFormateada = new Date(activeDate + 'T12:00:00').toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div
      style={{
        fontFamily: 'Segoe UI, Arial, sans-serif',
        fontSize: '12px',
        color: '#1e293b',
        backgroundColor: '#e6eef6',
        border: '1px solid #9eb6cf',
        borderRadius: '4px',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '6px 10px',
          backgroundColor: '#dce7f2',
          borderBottom: '1px solid #aebfd1',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px', fontWeight: 700, color: '#1b3b5c', marginRight: '4px' }}>
            Agenda
          </span>

          <select
            value={fEsp}
            onChange={(e) => setFEsp(e.target.value)}
            aria-label="Tipo"
            style={{
              height: '26px',
              padding: '0 6px',
              fontSize: '11px',
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
            }}
          >
            <option value="ALL">Consulta</option>
            <option value="Revisión">Revisión</option>
            <option value="Urgencia">Urgencia</option>
            <option value="Endodoncia">Endodoncia</option>
          </select>

          <select
            value={vista}
            onChange={(e) => setVista(e.target.value as 'VISTA_5_DIAS' | 'VISTA_DIA')}
            aria-label="Agenda"
            style={{
              height: '26px',
              padding: '0 6px',
              fontSize: '11px',
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
            }}
          >
            <option value="VISTA_5_DIAS">Agenda (5 días)</option>
            <option value="VISTA_DIA">Agenda (Día)</option>
          </select>

          <select
            value={stepMin}
            onChange={(e) => setStepMin(Number(e.target.value) as 5 | 15 | 30)}
            aria-label="Intervalo"
            style={{
              height: '26px',
              padding: '0 6px',
              fontSize: '11px',
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
            }}
          >
            <option value={5}>5 min. vis.</option>
            <option value={15}>15 min. vis.</option>
            <option value={30}>30 min. vis.</option>
          </select>

          <select
            value={fEst}
            onChange={(e) => setFEst(e.target.value)}
            aria-label="Estado"
            style={{
              height: '26px',
              padding: '0 6px',
              fontSize: '11px',
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
            }}
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS.map((st) => (
              <option key={st} value={st}>
                {ESTADO_UI[st]?.label || st}
              </option>
            ))}
          </select>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              height: '26px',
              padding: '0 7px',
              fontSize: '11px',
              fontWeight: 600,
              backgroundColor: '#fffbeb',
              border: '1px solid #f59e0b',
              borderRadius: '3px',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={soloTet}
              onChange={(e) => setSoloTet(e.target.checked)}
              style={{ margin: 0 }}
            />
            Tetoque
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              height: '26px',
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'VISTA_5_DIAS' ? -7 : -1))}
              style={{
                height: '100%',
                padding: '0 7px',
                border: 'none',
                borderRight: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              ‹
            </button>
            <input
              type="date"
              value={fFecha}
              onChange={(e) => setFFecha(e.target.value)}
              aria-label="Fecha"
              style={{
                height: '100%',
                padding: '0 6px',
                border: 'none',
                fontSize: '11px',
                fontWeight: 600,
                backgroundColor: 'transparent',
              }}
            />
            <button
              type="button"
              onClick={() => setFFecha(shiftD(activeDate, vista === 'VISTA_5_DIAS' ? 7 : 1))}
              style={{
                height: '100%',
                padding: '0 7px',
                border: 'none',
                borderLeft: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              ›
            </button>
          </div>

          <span style={{ fontSize: '11px', fontWeight: 600, color: '#334155' }}>
            {fechaFormateada}
          </span>

          <button
            type="button"
            onClick={() => setFFecha(dStr(new Date()))}
            style={{
              height: '26px',
              padding: '0 9px',
              fontSize: '11px',
              fontWeight: 600,
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              cursor: 'pointer',
            }}
          >
            Hoy
          </button>

          <button
            type="button"
            onClick={() =>
              setVista((v) => (v === 'VISTA_5_DIAS' ? 'VISTA_DIA' : 'VISTA_5_DIAS'))
            }
            style={{
              height: '26px',
              padding: '0 9px',
              fontSize: '11px',
              fontWeight: 600,
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              cursor: 'pointer',
            }}
          >
            {vista === 'VISTA_5_DIAS' ? 'Vista 5 Días ▾' : 'Vista Día ▾'}
          </button>

          <button
            type="button"
            onClick={() => openNew()}
            style={{
              height: '26px',
              padding: '0 10px',
              fontSize: '11px',
              fontWeight: 600,
              color: '#fff',
              backgroundColor: '#2b6cb0',
              border: '1px solid #1e4e8c',
              borderRadius: '3px',
              cursor: 'pointer',
            }}
          >
            + Nueva cita
          </button>
        </div>
      </div>

      {msg && (
        <div
          style={{
            padding: '6px 12px',
            fontSize: '11px',
            fontWeight: 600,
            backgroundColor: msg.ok ? '#ecfdf5' : '#fef2f2',
            color: msg.ok ? '#065f46' : '#991b1b',
            borderBottom: '1px solid #cbd5e1',
          }}
        >
          {msg.t}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: sel ? '210px 1fr 270px' : '210px 1fr',
          alignItems: 'start',
          minHeight: '640px',
        }}
      >
        <aside
          style={{
            padding: '8px',
            backgroundColor: '#f1f5f9',
            borderRight: '1px solid #aebfd1',
          }}
        >
          <div
            style={{
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              marginBottom: '8px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 6px',
                backgroundColor: '#e2e8f0',
                borderBottom: '1px solid #cbd5e1',
                fontSize: '11px',
                fontWeight: 700,
              }}
            >
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, -1))}
                style={{
                  border: '1px solid #94a3b8',
                  backgroundColor: '#fff',
                  borderRadius: '2px',
                  width: '18px',
                  height: '18px',
                  cursor: 'pointer',
                  fontSize: '11px',
                  lineHeight: 1,
                }}
              >
                ‹
              </button>
              <span style={{ textTransform: 'capitalize' }}>{monthGrid.title}</span>
              <button
                type="button"
                onClick={() => setFFecha(addMonths(activeDate, 1))}
                style={{
                  border: '1px solid #94a3b8',
                  backgroundColor: '#fff',
                  borderRadius: '2px',
                  width: '18px',
                  height: '18px',
                  cursor: 'pointer',
                  fontSize: '11px',
                  lineHeight: 1,
                }}
              >
                ›
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                textAlign: 'center',
                fontSize: '10px',
                fontWeight: 700,
                color: '#475569',
                padding: '3px 2px',
                borderBottom: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
              }}
            >
              {DIAS_SEMANA.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                gap: '1px',
                padding: '3px 2px',
                textAlign: 'center',
                fontSize: '10px',
              }}
            >
              {monthGrid.days.map((item) => {
                const isSel = item.iso === fFecha;
                const isToday = item.iso === dStr(new Date());
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => setFFecha(item.iso)}
                    style={{
                      height: '20px',
                      width: '100%',
                      border: 'none',
                      borderRadius: '2px',
                      cursor: 'pointer',
                      fontSize: '10px',
                      fontWeight: isSel || isToday ? 700 : 400,
                      backgroundColor: isSel ? '#ea580c' : isToday ? '#fef08a' : 'transparent',
                      color: isSel ? '#fff' : item.inMonth ? '#1e293b' : '#cbd5e1',
                    }}
                  >
                    {item.day}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              marginBottom: '8px',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, prof: !g.prof }))}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 7px',
                backgroundColor: '#e2e8f0',
                border: 'none',
                borderBottom: '1px solid #cbd5e1',
                fontSize: '11px',
                fontWeight: 700,
                color: '#1b3b5c',
                cursor: 'pointer',
              }}
            >
              <span>Profesionales</span>
              <span>{openGroups.prof ? '▾' : '▸'}</span>
            </button>

            {openGroups.prof && (
              <div style={{ padding: '6px 7px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '4px',
                    fontSize: '10px',
                    color: '#64748b',
                    marginBottom: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <span>Recordar selección</span>
                  <input
                    type="checkbox"
                    checked={recordarSel}
                    onChange={(e) => setRecordarSel(e.target.checked)}
                    style={{ margin: 0 }}
                  />
                </label>

                {docs.map((d, idx) => {
                  const pal = DOC_COLORS[idx % DOC_COLORS.length];
                  const checked = selectedDocs.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '11px',
                        padding: '2px 0',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDoc(d.id)}
                        style={{ margin: 0 }}
                      />
                      <span
                        style={{
                          width: '11px',
                          height: '11px',
                          flexShrink: 0,
                          backgroundColor: pal.bg,
                          border: '1px solid ' + pal.border,
                          borderRadius: '2px',
                        }}
                      />
                      <span
                        style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {d.label}
                      </span>
                    </label>
                  );
                })}
                {!docs.length && (
                  <div style={{ fontSize: '10px', color: '#94a3b8' }}>Sin profesionales</div>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              marginBottom: '8px',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, esp: !g.esp }))}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 7px',
                backgroundColor: '#e2e8f0',
                border: 'none',
                borderBottom: openGroups.esp ? '1px solid #cbd5e1' : 'none',
                fontSize: '11px',
                fontWeight: 700,
                color: '#1b3b5c',
                cursor: 'pointer',
              }}
            >
              <span>Especialidades</span>
              <span>{openGroups.esp ? '▾' : '▸'}</span>
            </button>
            {openGroups.esp && (
              <div style={{ padding: '5px' }}>
                {['ALL', 'Revisión', 'Urgencia', 'Endodoncia', 'Estética'].map((esp) => (
                  <button
                    key={esp}
                    type="button"
                    onClick={() => setFEsp(esp)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '3px 6px',
                      border: 'none',
                      borderRadius: '2px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      backgroundColor: fEsp === esp ? '#2b6cb0' : 'transparent',
                      color: fEsp === esp ? '#fff' : '#1e293b',
                    }}
                  >
                    {esp === 'ALL' ? 'Todas' : esp}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: '#fff',
              border: '1px solid #94a3b8',
              borderRadius: '3px',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, desp: !g.desp }))}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 7px',
                backgroundColor: '#e2e8f0',
                border: 'none',
                borderBottom: openGroups.desp ? '1px solid #cbd5e1' : 'none',
                fontSize: '11px',
                fontWeight: 700,
                color: '#1b3b5c',
                cursor: 'pointer',
              }}
            >
              <span>Despachos</span>
              <span>{openGroups.desp ? '▾' : '▸'}</span>
            </button>
            {openGroups.desp && (
              <div style={{ padding: '5px' }}>
                <button
                  type="button"
                  onClick={() => setFSillon('ALL')}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    padding: '3px 6px',
                    border: 'none',
                    borderRadius: '2px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    backgroundColor: fSillon === 'ALL' ? '#2b6cb0' : 'transparent',
                    color: fSillon === 'ALL' ? '#fff' : '#1e293b',
                  }}
                >
                  Todos los despachos
                </button>
                {sils.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setFSillon(s.id)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '3px 6px',
                      border: 'none',
                      borderRadius: '2px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      backgroundColor: fSillon === s.id ? '#2b6cb0' : 'transparent',
                      color: fSillon === s.id ? '#fff' : '#1e293b',
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <main style={{ padding: '8px', backgroundColor: '#ffffff', overflowX: 'auto' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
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

              const colTemplate = '46px repeat(' + cols.length + ', minmax(150px, 1fr))';

              return (
                <div
                  key={prof.id}
                  style={{
                    minWidth: '760px',
                    border: '1px solid #94a3b8',
                    borderRadius: '3px',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px',
                      backgroundColor: '#e2e8f0',
                      borderBottom: '1px solid #94a3b8',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          width: '12px',
                          height: '12px',
                          backgroundColor: '#fff',
                          border: '1px solid #64748b',
                          borderRadius: '2px',
                          display: 'inline-block',
                        }}
                      />
                      <span style={{ fontWeight: 700, fontSize: '12px', color: '#1b3b5c' }}>
                        {prof.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openNew(prof.id, activeDate, '09:00')}
                      style={{
                        padding: '2px 7px',
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: '#fff',
                        border: '1px solid #94a3b8',
                        borderRadius: '2px',
                        cursor: 'pointer',
                      }}
                    >
                      + Cita
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: colTemplate,
                      backgroundColor: '#dbe6f0',
                      borderBottom: '1px solid #94a3b8',
                    }}
                  >
                    <div
                      style={{
                        padding: '4px',
                        textAlign: 'center',
                        fontSize: '10px',
                        fontWeight: 600,
                        color: '#475569',
                        borderRight: '1px solid #94a3b8',
                      }}
                    >
                      Hora
                    </div>
                    {cols.map((col, i) => (
                      <div
                        key={col.key}
                        style={{
                          padding: '4px 6px',
                          textAlign: 'center',
                          fontSize: '11px',
                          fontWeight: 600,
                          color: '#1e293b',
                          textTransform: 'capitalize',
                          borderRight: i < cols.length - 1 ? '1px solid #94a3b8' : 'none',
                        }}
                      >
                        {col.title}
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      position: 'relative',
                      height: gridHeight + 'px',
                      display: 'grid',
                      gridTemplateColumns: colTemplate,
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        pointerEvents: 'none',
                      }}
                    >
                      {slots.map((s) => (
                        <div
                          key={s.m}
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: s.m * pxPerMin + 'px',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          <div
                            style={{
                              width: '46px',
                              flexShrink: 0,
                              paddingRight: '5px',
                              textAlign: 'right',
                              fontSize: '10px',
                              color: '#64748b',
                            }}
                          >
                            {s.showLabel ? s.lbl : ''}
                          </div>
                          <div
                            style={{
                              flex: 1,
                              borderTop: '1px solid #e2e8f0',
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        position: 'relative',
                        zIndex: 5,
                        borderRight: '1px solid #94a3b8',
                        backgroundColor: '#f8fafc',
                      }}
                    />

                    {cols.map((col, idxCol) => {
                      const dayItems = profCitas.filter(col.match);
                      return (
                        <div
                          key={col.key}
                          style={{
                            position: 'relative',
                            zIndex: 10,
                            borderRight:
                              idxCol < cols.length - 1 ? '1px solid #94a3b8' : 'none',
                          }}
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
                                  position: 'absolute',
                                  left: '2px',
                                  right: '2px',
                                  top: topPx + 1 + 'px',
                                  height: boxH + 'px',
                                  zIndex: isSel ? 30 : 20,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                  overflow: 'hidden',
                                  padding: '3px 5px',
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  borderRadius: '2px',
                                  backgroundColor: ct.esRevisionTetoque ? '#f5b7c1' : pal.bg,
                                  border:
                                    '1px solid ' +
                                    (ct.esRevisionTetoque ? '#d9536f' : pal.border),
                                  color: pal.text,
                                  boxShadow: isSel ? '0 0 0 2px #1e3a5f' : 'none',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '4px',
                                    fontSize: '10px',
                                    fontWeight: 600,
                                    lineHeight: 1.15,
                                  }}
                                >
                                  <span
                                    style={{
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {rangoTxt}
                                  </span>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      flexShrink: 0,
                                      fontSize: '10px',
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: '7px',
                                        height: '7px',
                                        borderRadius: '999px',
                                        backgroundColor: est.dot,
                                        display: 'inline-block',
                                      }}
                                    />
                                    {est.label}
                                  </span>
                                </div>

                                <div
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 500,
                                    lineHeight: 1.2,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {ct.paciente.nombre} {ct.paciente.apellidos} - {ct.motivo}
                                  {ct.sillon ? '. ' + ct.sillon.nombre : ''}
                                </div>

                                {(ct.esRevisionTetoque || ct.paciente.alergias) && (
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexWrap: 'wrap',
                                      gap: '3px',
                                      fontSize: '9px',
                                      fontWeight: 700,
                                      lineHeight: 1,
                                    }}
                                  >
                                    {ct.esRevisionTetoque && (
                                      <span
                                        style={{
                                          backgroundColor: '#b91c1c',
                                          color: '#fff',
                                          padding: '1px 4px',
                                          borderRadius: '2px',
                                        }}
                                      >
                                        TETOQUE
                                      </span>
                                    )}
                                    {ct.paciente.alergias && (
                                      <span
                                        style={{
                                          backgroundColor: '#92400e',
                                          color: '#fff',
                                          padding: '1px 4px',
                                          borderRadius: '2px',
                                        }}
                                      >
                                        ALERGIA: {ct.paciente.alergias}
                                      </span>
                                    )}
                                    <span
                                      style={{
                                        backgroundColor: 'rgba(255,255,255,0.85)',
                                        color: '#1e293b',
                                        padding: '1px 4px',
                                        borderRadius: '2px',
                                      }}
                                    >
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
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          zIndex: 40,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: 'rgba(255,255,255,0.65)',
                          fontWeight: 600,
                        }}
                      >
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
          <aside
            style={{
              padding: '10px',
              backgroundColor: '#f8fafc',
              borderLeft: '1px solid #aebfd1',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '6px',
                paddingBottom: '8px',
                marginBottom: '8px',
                borderBottom: '1px solid #cbd5e1',
              }}
            >
              <div>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#2b6cb0' }}>
                  DETALLE DE CITA
                </div>
                <div style={{ fontSize: '13px', fontWeight: 700 }}>
                  {sel.paciente.nombre} {sel.paciente.apellidos}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {sel.paciente.telefonoMovil}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSel(null)}
                style={{
                  padding: '2px 6px',
                  fontSize: '11px',
                  backgroundColor: '#fff',
                  border: '1px solid #94a3b8',
                  borderRadius: '2px',
                  cursor: 'pointer',
                }}
              >
                Cerrar
              </button>
            </div>

            {sel.paciente.alergias && (
              <div
                style={{
                  padding: '6px 8px',
                  marginBottom: '8px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fca5a5',
                  borderRadius: '3px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#991b1b',
                }}
              >
                Alerta médica — Alergia: {sel.paciente.alergias}
              </div>
            )}

            <div
              style={{
                backgroundColor: '#fff',
                border: '1px solid #cbd5e1',
                borderRadius: '3px',
                padding: '8px',
                marginBottom: '10px',
                fontSize: '11px',
              }}
            >
              <div style={{ marginBottom: '4px' }}>
                <strong>Inicio:</strong>{' '}
                {new Date(sel.fechaHoraInicio).toLocaleString('es-ES', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </div>
              <div style={{ marginBottom: '4px' }}>
                <strong>Duración:</strong> {sel.duracionMinutos} min
              </div>
              <div style={{ marginBottom: '4px' }}>
                <strong>Despacho:</strong> {sel.sillon?.nombre || 'Sin asignar'}
              </div>
              <div style={{ marginBottom: '4px' }}>
                <strong>WhatsApp:</strong>{' '}
                {sel.recordatoriosWa[0]?.estado ||
                  (sel.paciente.aceptaWhatsapp ? 'PENDIENTE' : 'NO_ACEPTA')}
              </div>
              <div>
                <strong>Motivo:</strong> {sel.motivo}
              </div>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '4px' }}>
                Cambiar estado
              </label>
              <select
                value={sel.estado}
                onChange={(e) => onStatus(sel.id, e.target.value)}
                style={{
                  width: '100%',
                  height: '28px',
                  padding: '0 6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: '#fff',
                  border: '1px solid #94a3b8',
                  borderRadius: '3px',
                }}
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
              style={{
                display: 'block',
                textAlign: 'center',
                padding: '6px 8px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#1e293b',
                backgroundColor: '#fff',
                border: '1px solid #94a3b8',
                borderRadius: '3px',
                textDecoration: 'none',
              }}
            >
              Abrir ficha del paciente
            </a>
          </aside>
        )}
      </div>

      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: '#fff',
              border: '1px solid #64748b',
              borderRadius: '4px',
              padding: '14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '8px',
                marginBottom: '10px',
                borderBottom: '1px solid #cbd5e1',
              }}
            >
              <strong style={{ fontSize: '13px', color: '#1b3b5c' }}>Nueva cita</strong>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  border: '1px solid #94a3b8',
                  backgroundColor: '#f8fafc',
                  borderRadius: '2px',
                  padding: '2px 7px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={onCreate} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                  Paciente
                </label>
                <select
                  value={pacId}
                  onChange={(e) => setPacId(e.target.value)}
                  required
                  style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
                >
                  {pacs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                    Profesional
                  </label>
                  <select
                    value={docId}
                    onChange={(e) => setDocId(e.target.value)}
                    style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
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
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                    Despacho
                  </label>
                  <select
                    value={silId}
                    onChange={(e) => setSilId(e.target.value)}
                    style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
                  >
                    <option value="">Sin asignar</option>
                    {sils.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                    Fecha y hora
                  </label>
                  <input
                    type="datetime-local"
                    value={ini}
                    onChange={(e) => setIni(e.target.value)}
                    required
                    style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                    Duración (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    step={5}
                    value={dur}
                    onChange={(e) => setDur(Number(e.target.value))}
                    required
                    style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                  Motivo
                </label>
                <input
                  type="text"
                  placeholder="Ej. Consulta, Revisión, Endodoncia..."
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  required
                  style={{ width: '100%', height: '28px', padding: '0 6px', fontSize: '11px' }}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={tet}
                  onChange={(e) => setTet(e.target.checked)}
                />
                Marcar como revisión Tetoque
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ padding: '5px 10px', fontSize: '11px', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sav}
                  style={{
                    padding: '5px 12px',
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#fff',
                    backgroundColor: '#2b6cb0',
                    border: '1px solid #1e4e8c',
                    borderRadius: '3px',
                    cursor: 'pointer',
                  }}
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
console.log('OK -> ' + target);