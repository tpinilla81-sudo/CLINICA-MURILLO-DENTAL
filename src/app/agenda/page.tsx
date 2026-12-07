'use client';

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
  recordatoriosWa?: { id: string; estado: string; tipoEnvio: string }[];
}

interface OpcionSimple {
  id: string;
  label: string;
}

const BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  soft: '#bddbe2',
  softBg: '#eef7f9',
  surface: '#ffffff',
  pageBg: '#f4f8f9',
  panelBg: '#f8fafc',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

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
  PROGRAMADA: { label: 'Por llegar', dot: '#0e848d' },
  CONFIRMADA_WHATSAPP: { label: 'Confirmada WA', dot: '#0f766e' },
  EN_SALA_ESPERA: { label: 'En espera', dot: '#d97706' },
  EN_GABINETE: { label: 'En consulta', dot: '#15803d' },
  COMPLETADA: { label: 'Completada', dot: '#6b7280' },
  CANCELADA: { label: 'Cancelada', dot: '#dc2626' },
  NO_PRESENTADO: { label: 'No presentado', dot: '#c2410c' },
};

const DOC_COLORS = [
  { bg: '#bddbe2', border: '#6ba8b5', text: '#0b3a40' },
  { bg: '#d8ecee', border: '#7eb3ba', text: '#0d3b42' },
  { bg: '#e6f2f4', border: '#92bec5', text: '#123e45' },
  { bg: '#cfe5ea', border: '#5c9aa8', text: '#083136' },
];

const HORAS = Array.from({ length: 24 }, (_, h) => h);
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

