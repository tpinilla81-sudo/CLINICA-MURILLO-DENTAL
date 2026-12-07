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
        pm.set(c.paciente.id, `${c.paciente.nombre || ''} ${c.paciente.apellidos || ''}`.trim());
      }
      if (c.doctor?.id) {
        const prev = dm.get(c.
