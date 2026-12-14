'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';

/**
 * Calendario de festivos del gestor (nacionales y locales por clínica).
 * - Años hasta 2050: se muestra el año completo en 12 mini-calendarios.
 * - Se elige el tipo de festivo con botones (Nacional / Local / Quitar) y los
 *   días se marcan o desmarcan A GOLPE DE CLIC de ratón, o arrastrando el
 *   puntero para marcar rangos de una sola pasada.
 * - Los cambios se guardan al instante (actualización optimista).
 * La agenda consulta los mismos festivos (GET /api/festivos) para marcar los días.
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

type Modo = 'NACIONAL' | 'LOCAL' | 'QUITAR';

const MODOS: { id: Modo; etiqueta: string; color: string; fondo: string; borde: string }[] = [
  { id: 'NACIONAL', etiqueta: 'Nacional', color: '#b91c1c', fondo: '#fef2f2', borde: '#fecaca' },
  { id: 'LOCAL', etiqueta: 'Local', color: '#b45309', fondo: '#fffbeb', borde: '#fde68a' },
  { id: 'QUITAR', etiqueta: 'Quitar', color: '#475569', fondo: '#f1f5f9', borde: '#cbd5e1' },
];

interface FestivoCalendario {
  id: string;
  fecha: string; // YYYY-MM-DD
  tipo: 'NACIONAL' | 'LOCAL';
  clinicaId: string | null;
  clinicaNombre: string | null;
  nombre: string;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDe(anio: number, mes: number, dia: number): string {
  return `${anio}-${pad(mes + 1)}-${pad(dia)}`;
}

export function SeccionCalendarioGestor() {
  const { clinicas } = useClinicaActiva();
  const anioActual = new Date().getFullYear();

  const [anio, setAnio] = useState<number>(anioActual);
  const [clinicaVista, setClinicaVista] = useState<string>('TODAS');
  const [festivos, setFestivos] = useState<FestivoCalendario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState(0);

  // Modo de edición elegido con los botones.
  const [modo, setModo] = useState<Modo>('NACIONAL');
  const [clinicaLocalId, setClinicaLocalId] = useState<string>('');
  const [nombreOpcional, setNombreOpcional] = useState('');

  // Espejo síncrono de `festivos` para que los clics/arrastres rápidos siempre
  // lean el estado real aunque React aún no haya repintado.
  const festivosRef = useRef<FestivoCalendario[]>([]);
  const enCursoRef = useRef(new Set<string>()); // días con petición en vuelo
  const tmpContador = useRef(0); // identificadores temporales únicos
  const pintandoRef = useRef(false); // botón del ratón pulsado
  const trazoDiasRef = useRef(new Set<string>()); // días ya procesados en el trazo actual
  const intentoRef = useRef<'ANADIR' | 'QUITAR'>('ANADIR'); // qué hace el trazo

  function mutarFestivos(fn: (prev: FestivoCalendario[]) => FestivoCalendario[]) {
    const nuevo = fn(festivosRef.current);
    festivosRef.current = nuevo;
    setFestivos(nuevo);
  }

  const cargarFestivos = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch(`/api/festivos?anio=${anio}`, { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; festivos?: FestivoCalendario[] };
      const lista = data.ok && Array.isArray(data.festivos) ? data.festivos : [];
      festivosRef.current = lista;
      setFestivos(lista);
    } catch {
      festivosRef.current = [];
      setFestivos([]);
    } finally {
      setCargando(false);
    }
  }, [anio]);

  useEffect(() => {
    void cargarFestivos();
  }, [cargarFestivos]);

  // Clínica por defecto para los festivos locales: la primera de la lista.
  useEffect(() => {
    if (!clinicaLocalId && clinicas.length > 0) {
      setClinicaLocalId(clinicas[0].id);
    }
  }, [clinicas, clinicaLocalId]);

  /** Festivos visibles según la vista: todas o una clínica (nacionales + las suyas). */
  const festivosVisibles = useMemo(() => {
    if (clinicaVista === 'TODAS') return festivos;
    return festivos.filter(
      (f) => f.clinicaId === null || f.clinicaId === clinicaVista
    );
  }, [festivos, clinicaVista]);

  const porFecha = useMemo(() => {
    const mapa = new Map<string, FestivoCalendario[]>();
    for (const f of festivosVisibles) {
      const lista = mapa.get(f.fecha) || [];
      lista.push(f);
      mapa.set(f.fecha, lista);
    }
    return mapa;
  }, [festivosVisibles]);

  const anios: number[] = [];
  for (let a = anioActual; a <= ANIO_FINAL; a++) anios.push(a);

  function esVisible(f: FestivoCalendario): boolean {
    return clinicaVista === 'TODAS' || f.clinicaId === null || f.clinicaId === clinicaVista;
  }

  /** Festivos visibles de un día concreto (lectura síncrona del espejo). */
  function visiblesDeDia(iso: string): FestivoCalendario[] {
    return festivosRef.current.filter((f) => f.fecha === iso && esVisible(f));
  }

  /** El festivo exacto que el modo actual añadiría o quitaría en ese día. */
  function objetivoDeDia(iso: string): FestivoCalendario | null {
    const lista = visiblesDeDia(iso);
    if (modo === 'NACIONAL') return lista.find((f) => f.tipo === 'NACIONAL') ?? null;
    if (modo === 'LOCAL')
      return (
        lista.find((f) => f.tipo === 'LOCAL' && f.clinicaId === clinicaLocalId) ?? null
      );
    return null; // QUITAR usa visiblesDeDia
  }

  // ── Guardado optimista ────────────────────────────────────────────────────

  async function crearFestivoOptimista(
    iso: string,
    tipo: 'NACIONAL' | 'LOCAL',
    clinicaId: string | null
  ) {
    const tmpId = `tmp-${tmpContador.current++}`;
    const clinicaNombre = clinicaId
      ? clinicas.find((c) => c.id === clinicaId)?.nombre ?? null
      : null;
    const nuevo: FestivoCalendario = {
      id: tmpId,
      fecha: iso,
      tipo,
      clinicaId,
      clinicaNombre,
      nombre: nombreOpcional.trim(),
    };
    mutarFestivos((prev) => [...prev, nuevo]);
    setPendientes((p) => p + 1);
    try {
      const res = await fetch('/api/festivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fecha: iso, tipo, clinicaId, nombre: nombreOpcional.trim() }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        festivo?: { id: string };
      };
      if (data.ok && data.festivo?.id) {
        mutarFestivos((prev) => prev.map((f) => (f.id === tmpId ? { ...f, id: data.festivo!.id } : f)));
      } else {
        mutarFestivos((prev) => prev.filter((f) => f.id !== tmpId));
        // 409 = ya existía: no merece aviso (alguien lo marcó desde otra pestaña).
        if (res.status !== 409) {
          setMensaje(data.error || 'No se pudo crear el festivo.');
        }
      }
    } catch {
      mutarFestivos((prev) => prev.filter((f) => f.id !== tmpId));
      setMensaje('Error de red al crear el festivo.');
    } finally {
      setPendientes((p) => p - 1);
    }
  }

  async function borrarFestivoOptimista(f: FestivoCalendario) {
    mutarFestivos((prev) => prev.filter((x) => x.id !== f.id));
    setPendientes((p) => p + 1);
    try {
      const res = await fetch(`/api/festivos?id=${encodeURIComponent(f.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok && res.status !== 404) {
        mutarFestivos((prev) =>
          prev.some((x) => x.id === f.id) ? prev : [...prev, f].sort((a, b) => a.fecha.localeCompare(b.fecha))
        );
        setMensaje(data.error || 'No se pudo eliminar el festivo.');
      }
    } catch {
      mutarFestivos((prev) =>
        prev.some((x) => x.id === f.id) ? prev : [...prev, f].sort((a, b) => a.fecha.localeCompare(b.fecha))
      );
      setMensaje('Error de red al eliminar el festivo.');
    } finally {
      setPendientes((p) => p - 1);
    }
  }

  // ── Acciones de clic y arrastre ───────────────────────────────────────────

  /** Ejecuta ANADIR o QUITAR sobre un día, según el modo activo. */
  function ejecutarAccion(iso: string, accion: 'ANADIR' | 'QUITAR') {
    if (enCursoRef.current.has(iso)) return;

    if (accion === 'ANADIR') {
      if (modo === 'QUITAR') return;
      if (modo === 'LOCAL' && !clinicaLocalId) {
        setMensaje('Elige la clínica para los festivos locales.');
        return;
      }
      if (objetivoDeDia(iso)) return; // ya está marcado con ese tipo
      enCursoRef.current.add(iso);
      void crearFestivoOptimista(
        iso,
        modo,
        modo === 'LOCAL' ? clinicaLocalId : null
      ).finally(() => enCursoRef.current.delete(iso));
      return;
    }

    // QUITAR: quita todos los festivos visibles del día.
    const objetivos = visiblesDeDia(iso);
    if (objetivos.length === 0) return;
    enCursoRef.current.add(iso);
    void Promise.all(objetivos.map((f) => borrarFestivoOptimista(f))).finally(() =>
      enCursoRef.current.delete(iso)
    );
  }

  /** Clic sencillo (también teclado/táctil): alterna el festivo del modo actual. */
  function aplicarDia(iso: string) {
    if (modo === 'QUITAR') {
      ejecutarAccion(iso, 'QUITAR');
      return;
    }
    ejecutarAccion(iso, objetivoDeDia(iso) ? 'QUITAR' : 'ANADIR');
  }

  /** Pulsa un día: decide si el arrastre pinta o borra y aplica el primer día. */
  function iniciarTrazo(iso: string) {
    pintandoRef.current = true;
    trazoDiasRef.current.clear();
    trazoDiasRef.current.add(iso);
    if (modo === 'QUITAR') {
      intentoRef.current = 'QUITAR';
    } else {
      intentoRef.current = objetivoDeDia(iso) ? 'QUITAR' : 'ANADIR';
    }
    ejecutarAccion(iso, intentoRef.current);
  }

  // Soltar el botón del ratón termina el arrastre (aunque sea fuera del calendario).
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

  function estiloDia(iso: string): React.CSSProperties {
    const lista = porFecha.get(iso) || [];
    if (lista.length === 0) {
      return {
        border: '1px solid transparent',
        backgroundColor: 'transparent',
        color: '#334155',
        cursor: 'pointer',
      };
    }
    const esNacional = lista.some((f) => f.tipo === 'NACIONAL');
    if (esNacional) {
      return {
        border: '1px solid #fecaca',
        backgroundColor: '#fef2f2',
        color: '#b91c1c',
        fontWeight: 800,
        cursor: 'pointer',
      };
    }
    return {
      border: '1px solid #fde68a',
      backgroundColor: '#fffbeb',
      color: '#92400e',
      fontWeight: 800,
      cursor: 'pointer',
    };
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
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
            color: '#0e848d',
            letterSpacing: '1.5px',
          }}
        >
          CALENDARIO · FESTIVOS NACIONALES Y LOCALES
        </div>
        <h2 style={{ margin: '4px 0 10px', fontSize: '17px', color: '#0f172a' }}>
          Festivos por año y clínica (hasta {ANIO_FINAL})
        </h2>

        {mensaje && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              color: '#09636a',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {mensaje}
          </div>
        )}

        {/* Botones del tipo de festivo */}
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
            Tipo de festivo:
          </span>
          {MODOS.map((m) => {
            const activo = m.id === modo;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setModo(m.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: activo ? `2px solid ${m.color}` : `1px solid ${m.borde}`,
                  backgroundColor: activo ? m.color : m.fondo,
                  color: activo ? '#ffffff' : m.color,
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: activo ? `0 1px 4px ${m.color}55` : 'none',
                }}
              >
                {m.id === 'QUITAR' ? '✕ ' : '■ '}
                {m.etiqueta}
              </button>
            );
          })}

          {modo === 'LOCAL' && (
            <select
              value={clinicaLocalId}
              onChange={(e) => setClinicaLocalId(e.target.value)}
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
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          )}

          <input
            value={nombreOpcional}
            onChange={(e) => setNombreOpcional(e.target.value)}
            placeholder="Nombre (opcional), ej. Fiesta del Pilar"
            maxLength={80}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
              width: '230px',
            }}
          />
        </div>

        <div
          style={{
            fontSize: '13px',
            color: '#5b6b73',
            backgroundColor: '#eef7f9',
            border: '1px solid #cde2e7',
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
              ? 'Haz clic (o arrastra) sobre los días marcados para quitar sus festivos.'
              : 'Haz clic sobre un día para marcarlo; arrastra el ratón para marcar varios seguidos. Clic sobre un día ya marcado lo quita.'}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            marginBottom: '10px',
          }}
        >
          <label style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}>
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

          <label style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}>
            Ver{' '}
            <select
              value={clinicaVista}
              onChange={(e) => setClinicaVista(e.target.value)}
              style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            >
              <option value="TODAS">Todas las clínicas (todo)</option>
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>

          <div style={{ fontSize: '12px', color: '#475569', fontWeight: 700 }}>
            {pendientes > 0
              ? `Guardando cambios... (${pendientes})`
              : cargando
                ? 'Cargando...'
                : `${festivosVisibles.length} festivo(s) en ${anio}`}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginLeft: 'auto', fontSize: '11px', fontWeight: 700 }}>
            <span style={{ color: '#b91c1c' }}>■ nacional</span>
            <span style={{ color: '#92400e' }}>■ local</span>
          </div>
        </div>
      </div>

      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '12px',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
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
                  const lista = porFecha.get(iso) || [];
                  const titulo = lista
                    .map((f) => `${f.tipo === 'NACIONAL' ? 'Nacional' : 'Local'}${f.clinicaNombre ? ` (${f.clinicaNombre})` : ''}${f.nombre ? `: ${f.nombre}` : ''}`)
                    .join('\n');
                  return (
                    <button
                      key={iso}
                      type="button"
                      title={titulo || undefined}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        iniciarTrazo(iso);
                      }}
                      onMouseEnter={() => {
                        if (pintandoRef.current && !trazoDiasRef.current.has(iso)) {
                          trazoDiasRef.current.add(iso);
                          ejecutarAccion(iso, intentoRef.current);
                        }
                      }}
                      onClick={() => {
                        // Tras un arrastre el propio clic llega con el día ya
                        // procesado: se ignora para no deshacerlo.
                        if (trazoDiasRef.current.has(iso)) {
                          trazoDiasRef.current.clear();
                          return;
                        }
                        aplicarDia(iso);
                      }}
                      style={{
                        ...estiloDia(iso),
                        borderRadius: '6px',
                        fontSize: '11px',
                        padding: '4px 0',
                        textAlign: 'center',
                        WebkitTextFillColor: 'currentColor',
                        touchAction: 'manipulation',
                      }}
                    >
                      {Number(iso.slice(8, 10))}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default SeccionCalendarioGestor;