function fmtHM(d: Date) {
  return (
    String(d.getHours()).padStart(2, '0') +
    ':' +
    String(d.getMinutes()).padStart(2, '0')
  );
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

  const [vista, setVista] = useState<'VISTA_5_DIAS' | 'VISTA_DIA'>('VISTA_5_DIAS');
  const [stepMin, setStepMin] = useState<5 | 15 | 30>(15);
  const [horaInicio, setHoraInicio] = useState<number>(8);
  const [horaFin, setHoraFin] = useState<number>(21);

  const [recordarSel, setRecordarSel] = useState(true);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState({ prof: true, esp: false, desp: false });

  const [modalOpen, setModalOpen] = useState(false);
  const [sel, setSel] = useState<CitaItem | null>(null);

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
      const savedDocs = localStorage.getItem('murillo_agenda_profesionales');
      if (savedDocs) {
        const parsed = JSON.parse(savedDocs);
        if (Array.isArray(parsed) && parsed.length) setSelectedDocs(parsed);
      }
      const savedRange = localStorage.getItem('murillo_agenda_horario');
      if (savedRange) {
        const r = JSON.parse(savedRange);
        if (typeof r.h0 === 'number' && typeof r.h1 === 'number' && r.h1 > r.h0) {
          setHoraInicio(r.h0);
          setHoraFin(r.h1);
        }
        if (r.step === 5 || r.step === 15 || r.step === 30) {
          setStepMin(r.step);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'murillo_agenda_horario',
        JSON.stringify({ h0: horaInicio, h1: horaFin, step: stepMin })
      );
    } catch {}
  }, [horaInicio, horaFin, stepMin]);

  const load = useCallback(async () => {
    setCargando(true);
    try {
      const q = new URLSearchParams();
      if (fFecha && vista === 'VISTA_DIA') q.set('fecha', fFecha);
      if (fEst !== 'ALL') q.set('estado', fEst);
      if (fSillon !== 'ALL') q.set('sillonId', fSillon);
      const r = await fetch('/api/citas?' + q.toString());
      const j = await r.json();
      if (j.ok && Array.isArray(j.citas)) {
        setCitas(j.citas);
      } else {
        setCitas([]);
      }
    } catch {
      setCitas([]);
    } finally {
      setCargando(false);
    }
  }, [fFecha, fEst, fSillon, vista]);

  useEffect(() => {
    load();
  }, [load]);

  const { pacs, docs, sils } = useMemo(() => {
    const pm = new Map<string, string>();
    const dm = new Map<string, string>();
    const sm = new Map<string, string>();
    for (const c of citas) {
      if (c.paciente?.id) {
        pm.set(c.paciente.id, `${c.paciente.nombre || ''} ${c.paciente.apellidos || ''}`.trim());
      }
      if (c.doctor?.id) {
        dm.set(
          c.doctor.id,
          `${c.doctor.apellidos || ''}, ${c.doctor.nombre || ''}`.replace(/^,\s*/, '')
        );
      }
      if (c.sillon?.id) {
        sm.set(c.sillon.id, c.sillon.nombre);
      }
    }
    return {
      pacs: [...pm].map(([id, label]) => ({ id, label })) as OpcionSimple[],
      docs: [...dm].map(([id, label]) => ({ id, label })) as OpcionSimple[],
      sils: [...sm].map(([id, label]) => ({ id, label })) as OpcionSimple[],
    };
  }, [citas]);

  useEffect(() => {
    if (pacs.length && !pacId) setPacId(pacs[0].id);
    if (docs.length && !docId) setDocId(docs[0].id);
    if (sils.length && !silId) setSilId(sils[0].id);
    if (docs.length) {
      setSelectedDocs((prev) => (prev.length ? prev : docs.map((d) => d.id)));
    }
  }, [pacs, docs, sils, pacId, docId, silId]);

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
    map['NONE'] = { bg: '#bddbe2', border: '#6ba8b5', text: '#0b3a40' };
    return map;
  }, [docs]);

  const visibleDocs = useMemo(() => {
    if (!docs.length) return [{ id: 'NONE', label: 'Consulta General' }];
    if (!selectedDocs.length) return docs;
    return docs.filter((d) => selectedDocs.includes(d.id));
  }, [docs, selectedDocs]);

  const refIso = fFecha || citas[0]?.fechaHoraInicio?.slice(0, 10) || dStr(new Date());
  const activeDate = fFecha || dStr(new Date());
  const fiveDays = useMemo(() => getFiveDays(refIso), [refIso]);
  const monthGrid = useMemo(() => buildMonthDays(refIso), [refIso]);

  const totalMins = Math.max(60, (horaFin - horaInicio) * 60);

  const slots = useMemo(() => {
    const out: { m: number; lbl: string; isHour: boolean; showLabel: boolean }[] = [];
    for (let m = 0; m <= totalMins; m += stepMin) {
      const abs = horaInicio * 60 + m;
      const hh = Math.floor(abs / 60);
      const mm = abs % 60;
      out.push({
        m,
        lbl: String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'),
        isHour: mm === 0,
        showLabel: stepMin === 5 ? mm % 15 === 0 : mm === 0 || stepMin === 15,
      });
    }
    return out;
  }, [horaInicio, totalMins, stepMin]);

  const pxPerMin = stepMin === 5 ? 2.2 : stepMin === 15 ? 1.8 : 1.4;
  const gridHeight = totalMins * pxPerMin;

  const citasFiltradas = useMemo(() => {
    return citas.filter((c) => {
      const dKey = c.doctor?.id || 'NONE';
      if (docs.length && selectedDocs.length && !selectedDocs.includes(dKey)) return false;
      if (fEsp !== 'ALL') {
        const hay = `${c.motivo || ''} ${c.sillon?.nombre || ''}`.toLowerCase();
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
    const defaultHour = String(horaInicio).padStart(2, '0') + ':00';
    setIni(`${b}T${prefTime || defaultHour}`);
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
    const r = await fetch(`/api/citas/${id}/estado`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado }),
    });
    const j = await r.json();
    if (r.ok && j.ok) {
      setMsg({ ok: true, t: `Estado actualizado a ${ESTADO_UI[estado]?.label || estado}.` });
      if (sel?.id === id) setSel((p) => (p ? { ...p, estado } : null));
      await load();
    } else {
      setMsg({ ok: false, t: j.error || 'Error al cambiar estado.' });
    }
  }

  return (
    <div
      style={{
        fontFamily: BRAND.font,
        fontSize: '12px',
        color: BRAND.ink,
        backgroundColor: BRAND.surface,
        border: `1px solid ${BRAND.border}`,
        borderRadius: '6px',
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
          padding: '8px 12px',
          backgroundColor: BRAND.softBg,
          borderBottom: `1px solid ${BRAND.border}`,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '16px',
              fontWeight: 500,
              letterSpacing: '0.8px',
              color: BRAND.primary,
              marginRight: '4px',
            }}
          >
            AGENDA
          </span>

          <select
            value={fEsp}
            onChange={(e) => setFEsp(e.target.value)}
            aria-label="Tipo"
            style={{
              height: '28px',
              padding: '0 8px',
              fontSize: '11px',
              color: BRAND.ink,
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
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
            aria-label="Vista"
            style={{
              height: '28px',
              padding: '0 8px',
              fontSize: '11px',
              color: BRAND.ink,
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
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
              height: '28px',
              padding: '0 8px',
              fontSize: '11px',
              color: BRAND.ink,
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
            }}
          >
            <option value={5}>5 min. vis.</option>
            <option value={15}>15 min. vis.</option>
            <option value={30}>30 min. vis.</option>
          </select>

          <label
            style={{
              display: 'inline-flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '4px',
              margin: 0,
              fontSize: '11px',
              fontWeight: 500,
              color: BRAND.muted,
            }}
          >
            <span>Horario:</span>
            <select
              value={horaInicio}
              onChange={(e) => {
                const nh0 = Number(e.target.value);
                setHoraInicio(nh0);
                if (nh0 >= horaFin) setHoraFin(Math.min(24, nh0 + 1));
              }}
              aria-label="Hora inicio"
              style={{
                height: '28px',
                padding: '0 6px',
                fontSize: '11px',
                color: BRAND.ink,
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '4px',
              }}
            >
              {HORAS.filter((h) => h < 23).map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
            <span>a</span>
            <select
              value={horaFin}
              onChange={(e) => {
                const nh1 = Number(e.target.value);
                setHoraFin(nh1);
                if (nh1 <= horaInicio) setHoraInicio(Math.max(0, nh1 - 1));
              }}
              aria-label="Hora fin"
              style={{
                height: '28px',
                padding: '0 6px',
                fontSize: '11px',
                color: BRAND.ink,
                backgroundColor: BRAND.surface,
                border: `1px solid ${BRAND.borderStrong}`,
                borderRadius: '4px',
              }}
            >
              {HORAS.filter((h) => h > horaInicio).map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
              <option value={24}>24:00</option>
            </select>
          </label>

          <select
            value={fEst}
            onChange={(e) => setFEst(e.target.value)}
            aria-label="Estado"
            style={{
              height: '28px',
              padding: '0 8px',
              fontSize: '11px',
              color: BRAND.ink,
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
            }}
          >
            <option value="ALL">Todos los estados</option>
            {ESTADOS.map((st) => (
              <option key={st} value={st}>
                {ESTADO_UI[st]?.label || st}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          {cargando && (
            <span style={{ fontSize: '11px', color: BRAND.muted, marginRight: '4px' }}>
              Cargando...
            </span>
          )}

          <input
            type="date"
            value={fFecha}
            onChange={(e) => setFFecha(e.target.value)}
            aria-label="Fecha"
            style={{
              height: '28px',
              padding: '0 8px',
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 500,
              color: BRAND.ink,
              backgroundColor: BRAND.surface,
            }}
          />

          <button
            type="button"
            onClick={() => setFFecha(dStr(new Date()))}
            style={{
              height: '28px',
              padding: '0 10px',
              fontSize: '11px',
              fontWeight: 500,
              backgroundColor: BRAND.surface,
              color: BRAND.ink,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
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
              height: '28px',
              padding: '0 10px',
              fontSize: '11px',
              fontWeight: 500,
              backgroundColor: BRAND.surface,
              color: BRAND.ink,
              border: `1px solid ${BRAND.borderStrong}`,
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            {vista === 'VISTA_5_DIAS' ? 'Vista 5 Días ▾' : 'Vista Día ▾'}
          </button>

          <button
            type="button"
            onClick={() => openNew()}
            style={{
              height: '28px',
              padding: '0 12px',
              fontSize: '11px',
              fontWeight: 500,
              color: '#ffffff',
              backgroundColor: BRAND.primary,
              border: `1px solid ${BRAND.primaryDark}`,
              borderRadius: '4px',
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
            fontWeight: 500,
            backgroundColor: msg.ok ? BRAND.softBg : '#fef2f2',
            color: msg.ok ? BRAND.primaryDark : '#991b1b',
            borderBottom: `1px solid ${BRAND.border}`,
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
            backgroundColor: BRAND.panelBg,
            borderRight: `1px solid ${BRAND.border}`,
          }}
        >
          <div
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '4px',
              marginBottom: '8px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '5px 6px',
                backgroundColor: BRAND.softBg,
                borderBottom: `1px solid ${BRAND.border}`,
                fontSize: '11px',
                fontWeight: 600,
                color: BRAND.primary,
                textTransform: 'capitalize',
              }}
            >
              <span>{monthGrid.title}</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                textAlign: 'center',
                fontSize: '10px',
                fontWeight: 600,
                color: BRAND.muted,
                padding: '3px 2px',
                borderBottom: `1px solid ${BRAND.border}`,
                backgroundColor: BRAND.panelBg,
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
                      padding: 0,
                      border: 'none',
                      borderRadius: '3px',
                      cursor: 'pointer',
                      fontSize: '10px',
                      fontWeight: isSel || isToday ? 600 : 400,
                      backgroundColor: isSel
                        ? BRAND.primary
                        : isToday
                          ? BRAND.soft
                          : 'transparent',
                      color: isSel ? '#ffffff' : item.inMonth ? BRAND.ink : '#cbd5e1',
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
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '4px',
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
                padding: '6px 8px',
                backgroundColor: BRAND.softBg,
                color: BRAND.primary,
                border: 'none',
                borderBottom: `1px solid ${BRAND.border}`,
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span>Profesionales</span>
              <span>{openGroups.prof ? '▾' : '▸'}</span>
            </button>

            {openGroups.prof && (
              <div style={{ padding: '6px 8px' }}>
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '4px',
                    fontSize: '10px',
                    color: BRAND.muted,
                    marginBottom: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <span>Recordar selección</span>
                  <input
                    type="checkbox"
                    checked={recordarSel}
                    onChange={(e) => setRecordarSel(e.target.checked)}
                    style={{ margin: 0, width: '13px', height: '13px' }}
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
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '11px',
                        padding: '2px 0',
                        margin: 0,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDoc(d.id)}
                        style={{ margin: 0, width: '13px', height: '13px' }}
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
                  <div style={{ fontSize: '10px', color: BRAND.muted }}>Sin profesionales</div>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '4px',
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
                padding: '6px 8px',
                backgroundColor: BRAND.softBg,
                color: BRAND.primary,
                border: 'none',
                borderBottom: openGroups.esp ? `1px solid ${BRAND.border}` : 'none',
                fontSize: '11px',
                fontWeight: 600,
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
                      padding: '4px 6px',
                      height: 'auto',
                      border: 'none',
                      borderRadius: '3px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      backgroundColor: fEsp === esp ? BRAND.primary : 'transparent',
                      color: fEsp === esp ? '#ffffff' : BRAND.ink,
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
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '4px',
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
                padding: '6px 8px',
                backgroundColor: BRAND.softBg,
                color: BRAND.primary,
                border: 'none',
                borderBottom: openGroups.desp ? `1px solid ${BRAND.border}` : 'none',
                fontSize: '11px',
                fontWeight: 600,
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
                    padding: '4px 6px',
                    height: 'auto',
                    border: 'none',
                    borderRadius: '3px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    backgroundColor: fSillon === 'ALL' ? BRAND.primary : 'transparent',
                    color: fSillon === 'ALL' ? '#ffffff' : BRAND.ink,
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
                      padding: '4px 6px',
                      height: 'auto',
                      border: 'none',
                      borderRadius: '3px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      backgroundColor: fSillon === s.id ? BRAND.primary : 'transparent',
                      color: fSillon === s.id ? '#ffffff' : BRAND.ink,
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
<main style={{ padding: '8px', backgroundColor: BRAND.surface, overflowX: 'auto' }}>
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

              const colTemplate = '58px repeat(' + cols.length + ', minmax(150px, 1fr))';

              return (
                <div
                  key={prof.id}
                  style={{
                    minWidth: '760px',
                    border: `1px solid ${BRAND.borderStrong}`,
                    borderRadius: '4px',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 8px',
                      backgroundColor: BRAND.softBg,
                      borderBottom: `1px solid ${BRAND.borderStrong}`,
                    }}
                  >
                    <span
                      style={{
                        width: '12px',
                        height: '12px',
                        backgroundColor: pal.bg,
                        border: '1px solid ' + pal.border,
                        borderRadius: '2px',
                        display: 'inline-block',
                      }}
                    />
                    <span style={{ fontWeight: 600, fontSize: '12px', color: BRAND.primary }}>
                      {prof.label}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: colTemplate,
                      backgroundColor: BRAND.panelBg,
                      borderBottom: `1px solid ${BRAND.borderStrong}`,
                    }}
                  >
                    <div
                      style={{
                        padding: '5px 4px',
                        textAlign: 'center',
                        fontSize: '10px',
                        fontWeight: 600,
                        color: BRAND.muted,
                        borderRight: `1px solid ${BRAND.borderStrong}`,
                      }}
                    >
                      Hora
                    </div>
                    {cols.map((col, i) => (
                      <div
                        key={col.key}
                        style={{
                          padding: '5px 6px',
                          textAlign: 'center',
                          fontSize: '11px',
                          fontWeight: 600,
                          color: BRAND.ink,
                          textTransform: 'capitalize',
                          borderRight:
                            i < cols.length - 1 ? `1px solid ${BRAND.borderStrong}` : 'none',
                        }}
                      >
                        {col.title}
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      position: 'relative',
                      height: gridHeight + 10 + 'px',
                      paddingTop: '6px',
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
                            top: 6 + s.m * pxPerMin + 'px',
                            left: 0,
                            right: 0,
                            borderTop: s.isHour
                              ? `1px solid ${BRAND.borderStrong}`
                              : `1px dotted ${BRAND.border}`,
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              width: '58px',
                              paddingLeft: '6px',
                              fontSize: '10px',
                              color: s.isHour ? BRAND.ink : BRAND.muted,
                              fontWeight: s.isHour ? 600 : 400,
                              transform: 'translateY(2px)',
                            }}
                          >
                            {s.showLabel ? s.lbl : ''}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div style={{ borderRight: `1px solid ${BRAND.borderStrong}` }} />

                    {cols.map((col, idxCol) => {
                      const dayCitas = profCitas.filter(col.match);
                      return (
                        <div
                          key={col.key}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const relY = Math.max(0, e.clientY - rect.top - 6);
                            const minsFromStart =
                              Math.floor(relY / pxPerMin / stepMin) * stepMin;
                            const absMin = horaInicio * 60 + minsFromStart;
                            const hh = String(Math.floor(absMin / 60)).padStart(2, '0');
                            const mm = String(absMin % 60).padStart(2, '0');
                            openNew(prof.id, col.key, `${hh}:${mm}`);
                          }}
                          title="Clic para crear cita en este tramo"
                          style={{
                            position: 'relative',
                            borderRight:
                              idxCol < cols.length - 1
                                ? `1px solid ${BRAND.borderStrong}`
                                : 'none',
                            cursor: 'pointer',
                          }}
                        >
                          {dayCitas.map((c) => {
                            const startDt = new Date(c.fechaHoraInicio);
                            const startMins =
                              startDt.getHours() * 60 +
                              startDt.getMinutes() -
                              horaInicio * 60;
                            const topPx = 6 + startMins * pxPerMin;
                            const heightPx = Math.max(
                              20,
                              (c.duracionMinutos || 15) * pxPerMin
                            );
                            const stUi = ESTADO_UI[c.estado] || {
                              label: c.estado,
                              dot: BRAND.muted,
                            };

                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setSel(c);
                                }}
                                style={{
                                  position: 'absolute',
                                  top: topPx + 'px',
                                  left: '3px',
                                  right: '3px',
                                  height: heightPx + 'px',
                                  padding: '3px 6px',
                                  textAlign: 'left',
                                  backgroundColor: pal.bg,
                                  color: pal.text,
                                  border: '1px solid ' + pal.border,
                                  borderRadius: '3px',
                                  fontSize: '11px',
                                  lineHeight: 1.25,
                                  overflow: 'hidden',
                                  cursor: 'pointer',
                                  zIndex: 2,
                                }}
                              >
                                <div
                                  style={{
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {fmtHM(startDt)} · {c.paciente.nombre} {c.paciente.apellidos}
                                </div>
                                <div
                                  style={{
                                    fontSize: '10px',
                                    opacity: 0.9,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {c.motivo} · {stUi.label}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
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
              backgroundColor: BRAND.panelBg,
              borderLeft: `1px solid ${BRAND.border}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
              }}
            >
              <strong style={{ fontSize: '13px', color: BRAND.primary }}>Detalle de cita</strong>
              <button
                type="button"
                onClick={() => setSel(null)}
                style={{
                  height: '24px',
                  padding: '0 8px',
                  fontSize: '11px',
                  backgroundColor: BRAND.surface,
                  color: BRAND.ink,
                  border: `1px solid ${BRAND.borderStrong}`,
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                Cerrar
              </button>
            </div>

            <div style={{ marginBottom: '8px', fontSize: '12px' }}>
              <div>
                <strong>Paciente:</strong> {sel.paciente.nombre} {sel.paciente.apellidos}
              </div>
              <div>
                <strong>Teléfono:</strong> {sel.paciente.telefonoMovil}
              </div>
              <div>
                <strong>Motivo:</strong> {sel.motivo}
              </div>
              <div>
                <strong>Duración:</strong> {sel.duracionMinutos} min
              </div>
              {sel.paciente.alergias && (
                <div style={{ color: '#b91c1c', marginTop: '4px' }}>
                  <strong>Alergias:</strong> {sel.paciente.alergias}
                </div>
              )}
            </div>

            <div style={{ marginTop: '10px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, marginBottom: '4px' }}>
                Cambiar estado:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {ESTADOS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onStatus(sel.id, st)}
                    style={{
                      height: '24px',
                      padding: '0 7px',
                      fontSize: '10px',
                      backgroundColor: sel.estado === st ? BRAND.primary : BRAND.surface,
                      color: sel.estado === st ? '#ffffff' : BRAND.ink,
                      border: `1px solid ${BRAND.borderStrong}`,
                      borderRadius: '3px',
                      cursor: 'pointer',
                    }}
                  >
                    {ESTADO_UI[st]?.label || st}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: BRAND.surface,
              borderRadius: '8px',
              border: `1px solid ${BRAND.borderStrong}`,
              padding: '16px',
            }}
          >
            <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: BRAND.primary }}>
              Nueva cita
            </h3>
            <form
              onSubmit={onCreate}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <label style={{ margin: 0 }}>
                Paciente
                <select value={pacId} onChange={(e) => setPacId(e.target.value)} required>
                  {pacs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ margin: 0 }}>
                Profesional
                <select value={docId} onChange={(e) => setDocId(e.target.value)}>
                  <option value="">Sin asignar</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ margin: 0 }}>
                Despacho / Sillón
                <select value={silId} onChange={(e) => setSilId(e.target.value)}>
                  <option value="">Sin asignar</option>
                  {sils.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ margin: 0 }}>
                Fecha y hora inicio
                <input
                  type="datetime-local"
                  value={ini}
                  onChange={(e) => setIni(e.target.value)}
                  required
                />
              </label>

              <label style={{ margin: 0 }}>
                Duración (minutos)
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={dur}
                  onChange={(e) => setDur(Number(e.target.value))}
                  required
                />
              </label>

              <label style={{ margin: 0 }}>
                Motivo
                <input
                  type="text"
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  placeholder="Ej. Revisión, Endodoncia..."
                  required
                />
              </label>

              <label
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  margin: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={tet}
                  onChange={(e) => setTet(e.target.checked)}
                />
                <span>Revisión / retoque</span>
              </label>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '8px',
                  marginTop: '6px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{
                    backgroundColor: BRAND.panelBg,
                    color: BRAND.ink,
                    border: `1px solid ${BRAND.borderStrong}`,
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sav}
                  style={{
                    backgroundColor: BRAND.primary,
                    color: '#ffffff',
                    border: `1px solid ${BRAND.primaryDark}`,
                  }}
                >
                  {sav ? 'Guardando...' : 'Guardar cita'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
