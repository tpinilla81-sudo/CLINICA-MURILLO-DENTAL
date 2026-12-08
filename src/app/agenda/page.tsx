'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/AuthGuard';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';

interface CitaItem {
  id: string;
  clinicaId?: string | null;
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
  color?: string;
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
  { bg: '#e6f3f6', border: '#0e848d', text: '#094e54' },
  { bg: '#d8ecee', border: '#4697a0', text: '#0b3a40' },
  { bg: '#eef7f9', border: '#6ba8b5', text: '#0d3b42' },
  { bg: '#cfe5ea', border: '#2e7d87', text: '#083136' },
];

const HORAS = Array.from({ length: 24 }, (_, h) => h);
const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'];

const controlStyle: React.CSSProperties = {
  height: '32px',
  padding: '0 10px',
  fontSize: '12px',
  fontWeight: 500,
  color: BRAND.ink,
  backgroundColor: BRAND.surface,
  border: `1px solid ${BRAND.borderStrong}`,
  borderRadius: '6px',
  outline: 'none',
};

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
    title: ref.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }),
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

function AgendaContenido() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(CLINICAS_INICIALES[0].id);

  const [citas, setCitas] = useState<CitaItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const [fFecha, setFFecha] = useState('');
  const [fEst, setFEst] = useState('ALL');
  const [fSillon, setFSillon] = useState('ALL');
  const [fEsp, setFEsp] = useState('ALL');

  const [vista, setVista] = useState<'VISTA_5_DIAS' | 'VISTA_DIA'>('VISTA_5_DIAS');
  const [stepMin, setStepMin] = useState<5 | 15 | 30>(15);
  const [horaInicio, setHoraInicio] = useState<number>(9);
  const [horaFin, setHoraFin] = useState<number>(20);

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

  const syncClinicaContext = useCallback(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const list: ClinicaItem[] = raw ? JSON.parse(raw) : CLINICAS_INICIALES;
      const validList = Array.isArray(list) && list.length ? list : CLINICAS_INICIALES;
      setClinicas(validList);

      const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      const activeId =
        savedActive && validList.some((c) => c.id === savedActive)
          ? savedActive
          : validList[0].id;
      setClinicaActivaId(activeId);

      const activeClinic = validList.find((c) => c.id === activeId) || validList[0];

      const savedRange = localStorage.getItem(`murillo_agenda_horario_${activeId}`);
      if (savedRange) {
        const r = JSON.parse(savedRange);
        if (typeof r.h0 === 'number' && typeof r.h1 === 'number' && r.h1 > r.h0) {
          setHoraInicio(r.h0);
          setHoraFin(r.h1);
        } else {
          setHoraInicio(activeClinic.horaInicio);
          setHoraFin(activeClinic.horaFin);
        }
        if (r.step === 5 || r.step === 15 || r.step === 30) {
          setStepMin(r.step);
        }
      } else {
        setHoraInicio(activeClinic.horaInicio);
        setHoraFin(activeClinic.horaFin);
      }

      const savedDocs = localStorage.getItem(`murillo_agenda_profesionales_${activeId}`);
      if (savedDocs) {
        const parsed = JSON.parse(savedDocs);
        if (Array.isArray(parsed)) setSelectedDocs(parsed);
      } else {
        setSelectedDocs(activeClinic.profesionales.map((p) => p.id));
      }

      setFSillon('ALL');
      setSel(null);
    } catch {}
  }, []);

  useEffect(() => {
    syncClinicaContext();
    window.addEventListener('storage', syncClinicaContext);
    window.addEventListener('murillo-clinica-changed', syncClinicaContext);
    return () => {
      window.removeEventListener('storage', syncClinicaContext);
      window.removeEventListener('murillo-clinica-changed', syncClinicaContext);
    };
  }, [syncClinicaContext]);

  const clinicaActiva = useMemo(
    () => clinicas.find((c) => c.id === clinicaActivaId) || clinicas[0],
    [clinicas, clinicaActivaId]
  );

  useEffect(() => {
    if (!clinicaActivaId) return;
    try {
      localStorage.setItem(
        `murillo_agenda_horario_${clinicaActivaId}`,
        JSON.stringify({ h0: horaInicio, h1: horaFin, step: stepMin })
      );
    } catch {}
  }, [clinicaActivaId, horaInicio, horaFin, stepMin]);

  const load = useCallback(async () => {
    if (!clinicaActivaId) return;
    setCargando(true);
    try {
      const q = new URLSearchParams();
      q.set('clinicaId', clinicaActivaId);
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
  }, [clinicaActivaId, fFecha, fEst, fSillon, vista]);

  useEffect(() => {
    load();
  }, [load]);

  const { pacs, docs, sils } = useMemo(() => {
    const pm = new Map<string, string>();
    const dm = new Map<string, { label: string; color?: string }>();
    const sm = new Map<string, string>();

    if (clinicaActiva) {
      for (const p of clinicaActiva.profesionales) {
        dm.set(p.id, { label: p.nombre, color: p.color });
      }
      for (const d of clinicaActiva.despachos) {
        sm.set(d.id, d.nombre);
      }
    }

    for (const c of citas) {
      if (c.paciente?.id) {
        pm.set(
          c.paciente.id,
          `${c.paciente.nombre || ''} ${c.paciente.apellidos || ''}`.trim()
        );
      }
      if (c.doctor?.id) {
        const prev = dm.get(c.doctor.id);
        const nombreDoc = `${c.doctor.nombre || ''} ${c.doctor.apellidos || ''}`.trim();
        dm.set(c.doctor.id, {
          label: prev?.label || nombreDoc || c.doctor.id,
          color: prev?.color,
        });
      }
      if (c.sillon?.id) {
        sm.set(c.sillon.id, c.sillon.nombre || c.sillon.id);
      }
    }

    return {
      pacs: Array.from(pm.entries()).map(([id, label]) => ({ id, label })),
      docs: Array.from(dm.entries()).map(([id, info]) => ({
        id,
        label: info.label,
        color: info.color,
      })),
      sils: Array.from(sm.entries()).map(([id, label]) => ({ id, label })),
    };
  }, [citas, clinicaActiva]);

  const citasFiltradas = useMemo(() => {
    return citas.filter((c) => {
      if (selectedDocs.length > 0 && c.doctor?.id && !selectedDocs.includes(c.doctor.id)) {
        return false;
      }
      if (fEsp !== 'ALL') {
        const textoMotivo = (c.motivo || '').toLowerCase();
        if (!textoMotivo.includes(fEsp.toLowerCase())) return false;
      }
      if (fFecha) {
        const fechaCita = dStr(new Date(c.fechaHoraInicio));
        if (vista === 'VISTA_DIA' && fechaCita !== fFecha) return false;
      }
      return true;
    });
  }, [citas, selectedDocs, fEsp, fFecha, vista]);

  const monthData = useMemo(() => buildMonthDays(fFecha), [fFecha]);
  const fiveDays = useMemo(() => getFiveDays(fFecha), [fFecha]);

  function toggleDoctor(id: string) {
    setSelectedDocs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (recordarSel && clinicaActivaId) {
        try {
          localStorage.setItem(
            `murillo_agenda_profesionales_${clinicaActivaId}`,
            JSON.stringify(next)
          );
        } catch {}
      }
      return next;
    });
  }

  function abrirNuevaCita(fechaIso?: string) {
    setSel(null);
    setPacId(pacs[0]?.id || '');
    setDocId(docs[0]?.id || '');
    setSilId(sils[0]?.id || '');
    const baseDia = fechaIso || fFecha || dStr(new Date());
    setIni(`${baseDia}T09:00`);
    setDur(30);
    setMot('');
    setTet(false);
    setMsg(null);
    setModalOpen(true);
  }

  async function guardarCita(e: React.FormEvent) {
    e.preventDefault();
    if (!pacId || !ini) {
      setMsg({ ok: false, t: 'Selecciona paciente y fecha/hora de inicio.' });
      return;
    }
    setSav(true);
    setMsg(null);
    try {
      const res = await fetch('/api/citas', {
        method: sel ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(sel ? { id: sel.id } : {}),
          clinicaId: clinicaActivaId,
          pacienteId: pacId,
          doctorId: docId || null,
          sillonId: silId || null,
          fechaHoraInicio: new Date(ini).toISOString(),
          duracionMinutos: Number(dur) || 30,
          motivo: mot.trim() || 'Consulta',
          esRevisionTetoque: tet,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setModalOpen(false);
        setMsg({ ok: true, t: sel ? 'Cita actualizada.' : 'Cita creada.' });
        await load();
      } else {
        setMsg({ ok: false, t: json.error || 'No se pudo guardar la cita.' });
      }
    } catch {
      setMsg({ ok: false, t: 'Error de red al guardar la cita.' });
    } finally {
      setSav(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: BRAND.pageBg,
        color: BRAND.ink,
        fontFamily: BRAND.font,
        padding: '16px',
      }}
    >
      <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'grid', gap: '12px' }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            backgroundColor: BRAND.surface,
            border: `1px solid ${BRAND.border}`,
            borderRadius: '8px',
            padding: '10px 14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '15px', color: BRAND.primaryDark }}>
              Agenda · {clinicaActiva?.nombre || 'Clínica'}
            </strong>
            <select
              value={clinicaActivaId}
              onChange={(e) => {
                setClinicaActivaId(e.target.value);
                try {
                  localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, e.target.value);
                  window.dispatchEvent(new Event('murillo-clinica-changed'));
                } catch {}
              }}
              style={controlStyle}
            >
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.codigo})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setVista(vista === 'VISTA_5_DIAS' ? 'VISTA_DIA' : 'VISTA_5_DIAS')}
              style={{ ...controlStyle, cursor: 'pointer', backgroundColor: BRAND.softBg }}
            >
              {vista === 'VISTA_5_DIAS' ? 'Vista 5 días' : 'Vista día'}
            </button>
            <select
              value={stepMin}
              onChange={(e) => setStepMin(Number(e.target.value) as 5 | 15 | 30)}
              style={controlStyle}
            >
              <option value={5}>Tramo 5 min</option>
              <option value={15}>Tramo 15 min</option>
              <option value={30}>Tramo 30 min</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select value={fEst} onChange={(e) => setFEst(e.target.value)} style={controlStyle}>
              <option value="ALL">Todos los estados</option>
              {ESTADOS.map((st) => (
                <option key={st} value={st}>
                  {ESTADO_UI[st]?.label || st}
                </option>
              ))}
            </select>
            <select value={fSillon} onChange={(e) => setFSillon(e.target.value)} style={controlStyle}>
              <option value="ALL">Todos los gabinetes</option>
              {sils.map((s: OpcionSimple) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => abrirNuevaCita()}
              style={{
                ...controlStyle,
                cursor: 'pointer',
                backgroundColor: BRAND.primary,
                color: '#ffffff',
                borderColor: BRAND.primaryDark,
              }}
            >
              + Nueva cita
            </button>
            <Link
              href="/clinicas"
              style={{
                ...controlStyle,
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
              }}
            >
              Clínicas
            </Link>
          </div>
        </header>

        {msg && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              backgroundColor: msg.ok ? '#ecfdf5' : '#fef2f2',
              color: msg.ok ? '#065f46' : '#991b1b',
              border: `1px solid ${msg.ok ? '#a7f3d0' : '#fecaca'}`,
            }}
          >
            {msg.t}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '12px' }}>
          <aside
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '8px',
              padding: '12px',
              display: 'grid',
              gap: '12px',
              alignContent: 'start',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  textTransform: 'capitalize',
                }}
              >
                <span>{monthData.title}</span>
                <button
                  type="button"
                  onClick={() => setFFecha(dStr(new Date()))}
                  style={{ fontSize: '11px', cursor: 'pointer' }}
                >
                  Hoy
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', fontSize: '11px' }}>
                {DIAS_SEMANA.map((d) => (
                  <span key={d} style={{ color: BRAND.muted, fontWeight: 600 }}>
                    {d}
                  </span>
                ))}
                {monthData.days.map((day) => {
                  const selected = fFecha === day.iso;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => setFFecha(day.iso)}
                      style={{
                        height: '24px',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        color: day.inMonth ? BRAND.ink : BRAND.muted,
                        backgroundColor: selected ? BRAND.primary : 'transparent',
                        fontWeight: selected ? 700 : 400,
                      }}
                    >
                      {day.day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ borderTop: `1px solid ${BRAND.border}`, paddingTop: '10px' }}>
              <button
                type="button"
                onClick={() => setOpenGroups((g) => ({ ...g, prof: !g.prof }))}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  background: 'none',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <span>Profesionales</span>
                <span>{openGroups.prof ? '−' : '+'}</span>
              </button>
              {openGroups.prof && (
                <div style={{ marginTop: '8px', display: 'grid', gap: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: BRAND.muted }}>
                    <input
                      type="checkbox"
                      checked={recordarSel}
                      onChange={(e) => setRecordarSel(e.target.checked)}
                    />
                    Recordar selección
                  </label>
                  {docs.map((doc, idx) => {
                    const palette = DOC_COLORS[idx % DOC_COLORS.length];
                    return (
                      <label
                        key={doc.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDocs.includes(doc.id)}
                          onChange={() => toggleDoctor(doc.id)}
                        />
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '2px',
                            backgroundColor: doc.color || palette.border,
                          }}
                        />
                        <span>{doc.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ borderTop: `1px solid ${BRAND.border}`, paddingTop: '10px', display: 'grid', gap: '6px' }}>
              <label style={{ fontSize: '11px', fontWeight: 600, color: BRAND.muted }}>
                Filtro por motivo / especialidad
              </label>
              <input
                type="text"
                value={fEsp === 'ALL' ? '' : fEsp}
                onChange={(e) => setFEsp(e.target.value ? e.target.value : 'ALL')}
                placeholder="Ej. revisión, endodoncia..."
                style={{ ...controlStyle, width: '100%' }}
              />
            </div>
          </aside>

          <section
            style={{
              backgroundColor: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              borderRadius: '8px',
              padding: '12px',
              overflowX: 'auto',
            }}
          >
            {cargando ? (
              <p style={{ fontSize: '12px', color: BRAND.muted }}>Cargando citas...</p>
            ) : (
              <div style={{ display: 'grid', gap: '6px' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      vista === 'VISTA_5_DIAS' ? '64px repeat(5, 1fr)' : '64px 1fr',
                    gap: '6px',
                    borderBottom: `1px solid ${BRAND.border}`,
                    paddingBottom: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                >
                  <span>Hora</span>
                  {(vista === 'VISTA_5_DIAS'
                    ? fiveDays
                    : [{ iso: fFecha || dStr(new Date()), label: fFecha || dStr(new Date()) }]
                  ).map((d) => (
                    <div key={d.iso} style={{ textAlign: 'center' }}>
                      {d.label}
                    </div>
                  ))}
                </div>

                {HORAS.filter((h) => h >= horaInicio && h <= horaFin).map((h) => (
                  <div
                    key={h}
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        vista === 'VISTA_5_DIAS' ? '64px repeat(5, 1fr)' : '64px 1fr',
                      gap: '6px',
                      minHeight: '44px',
                      borderBottom: `1px dashed ${BRAND.border}`,
                      fontSize: '11px',
                    }}
                  >
                    <span style={{ color: BRAND.muted }}>{String(h).padStart(2, '0')}:00</span>
                    {(vista === 'VISTA_5_DIAS'
                      ? fiveDays
                      : [{ iso: fFecha || dStr(new Date()), label: fFecha || dStr(new Date()) }]
                    ).map((d) => {
                      const delDia = citasFiltradas.filter((c) => {
                        const dt = new Date(c.fechaHoraInicio);
                        return dStr(dt) === d.iso && dt.getHours() === h;
                      });
                      return (
                        <div
                          key={d.iso + h}
                          onClick={() => abrirNuevaCita(d.iso)}
                          style={{
                            padding: '2px',
                            borderRadius: '4px',
                            backgroundColor: delDia.length ? BRAND.panelBg : 'transparent',
                            cursor: 'pointer',
                          }}
                        >
                          {delDia.map((c) => {
                            const dt = new Date(c.fechaHoraInicio);
                            const stUi = ESTADO_UI[c.estado] || {
                              label: c.estado,
                              dot: BRAND.primary,
                            };
                            return (
                              <div
                                key={c.id}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setSel(c);
                                  setPacId(c.paciente?.id || '');
                                  setDocId(c.doctor?.id || '');
                                  setSilId(c.sillon?.id || '');
                                  setIni(c.fechaHoraInicio.slice(0, 16));
                                  setDur(c.duracionMinutos || 30);
                                  setMot(c.motivo || '');
                                  setTet(Boolean(c.esRevisionTetoque));
                                  setModalOpen(true);
                                }}
                                style={{
                                  marginBottom: '4px',
                                  padding: '4px 6px',
                                  borderRadius: '4px',
                                  backgroundColor: BRAND.softBg,
                                  border: `1px solid ${BRAND.soft}`,
                                }}
                              >
                                <div style={{ fontWeight: 600 }}>
                                  {fmtHM(dt)} · {c.paciente?.nombre} {c.paciente?.apellidos}
                                </div>
                                <div style={{ color: BRAND.muted }}>
                                  {c.motivo} · {stUi.label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {modalOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 50,
            }}
          >
            <form
              onSubmit={guardarCita}
              style={{
                width: '100%',
                maxWidth: '460px',
                backgroundColor: BRAND.surface,
                borderRadius: '8px',
                border: `1px solid ${BRAND.border}`,
                padding: '16px',
                display: 'grid',
                gap: '10px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '15px' }}>
                {sel ? 'Editar cita' : 'Nueva cita'}
              </h2>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Paciente
                <select value={pacId} onChange={(e) => setPacId(e.target.value)} style={controlStyle}>
                  <option value="">Selecciona paciente</option>
                  {pacs.map((p: OpcionSimple) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Profesional
                <select value={docId} onChange={(e) => setDocId(e.target.value)} style={controlStyle}>
                  <option value="">Sin asignar</option>
                  {docs.map((d: OpcionSimple) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Gabinete
                <select value={silId} onChange={(e) => setSilId(e.target.value)} style={controlStyle}>
                  <option value="">Sin asignar</option>
                  {sils.map((s: OpcionSimple) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Fecha y hora de inicio
                <input
                  type="datetime-local"
                  value={ini}
                  onChange={(e) => setIni(e.target.value)}
                  style={controlStyle}
                />
              </label>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Duración (minutos)
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={dur}
                  onChange={(e) => setDur(Number(e.target.value))}
                  style={controlStyle}
                />
              </label>

              <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
                Motivo
                <input
                  type="text"
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  placeholder="Revisión, limpieza, empaste..."
                  style={controlStyle}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={tet}
                  onChange={(e) => setTet(e.target.checked)}
                />
                Revisión / retoque
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ ...controlStyle, cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sav}
                  style={{
                    ...controlStyle,
                    cursor: 'pointer',
                    backgroundColor: BRAND.primary,
                    color: '#ffffff',
                    borderColor: BRAND.primaryDark,
                  }}
                >
                  {sav ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AgendaPage() {
  return (
    <AuthGuard rolRequerido="GESTOR" seccionRequerida="agenda">
      <AgendaContenido />
    </AuthGuard>
  );
}
