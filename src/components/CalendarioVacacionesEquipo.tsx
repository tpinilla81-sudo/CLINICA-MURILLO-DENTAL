'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Calendario anual de vacaciones y ausencias de TODO el equipo, integrado en
 * la sección Profesionales como subsección «Calendario de vacaciones».
 *
 * - Año completo (del actual hasta 2050) en 12 mini-calendarios, igual que el
 *   calendario de festivos: cada día muestra UN PUNTO DE COLOR por profesional
 *   ausente y el fondo se "calienta" según cuántos coinciden ese día.
 * - Al poner el ratón sobre un día aparece un bocadillo (custom, no title)
 *   con la fecha, quién está ausente (tipo y rango de cada uno) y una línea
 *   «Coinciden N profesionales» cuando hay solapamientos.
 * - Edición A GOLPE DE CLIC o ARRASTRANDO: se elige el profesional y el tipo
 *   (Vacaciones / Baja / Asunto propio / Formación / Quitar) y los días se
 *   pintan o se quitan al instante. Clic sobre un día ya pintado de ese tipo
 *   lo quita. El guardado es optimista y va ENCOLADO POR PROFESIONAL para que
 *   el servidor siempre fusione en orden (arrastrar una semana = 1 periodo).
 * - API: GET /api/ausencias (ventana del año) y PATCH /api/ausencias con
 *   { usuarioId, accion: 'PINTAR'|'BORRAR', fecha, tipo? }.
 */

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const DIAS_CABECERA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const ANIO_FINAL = 2050;

type Modo = 'VACACIONES' | 'BAJA_MEDICA' | 'ASUNTO_PROPIO' | 'FORMACION' | 'QUITAR';

const MODOS: { id: Modo; etiqueta: string; color: string; fondo: string; borde: string }[] = [
  { id: 'VACACIONES', etiqueta: 'Vacaciones', color: '#b45309', fondo: '#fffbeb', borde: '#fde68a' },
  { id: 'BAJA_MEDICA', etiqueta: 'Baja médica', color: '#b91c1c', fondo: '#fef2f2', borde: '#fecaca' },
  { id: 'ASUNTO_PROPIO', etiqueta: 'Asunto propio', color: '#0369a1', fondo: '#e0f2fe', borde: '#bae6fd' },
  { id: 'FORMACION', etiqueta: 'Formación', color: '#15803d', fondo: '#f0fdf4', borde: '#bbf7d0' },
  { id: 'QUITAR', etiqueta: 'Quitar', color: '#475569', fondo: '#f1f5f9', borde: '#cbd5e1' },
];

const ETIQUETAS_TIPO: Record<string, string> = {
  VACACIONES: 'Vacaciones',
  BAJA_MEDICA: 'Baja médica',
  ASUNTO_PROPIO: 'Asunto propio',
  FORMACION: 'Formación',
};

interface Profesional {
  id: string;
  nombre: string;
  activo: boolean;
}

interface AusenciaUI {
  id: string;
  usuarioId: string;
  usuarioNombre: string;
  tipo: string;
  tipoEtiqueta: string;
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD
  estado: string;
  motivo: string | null;
}

interface OpPendiente {
  usuarioId: string;
  accion: 'PINTAR' | 'BORRAR';
  iso: string;
  tipo: string | null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDe(anio: number, mes: number, dia: number): string {
  return `${anio}-${pad(mes + 1)}-${pad(dia)}`;
}

function isoHoy(): string {
  const d = new Date();
  return isoDe(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Suma N días naturales a un YYYY-MM-DD (aritmética local, sin UTC). */
function sumarDiasISO(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(y, m - 1, d + n);
  return `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`;
}

/** Días naturales entre dos fechas ISO (inclusive el propio día). */
function diasEntreISO(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const dif = new Date(by, bm - 1, bd).getTime() - new Date(ay, am - 1, ad).getTime();
  return Math.round(dif / 86400000);
}

function formatearCorta(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
  });
}

function formatearLarga(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const HOY_ISO = isoHoy();

/** Color estable de un profesional a partir de su id (paleta fija). */
function colorDeId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360}, 55%, 40%)`;
}

export function CalendarioVacacionesEquipo({ profesionales }: { profesionales: Profesional[] }) {
  const anioActual = new Date().getFullYear();

  const [anio, setAnio] = useState<number>(anioActual);
  const [ausencias, setAusencias] = useState<AusenciaUI[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [enVuelo, setEnVuelo] = useState(0);
  const [modo, setModo] = useState<Modo>('VACACIONES');
  const [profesionalId, setProfesionalId] = useState<string>('');
  const [hoverIso, setHoverIso] = useState<string | null>(null);

  const activos = useMemo(() => profesionales.filter((p) => p.activo), [profesionales]);

  useEffect(() => {
    if (activos.length === 0) {
      setProfesionalId('');
      return;
    }
    if (!activos.some((p) => p.id === profesionalId)) setProfesionalId(activos[0].id);
  }, [activos, profesionalId]);

  // Espejo síncrono de `ausencias` para que clics/arrastres rápidos lean el
  // estado real aunque React aún no haya repintado.
  const ausenciasRef = useRef<AusenciaUI[]>([]);
  const anioRef = useRef(anio);
  useEffect(() => {
    anioRef.current = anio;
  }, [anio]);

  function mutarAusencias(fn: (prev: AusenciaUI[]) => AusenciaUI[]): void {
    const nuevo = fn(ausenciasRef.current);
    ausenciasRef.current = nuevo;
    setAusencias(nuevo);
  }

  const cargar = useCallback(async () => {
    setCargando(true);
    const desde = `${anioRef.current}-01-01`;
    const hasta = `${anioRef.current}-12-31`;
    try {
      const res = await fetch(`/api/ausencias?desde=${desde}&hasta=${hasta}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as { ok: boolean; ausencias?: AusenciaUI[] };
      const lista = data.ok && Array.isArray(data.ausencias) ? data.ausencias : [];
      ausenciasRef.current = lista;
      setAusencias(lista);
    } catch {
      ausenciasRef.current = [];
      setAusencias([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [anio, cargar]);

  // ── Cola de guardado por profesional (evita carreras) ────────────────────
  // Cada PATCH se encadena a la petición anterior DEL MISMO profesional: el
  // servidor siempre ve los días en orden y fusiona bien. Las operaciones aún
  // sin responder se guardan en `pendientesRef` para re-aplicarlas sobre la
  // respuesta del servidor (estado visual = realidad + pendientes).
  const colasRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendientesRef = useRef<OpPendiente[]>([]);
  const tmpContador = useRef(0);

  const pintandoRef = useRef(false); // botón del ratón pulsado
  const trazoDiasRef = useRef(new Set<string>()); // días ya procesados en el trazo
  const intentoRef = useRef<'PINTAR' | 'BORRAR'>('PINTAR');

  // Colores estables por profesional (memoizado: sin refs mutables en render).
  const coloresMapa = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const p of profesionales) mapa.set(p.id, colorDeId(p.id));
    for (const a of ausencias) {
      if (!mapa.has(a.usuarioId)) mapa.set(a.usuarioId, colorDeId(a.usuarioId));
    }
    return mapa;
  }, [profesionales, ausencias]);
  const colorDe = useCallback(
    (id: string): string => coloresMapa.get(id) ?? colorDeId(id),
    [coloresMapa]
  );

  /** ¿El profesional seleccionado ya tiene el tipo activo ese día? */
  function cubiertoPorSeleccion(iso: string): boolean {
    if (!profesionalId || modo === 'QUITAR') return false;
    return ausenciasRef.current.some(
      (a) =>
        a.usuarioId === profesionalId &&
        a.tipo === modo &&
        a.fechaInicio <= iso &&
        a.fechaFin >= iso
    );
  }

  /** Transformación local optimista de PINTAR (día suelto; el servidor fusiona). */
  function pintarLocal(prev: AusenciaUI[], op: OpPendiente): AusenciaUI[] {
    const ya = prev.some(
      (a) =>
        a.usuarioId === op.usuarioId &&
        a.tipo === op.tipo &&
        a.fechaInicio <= op.iso &&
        a.fechaFin >= op.iso
    );
    if (ya) return prev;
    const nombre =
      profesionales.find((p) => p.id === op.usuarioId)?.nombre || 'Profesional';
    return [
      ...prev,
      {
        id: `tmp-${tmpContador.current++}`,
        usuarioId: op.usuarioId,
        usuarioNombre: nombre,
        tipo: op.tipo || 'VACACIONES',
        tipoEtiqueta: ETIQUETAS_TIPO[op.tipo || 'VACACIONES'] || op.tipo || '',
        fechaInicio: op.iso,
        fechaFin: op.iso,
        estado: 'APROBADA',
        motivo: null,
      },
    ];
  }

  /** Transformación local optimista de BORRAR (recorta el día del rango). */
  function recortarLocal(
    prev: AusenciaUI[],
    usuarioId: string,
    iso: string,
    soloTipo: string | null
  ): AusenciaUI[] {
    const resultado: AusenciaUI[] = [];
    for (const a of prev) {
      const aplica =
        a.usuarioId === usuarioId &&
        (!soloTipo || a.tipo === soloTipo) &&
        a.fechaInicio <= iso &&
        a.fechaFin >= iso;
      if (!aplica) {
        resultado.push(a);
        continue;
      }
      if (a.fechaInicio === iso && a.fechaFin === iso) continue; // día exacto: fuera
      if (a.fechaInicio === iso) {
        resultado.push({ ...a, fechaInicio: sumarDiasISO(iso, 1) });
        continue;
      }
      if (a.fechaFin === iso) {
        resultado.push({ ...a, fechaFin: sumarDiasISO(iso, -1) });
        continue;
      }
      // Día intermedio: el periodo se divide en dos.
      resultado.push({ ...a, id: `${a.id}-i`, fechaFin: sumarDiasISO(iso, -1) });
      resultado.push({ ...a, id: `${a.id}-d`, fechaInicio: sumarDiasISO(iso, 1) });
    }
    return resultado;
  }

  /** Sustituye las ausencias de un profesional por la respuesta del servidor,
   *  re-aplicando encima las ediciones optimistas aún en cola. */
  function conciliarUsuario(usuarioId: string, reales: AusenciaUI[]): void {
    const desde = `${anioRef.current}-01-01`;
    const hasta = `${anioRef.current}-12-31`;
    let base = reales.filter((a) => a.fechaFin >= desde && a.fechaInicio <= hasta);
    for (const op of pendientesRef.current) {
      if (op.usuarioId !== usuarioId) continue;
      base =
        op.accion === 'PINTAR'
          ? pintarLocal(base, op)
          : recortarLocal(base, op.usuarioId, op.iso, op.tipo);
    }
    mutarAusencias((prev) => [
      ...prev.filter((a) => a.usuarioId !== usuarioId),
      ...base,
    ]);
  }

  async function enviarOp(op: OpPendiente): Promise<void> {
    try {
      const res = await fetch('/api/ausencias', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuarioId: op.usuarioId,
          accion: op.accion,
          fecha: op.iso,
          tipo: op.tipo ?? undefined,
          desde: `${anioRef.current}-01-01`,
          hasta: `${anioRef.current}-12-31`,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; ausencias?: AusenciaUI[] };
      if (data.ok && Array.isArray(data.ausencias)) {
        pendientesRef.current = pendientesRef.current.filter((o) => o !== op);
        conciliarUsuario(op.usuarioId, data.ausencias);
      } else {
        pendientesRef.current = pendientesRef.current.filter((o) => o !== op);
        setMensaje(data.error || 'No se pudo actualizar el calendario de ausencias.');
        await cargar();
      }
    } catch {
      pendientesRef.current = pendientesRef.current.filter((o) => o !== op);
      setMensaje('Error de red al actualizar las ausencias.');
      await cargar();
    } finally {
      setEnVuelo((n) => Math.max(0, n - 1));
    }
  }

  function encolarOp(op: OpPendiente): void {
    pendientesRef.current.push(op);
    mutarAusencias((prev) =>
      op.accion === 'PINTAR'
        ? pintarLocal(prev, op)
        : recortarLocal(prev, op.usuarioId, op.iso, op.tipo)
    );
    setMensaje(null);
    setEnVuelo((n) => n + 1);

    const previa = colasRef.current.get(op.usuarioId) ?? Promise.resolve();
    const tarea = previa.then(() => enviarOp(op));
    colasRef.current.set(op.usuarioId, tarea);
    void tarea.finally(() => {
      if (colasRef.current.get(op.usuarioId) === tarea) colasRef.current.delete(op.usuarioId);
    });
  }

  function encolarPintado(iso: string, tipo: string): void {
    encolarOp({ usuarioId: profesionalId, accion: 'PINTAR', iso, tipo });
  }

  function encolarBorrado(iso: string, tipo: string | null): void {
    encolarOp({ usuarioId: profesionalId, accion: 'BORRAR', iso, tipo });
  }

  // ── Clic y arrastre ──────────────────────────────────────────────────────

  /** Clic sencillo: alterna el día con el tipo activo del profesional activo. */
  function aplicarDia(iso: string): void {
    if (!profesionalId) {
      setMensaje('No hay profesionales activos sobre los que pintar.');
      return;
    }
    if (modo === 'QUITAR') {
      encolarBorrado(iso, null);
      return;
    }
    if (cubiertoPorSeleccion(iso)) encolarBorrado(iso, modo);
    else encolarPintado(iso, modo);
  }

  /** Pulsa un día: decide si el trazo pinta o borra y aplica el primero. */
  function iniciarTrazo(iso: string): void {
    if (!profesionalId) {
      setMensaje('No hay profesionales activos sobre los que pintar.');
      return;
    }
    pintandoRef.current = true;
    trazoDiasRef.current.clear();
    trazoDiasRef.current.add(iso);
    if (modo === 'QUITAR') {
      intentoRef.current = 'BORRAR';
      encolarBorrado(iso, null);
      return;
    }
    if (cubiertoPorSeleccion(iso)) {
      intentoRef.current = 'BORRAR';
      encolarBorrado(iso, modo);
    } else {
      intentoRef.current = 'PINTAR';
      encolarPintado(iso, modo);
    }
  }

  /** El ratón entra en un día durante un arrastre: repite la intención. */
  function entrarDia(iso: string): void {
    if (pintandoRef.current && !trazoDiasRef.current.has(iso)) {
      trazoDiasRef.current.add(iso);
      if (intentoRef.current === 'PINTAR') encolarPintado(iso, modo);
      else encolarBorrado(iso, modo === 'QUITAR' ? null : modo);
    }
  }

  // Soltar el botón del ratón termina el arrastre (aunque sea fuera).
  useEffect(() => {
    const fin = () => {
      pintandoRef.current = false;
    };
    window.addEventListener('mouseup', fin);
    window.addEventListener('blur', fin);
    return () => {
      window.removeEventListener('mouseup', fin);
      window.removeEventListener('blur', fin);
    };
  }, []);

  // ── Derivados de render ──────────────────────────────────────────────────

  /** Mapa día → ausencias que lo cubren (deduplicado por profesional). */
  const porDia = useMemo(() => {
    const mapa = new Map<string, AusenciaUI[]>();
    const desde = `${anio}-01-01`;
    const hasta = `${anio}-12-31`;
    for (const a of ausencias) {
      if (a.fechaFin < desde || a.fechaInicio > hasta) continue;
      const ini = a.fechaInicio < desde ? desde : a.fechaInicio;
      const fin = a.fechaFin > hasta ? hasta : a.fechaFin;
      let iso = ini;
      let vueltas = 0;
      while (iso <= fin && vueltas < 400) {
        const lista = mapa.get(iso) || [];
        if (!lista.some((x) => x.usuarioId === a.usuarioId)) lista.push(a);
        mapa.set(iso, lista);
        iso = sumarDiasISO(iso, 1);
        vueltas++;
      }
    }
    return mapa;
  }, [ausencias, anio]);

  /** Resumen por profesional para la leyenda (días naturales en el año,
   *  con desglose por tipo de ausencia). */
  const resumenProfesionales = useMemo(() => {
    const desde = `${anio}-01-01`;
    const hasta = `${anio}-12-31`;
    const porUsuario = new Map<
      string,
      { nombre: string; dias: number; periodos: number; porTipo: Record<string, number> }
    >();
    for (const a of ausencias) {
      if (a.fechaFin < desde || a.fechaInicio > hasta) continue;
      const ini = a.fechaInicio < desde ? desde : a.fechaInicio;
      const fin = a.fechaFin > hasta ? hasta : a.fechaFin;
      const dias = diasEntreISO(ini, fin) + 1;
      const previo =
        porUsuario.get(a.usuarioId) || {
          nombre: a.usuarioNombre || 'Profesional',
          dias: 0,
          periodos: 0,
          porTipo: {} as Record<string, number>,
        };
      previo.dias += dias;
      previo.periodos += 1;
      previo.porTipo[a.tipo] = (previo.porTipo[a.tipo] || 0) + dias;
      porUsuario.set(a.usuarioId, previo);
    }
    return [...porUsuario.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((x, y) => y.dias - x.dias || x.nombre.localeCompare(y.nombre));
  }, [ausencias, anio]);

  /** Días del año con 2 o más profesionales ausentes a la vez. */
  const coincidencias = useMemo(() => {
    const filas: { iso: string; nombres: string }[] = [];
    for (const [iso, lista] of [...porDia.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (lista.length >= 2) {
        filas.push({ iso, nombres: lista.map((a) => a.usuarioNombre).join(' + ') });
      }
    }
    return filas;
  }, [porDia]);

  const diasCoincidencia = useMemo(() => {
    let n = 0;
    for (const lista of porDia.values()) if (lista.length >= 2) n++;
    return n;
  }, [porDia]);

  const anios: number[] = [];
  for (let a = anioActual; a <= ANIO_FINAL; a++) anios.push(a);

  function celdasMes(mes: number): (string | null)[] {
    const primero = new Date(anio, mes, 1);
    const desplazamiento = (primero.getDay() + 6) % 7; // lunes = 0
    const dias = new Date(anio, mes + 1, 0).getDate();
    const celdas: (string | null)[] = Array(desplazamiento).fill(null);
    for (let d = 1; d <= dias; d++) celdas.push(isoDe(anio, mes, d));
    while (celdas.length % 7 !== 0) celdas.push(null);
    return celdas;
  }

  const estiloModoSeleccionado = MODOS.find((m) => m.id === modo)!;

  // ── Bocadillo de hover (posición por DOM directo, sin re-render) ─────────
  const bocadilloRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  function colocarBocadillo(): void {
    const b = bocadilloRef.current;
    if (!b) return;
    const ancho = b.offsetWidth || 320;
    const alto = b.offsetHeight || 120;
    const left = Math.min(posRef.current.x + 16, window.innerWidth - ancho - 8);
    const top = Math.min(posRef.current.y + 16, window.innerHeight - alto - 8);
    b.style.left = `${Math.max(8, left)}px`;
    b.style.top = `${Math.max(8, top)}px`;
  }

  useEffect(() => {
    colocarBocadillo();
  }, [hoverIso, porDia]);

  const hoverLista = hoverIso ? porDia.get(hoverIso) || [] : [];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#b45309',
            letterSpacing: '1.5px',
          }}
        >
          PROFESIONALES · VACACIONES DE TODO EL EQUIPO
        </div>
        <h2 style={{ margin: '4px 0 10px', fontSize: '17px', color: '#0f172a' }}>
          Calendario de vacaciones del equipo ({ANIO_FINAL} como límite)
        </h2>

        {mensaje && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {mensaje}
          </div>
        )}

        {/* Profesional + tipo + año */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#1f2937' }}>
            Pinta para:
          </span>
          <select
            aria-label="Profesional cuyas ausencias se editan"
            value={profesionalId}
            onChange={(e) => setProfesionalId(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #f59e0b',
              backgroundColor: '#fffbeb',
              color: '#92400e',
              fontWeight: 700,
              fontSize: '13px',
            }}
          >
            {activos.length === 0 && <option value="">Sin profesionales activos</option>}
            {activos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>

          <span style={{ fontSize: '13px', fontWeight: 800, color: '#1f2937' }}>· Tipo:</span>
          {MODOS.map((m) => {
            const activo = m.id === modo;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setModo(m.id)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '999px',
                  border: activo ? `2px solid ${m.color}` : `1px solid ${m.borde}`,
                  backgroundColor: activo ? m.color : m.fondo,
                  color: activo ? '#ffffff' : m.color,
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                  boxShadow: activo ? `0 1px 4px ${m.color}55` : 'none',
                }}
              >
                {m.id === 'QUITAR' ? '✕ ' : '■ '}
                {m.etiqueta}
              </button>
            );
          })}

          <label style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937', marginLeft: 'auto' }}>
            Año{' '}
            <select
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
              style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              {anios.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Franja de modo / ayuda */}
        <div
          style={{
            fontSize: '13px',
            color: '#5b6b73',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '8px',
            padding: '10px 12px',
            marginBottom: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              padding: '2px 10px',
              borderRadius: '999px',
              backgroundColor: estiloModoSeleccionado.color,
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
            }}
          >
            Modo: {estiloModoSeleccionado.etiqueta}
          </span>
          <span>
            {modo === 'QUITAR'
              ? 'Haz clic (o arrastra) sobre los días para quitar TODAS las ausencias del profesional elegido en esos días.'
              : 'Haz clic sobre un día para pintárselo al profesional elegido; arrastra para pintar varios seguidos. Clic sobre un día ya pintado de ese tipo lo quita.'}
          </span>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#92400e' }}>
            {enVuelo > 0
              ? `Guardando... (${enVuelo})`
              : cargando
                ? 'Cargando...'
                : `${ausencias.length} ausencia(s) · ${resumenProfesionales.length} profesional(es) · ${diasCoincidencia} día(s) con coincidencias`}
          </span>
        </div>

        {/* Leyenda de calor */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
            fontSize: '11px',
            fontWeight: 700,
            color: '#475569',
            marginBottom: '4px',
          }}
        >
          <span>Coincidencias por día:</span>
          {[
            { n: 1, bg: '#fffbeb', borde: '#fde68a', texto: '#92400e' },
            { n: 2, bg: '#ffedd5', borde: '#fdba74', texto: '#9a3412' },
            { n: 3, bg: '#fee2e2', borde: '#fca5a5', texto: '#991b1b' },
          ].map((c) => (
            <span
              key={c.n}
              style={{
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: c.bg,
                border: `1px solid ${c.borde}`,
                color: c.texto,
              }}
            >
              {c.n === 3 ? '3 o más' : c.n} ausente{c.n === 1 ? '' : 's'}
            </span>
          ))}
          <span style={{ color: '#64748b', fontWeight: 600 }}>
            Cada punto es un profesional; pon el ratón sobre un día para ver quién descansa.
          </span>
        </div>
      </div>

      {/* Grid de los 12 meses */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '12px',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
        onMouseLeave={() => setHoverIso(null)}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '12px',
          }}
        >
          {MESES.map((nombreMes, mes) => (
            <div key={nombreMes} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px' }}>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 800,
                  color: '#0e848d',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                }}
              >
                {nombreMes} {anio}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: '2px',
                  fontSize: '10px',
                  fontWeight: 800,
                  color: '#94a3b8',
                  marginBottom: '2px',
                }}
              >
                {DIAS_CABECERA.map((d) => (
                  <div key={d} style={{ textAlign: 'center' }}>
                    {d}
                  </div>
                ))}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: '2px',
                }}
              >
                {celdasMes(mes).map((iso, i) => {
                  if (!iso) return <div key={`v${i}`} />;
                  const lista = porDia.get(iso) || [];
                  const n = lista.length;
                  const [y, m, d] = iso.split('-').map(Number);
                  const diaSemana = new Date(y, m - 1, d).getDay(); // 0=dom
                  const finde = diaSemana === 0 || diaSemana === 6;
                  const esHoy = iso === HOY_ISO;

                  const fondo =
                    n === 0 ? 'transparent' : n === 1 ? '#fffbeb' : n === 2 ? '#ffedd5' : '#fee2e2';
                  const borde = esHoy
                    ? '1.5px solid #0e848d'
                    : n === 0
                      ? '1px solid transparent'
                      : n === 1
                        ? '1px solid #fde68a'
                        : n === 2
                          ? '1px solid #fdba74'
                          : '1px solid #fca5a5';
                  const colorNumero =
                    n === 0
                      ? finde
                        ? '#cbd5e1'
                        : '#334155'
                      : n === 1
                        ? '#92400e'
                        : n === 2
                          ? '#9a3412'
                          : '#991b1b';

                  const maxPuntos = 4;
                  const puntosVisibles = lista.slice(0, maxPuntos);

                  return (
                    <button
                      key={iso}
                      type="button"
                      aria-label={`${d} de ${nombreMes} de ${anio}: ${n} ausente${n === 1 ? '' : 's'}`}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        posRef.current = { x: e.clientX, y: e.clientY };
                        setHoverIso(iso);
                        iniciarTrazo(iso);
                      }}
                      onMouseEnter={(e) => {
                        posRef.current = { x: e.clientX, y: e.clientY };
                        setHoverIso(iso);
                        entrarDia(iso);
                      }}
                      onMouseMove={(e) => {
                        posRef.current = { x: e.clientX, y: e.clientY };
                        if (hoverIso === iso) colocarBocadillo();
                      }}
                      onClick={() => {
                        // Tras un arrastre el clic llega con el día ya
                        // procesado: se ignora para no deshacerlo.
                        if (trazoDiasRef.current.has(iso)) {
                          trazoDiasRef.current.clear();
                          return;
                        }
                        aplicarDia(iso);
                      }}
                      style={{
                        border: borde,
                        backgroundColor: fondo,
                        color: colorNumero,
                        cursor: 'pointer',
                        borderRadius: '6px',
                        minHeight: '32px',
                        padding: '2px 0 3px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px',
                        WebkitTextFillColor: 'currentColor',
                        touchAction: 'manipulation',
                        fontWeight: esHoy ? 800 : n > 0 ? 700 : 400,
                      }}
                    >
                      <span style={{ fontSize: '10px', lineHeight: 1 }}>{d}</span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '2px',
                          minHeight: '5px',
                          lineHeight: 1,
                        }}
                      >
                        {puntosVisibles.map((a) => (
                          <span
                            key={`${a.usuarioId}-${a.id}`}
                            style={{
                              width: '5px',
                              height: '5px',
                              borderRadius: '50%',
                              backgroundColor: colorDe(a.usuarioId),
                              display: 'inline-block',
                            }}
                          />
                        ))}
                        {n > maxPuntos && (
                          <span
                            style={{
                              fontSize: '7px',
                              fontWeight: 800,
                              color: '#7c2d12',
                              lineHeight: 1,
                            }}
                          >
                            +{n - maxPuntos}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Leyenda por profesional: color, días y periodos del año visible */}
        <div
          style={{
            marginTop: '12px',
            borderTop: '1px solid #e2e8f0',
            paddingTop: '10px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
            Resumen de {anio} ({resumenProfesionales.length} profesional(es) con ausencias)
          </div>
          {resumenProfesionales.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Nadie tiene ausencias pintadas en {anio} todavía.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '6px',
              }}
            >
              {resumenProfesionales.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 8px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: r.id === profesionalId ? '#fffbeb' : '#f8fafc',
                    fontSize: '12px',
                  }}
                >
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: colorDe(r.id),
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  <strong style={{ color: '#0f172a' }}>{r.nombre}</strong>
                  <span
                    style={{
                      display: 'inline-flex',
                      gap: '3px',
                      flexWrap: 'wrap',
                      marginLeft: '4px',
                    }}
                  >
                    {MODOS.filter(
                      (m) => m.id !== 'QUITAR' && (r.porTipo[m.id] || 0) > 0
                    ).map((m) => (
                      <span
                        key={m.id}
                        title={`${m.etiqueta}: ${r.porTipo[m.id]} día(s)`}
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: '999px',
                          backgroundColor: m.color,
                          color: '#ffffff',
                          lineHeight: 1.4,
                        }}
                      >
                        {m.etiqueta[0]} {r.porTipo[m.id]}
                      </span>
                    ))}
                  </span>
                  <span style={{ color: '#64748b', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
                    {r.dias} día{r.dias === 1 ? '' : 's'} · {r.periodos} periodo
                    {r.periodos === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>
          )}

        {/* Panel de coincidencias: días con 2 o más profesionales ausentes */}
        {coincidencias.length > 0 && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#b45309', marginBottom: '4px' }}>
              ⚠ Días con coincidencias en {anio} ({coincidencias.length})
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '3px',
              }}
            >
              {coincidencias.slice(0, 12).map((c) => (
                <div key={c.iso} style={{ fontSize: '11px', color: '#5b6b73' }}>
                  <strong style={{ color: '#92400e' }}>{formatearCorta(c.iso)}</strong>: {c.nombres}
                </div>
              ))}
              {coincidencias.length > 12 && (
                <div style={{ fontSize: '11px', color: '#64748b', fontStyle: 'italic' }}>
                  … y {coincidencias.length - 12} día(s) más
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Bocadillo de hover: quién descansa ese día (no bloquea el ratón) */}
      {hoverIso && (
        <div
          ref={bocadilloRef}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            zIndex: 1000,
            pointerEvents: 'none',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.18)',
            padding: '10px 12px',
            maxWidth: '360px',
            minWidth: '240px',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', textTransform: 'capitalize' }}>
            {formatearLarga(hoverIso)}
          </div>
          {hoverLista.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Sin ausencias: todo el equipo disponible.
            </div>
          ) : (
            <>
              {hoverLista.map((a) => {
                const color = MODOS.find((m) => m.id === a.tipo)?.color || '#475569';
                return (
                  <div
                    key={`${a.usuarioId}-${a.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                      fontSize: '12px',
                    }}
                  >
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: colorDe(a.usuarioId),
                        display: 'inline-block',
                        flexShrink: 0,
                      }}
                    />
                    <strong
                      style={{
                        color: a.usuarioId === profesionalId ? '#0e848d' : '#0f172a',
                      }}
                    >
                      {a.usuarioNombre}
                    </strong>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '999px',
                        color: '#ffffff',
                        backgroundColor: color,
                        letterSpacing: '0.5px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {(a.tipoEtiqueta || ETIQUETAS_TIPO[a.tipo] || a.tipo).toUpperCase()}
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      {a.fechaInicio === a.fechaFin
                        ? formatearCorta(a.fechaInicio)
                        : `${formatearCorta(a.fechaInicio)} → ${formatearCorta(a.fechaFin)}`}
                    </span>
                    {a.motivo && (
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>· {a.motivo}</span>
                    )}
                  </div>
                );
              })}
              {hoverLista.length >= 2 && (
                <div
                  style={{
                    marginTop: '2px',
                    paddingTop: '4px',
                    borderTop: '1px dashed #e2e8f0',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: hoverLista.length >= 3 ? '#b91c1c' : '#b45309',
                  }}
                >
                  ⚠ Coinciden {hoverLista.length} profesionales este día
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default CalendarioVacacionesEquipo;
