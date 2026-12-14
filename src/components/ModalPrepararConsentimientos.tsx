'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { DefinicionCampo } from '@/lib/consentimientos';
import { useSesion } from '@/hooks/useSesion';

/**
 * MODAL COMPARTIDO «Preparar consentimientos → tablet».
 *
 * Lo usan dos puntos de entrada:
 *  - Ficha del paciente (PESTANA CONSENTIMIENTOS): botón «+ Preparar consentimientos».
 *  - AGENDA: botón «Consentimientos» en la tarjeta de una cita; en ese caso el
 *    llamador trae `preseleccion` con las plantillas sugeridas para la visita
 *    (calculadas en /api/consentimientos/sugerencias con las palabrasClave de
 *    cada plantilla contra el motivo de la cita y su tratamiento) y el
 *    `contexto` que describe la visita.
 *
 * Flujo: marcar plantillas (con campos clínicos opcionales), elegir quién
 * firma, revisar dirección/población y ENVIAR A TABLET. La sesión nace
 * PENDIENTE con su código corto y la tablet en modo espera la recoge sola
 * (polling de 3 s) sin que nadie tenga que tocar nada más.
 */

export interface PacienteModal {
  id: string;
  nombre: string;
  apellidos: string;
  fechaNacimiento?: string;
  direccion?: string;
  poblacion?: string;
  tutorNombre?: string;
  tutorDni?: string;
}

export interface PlantillaModal {
  id: string;
  nombre: string;
  descripcion?: string | null;
  version: number;
  activo: boolean;
  definicionCampos: DefinicionCampo[];
  palabrasClave?: string[];
  mapeoHuecos?: unknown[] | null;
  pdfPaginas: number;
}

interface Props {
  paciente: PacienteModal;
  /** Ids de plantillas que vienen ya marcadas (sugeridas para la visita). */
  preseleccion?: string[];
  /** Texto de contexto arriba del modal: «Visita del 11/12 · Endodoncia pieza 36». */
  contexto?: string;
  /** Código de la tanda viva previa del paciente, si la hay (aviso de sustitución). */
  tandaAbierta?: string | null;
  /** Cita de la agenda desde la que se lanza (vincula la tanda a la visita). */
  citaId?: string | null;
  /** Clínica activa: guarda la sesión para que la tablet del kiosco la recoja sola. */
  clinicaId?: string | null;
  /** Título del modal (por defecto «Consentimientos para la tablet»). */
  titulo?: string;
  cerrar: () => void;
  enviada?: (resultado: { codigo: string; token: string; url: string }) => void;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

function edadDe(fechaNacimiento?: string): number | null {
  if (!fechaNacimiento) return null;
  const f = new Date(fechaNacimiento);
  if (Number.isNaN(f.getTime())) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - f.getFullYear();
  const m = hoy.getMonth() - f.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < f.getDate())) edad--;
  return edad < 0 || edad > 130 ? null : edad;
}

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
};

export default function ModalPrepararConsentimientos({
  paciente,
  preseleccion,
  contexto,
  tandaAbierta,
  citaId,
  clinicaId,
  titulo,
  cerrar,
  enviada,
}: Props) {
  const [plantillas, setPlantillas] = useState<PlantillaModal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);

  const [seleccion, setSeleccion] = useState<Record<string, boolean>>({});
  const [valores, setValores] = useState<Record<string, Record<string, string>>>({});
  const [firmanteRol, setFirmanteRol] = useState<'PACIENTE' | 'TUTOR_LEGAL'>('PACIENTE');
  const [tutorNombre, setTutorNombre] = useState(paciente.tutorNombre || '');
  const [tutorDni, setTutorDni] = useState(paciente.tutorDni || '');
  const [direccion, setDireccion] = useState(paciente.direccion || '');
  const [poblacion, setPoblacion] = useState(paciente.poblacion || '');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ codigo: string; token: string; url: string } | null>(null);
  const { sesion } = useSesion();

  // Doctor/a cuando la tanda se prepara DESDE LA FICHA (sin cita de la agenda):
  // lista de profesionales de las clínicas (la misma que usa la agenda). Si la
  // tanda viene de una cita no hace falta: el doctor es el de la cita.
  const [doctores, setDoctores] = useState<{ id: string; nombre: string }[]>([]);
  const [doctorId, setDoctorId] = useState('');

  useEffect(() => {
    if (citaId) return; // desde la agenda: el profesional lo trae la cita
    let vivo = true;
    (async () => {
      try {
        const data = await api<{
          ok: boolean;
          clinicas?: { id: string; profesionales?: { id: string; nombre: string }[] }[];
        }>('/api/clinicas');
        if (!vivo || !data.ok || !Array.isArray(data.clinicas)) return;
        const fuente = data.clinicas.find((c) => clinicaId && c.id === clinicaId);
        const lista = (fuente ? fuente.profesionales || [] : data.clinicas.flatMap((c) => c.profesionales || [])).filter(
          (p) => p && p.id && p.nombre
        );
        const vistos = new Set<string>();
        const unicos = lista.filter((p) => (vistos.has(p.id) ? false : vistos.add(p.id)));
        setDoctores(unicos);
        // por defecto: el propio usuario de la sesión, si es profesional
        if (sesion?.rol === 'PROFESIONAL' && unicos.some((p) => p.id === sesion.usuarioId)) {
          setDoctorId(sesion.usuarioId);
        }
      } catch {
        // sin sección agenda no hay listado: sin desplegable (el servidor
        // aplicará sus propios rellenos de doctor/fecha)
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citaId, clinicaId, sesion?.rol, sesion?.usuarioId]);

  const edad = edadDe(paciente.fechaNacimiento);
  const esMenor = edad !== null && edad < 18;

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const data = await api<{ ok: boolean; plantillas?: PlantillaModal[] }>(
          '/api/consentimientos/plantillas'
        );
        if (!vivo) return;
        const lista = (data.plantillas || []).filter((p) => p.activo !== false);
        setPlantillas(lista);
        const validas = new Set(lista.map((p) => p.id));
        const inicial: Record<string, boolean> = {};
        (preseleccion || []).forEach((id) => {
          if (validas.has(id)) inicial[id] = true;
        });
        setSeleccion(inicial);
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setFirmanteRol(esMenor ? 'TUTOR_LEGAL' : 'PACIENTE');
  }, [esMenor]);

  const activas = useMemo(() => plantillas.filter((p) => p.activo !== false), [plantillas]);
  const seleccionadas = activas.filter((p) => seleccion[p.id]);

  function marcarPlantilla(id: string, valor: boolean) {
    setSeleccion((s) => ({ ...s, [id]: valor }));
  }

  function valorCampo(plantillaId: string, clave: string): string {
    return valores[plantillaId]?.[clave] || '';
  }

  function ponerValor(plantillaId: string, clave: string, valor: string) {
    setValores((v) => ({ ...v, [plantillaId]: { ...(v[plantillaId] || {}), [clave]: valor } }));
  }

  async function enviarATablet() {
    if (seleccionadas.length === 0) {
      setAvisoLocal('Marca al menos un consentimiento para enviar a la tablet.');
      return;
    }
    // Validación client de campos obligatorios (el servidor repite el control).
    for (const p of seleccionadas) {
      for (const c of p.definicionCampos || []) {
        if (!valorCampo(p.id, c.clave).trim() && !c.opcional) {
          setAvisoLocal(`«${p.nombre}»: falta el campo «${c.etiqueta}».`);
          return;
        }
      }
    }
    if (firmanteRol === 'TUTOR_LEGAL' && !tutorNombre.trim()) {
      setAvisoLocal('Indica el nombre del tutor o representante legal.');
      return;
    }

    setEnviando(true);
    setAvisoLocal(null);
    try {
      const data = await api<{
        ok: boolean;
        error?: string;
        sesion?: { codigo: string; token: string; url: string };
      }>('/api/consentimientos/sesiones', {
        method: 'POST',
        body: JSON.stringify({
          pacienteId: paciente.id,
          citaId: citaId || undefined,
          clinicaId: clinicaId || undefined,
          // solo sin cita: el doctor elegido por recepción (si hay)
          doctorId: !citaId && doctorId ? doctorId : undefined,
          firmanteRol,
          tutorNombre: tutorNombre.trim(),
          tutorDni: tutorDni.trim(),
          direccion: direccion.trim(),
          poblacion: poblacion.trim(),
          items: seleccionadas.map((p) => ({
            plantillaId: p.id,
            camposClinicos: valores[p.id] || {},
          })),
        }),
      });
      if (!data.ok || !data.sesion) {
        setAvisoLocal(data.error || 'No se pudo enviar la tanda a la tablet.');
        return;
      }
      setResultado(data.sesion);
      enviada?.(data.sesion);
    } finally {
      setEnviando(false);
    }
  }

  // ------------------------------------------------------------------
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '24px 12px',
        zIndex: 1200,
        overflowY: 'auto',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !enviando) cerrar();
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px',
          width: '100%',
          maxWidth: '760px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          borderTop: '4px solid #0e848d',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.6px' }}>
              {titulo || 'CONSENTIMIENTOS PARA LA TABLET'}
            </div>
            <div style={{ fontSize: '12px', color: '#334155', marginTop: '2px' }}>
              <strong>
                {paciente.nombre} {paciente.apellidos}
              </strong>
              {contexto ? <span style={{ color: '#64748b' }}> · {contexto}</span> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={cerrar}
            disabled={enviando}
            title="Cerrar"
            style={{
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '16px',
              fontWeight: 900,
              lineHeight: 1,
              padding: '6px 10px',
              cursor: enviando ? 'not-allowed' : 'pointer',
            }}
          >
            ×
          </button>
        </div>

        {resultado ? (
          /* ------------------------------------------------ Éxito */
          <div
            style={{
              border: '2px solid #0e848d',
              borderRadius: '10px',
              backgroundColor: '#eef7f9',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#09636a' }}>
              TANDA ENVIADA A LA TABLET
            </div>
            <div style={{ fontSize: '12px', color: '#475569' }}>
              El paciente debe firmarla en la tablet. Si la tablet está abierta en modo
              recepción, la tanda <strong>aparece sola</strong> en unos segundos; si no,
              ábrela con el botón de abajo o dinos el código al paciente.
            </div>
            <div style={{ fontSize: '13px', color: '#334155' }}>
              Código corto:{' '}
              <strong style={{ fontSize: '22px', letterSpacing: '0.14em', color: '#0f172a' }}>
                {resultado.codigo}
              </strong>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => window.open(resultado.url, '_blank')}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0e848d',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Abrir en la tablet ↗
              </button>
              <button
                type="button"
                onClick={cerrar}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          /* ------------------------------------------------ Formulario */
          <>
            {tandaAbierta && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#fef9c3',
                  border: '1px solid #fde047',
                  color: '#854d0e',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                Este paciente ya tiene una tanda abierta en la tablet (código {tandaAbierta}).
                Al enviar esta quedará anulada y lo ya firmado se conserva.
              </div>
            )}

            {avisoLocal && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {avisoLocal}
              </div>
            )}

            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0d9488' }}>
              Marca los consentimientos de esta visita y rellena lo que pida cada plantilla
            </div>

            {cargando && <div style={{ fontSize: '12px', color: '#64748b' }}>Cargando plantillas…</div>}

            {!cargando && activas.length === 0 && (
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                No hay plantillas activas todavía — súbelas desde la ficha del paciente
                (gestor: «Gestionar plantillas»).
              </div>
            )}

            {activas.map((p) => {
              const marcada = Boolean(seleccion[p.id]);
              const sugerida = (preseleccion || []).includes(p.id);
              return (
                <div
                  key={p.id}
                  style={{
                    border: marcada ? '2px solid #0d9488' : '1px solid #e2e8f0',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={(e) => marcarPlantilla(p.id, e.target.checked)}
                      style={{ marginTop: '2px', width: '16px', height: '16px' }}
                    />
                    <span>
                      <strong style={{ fontSize: '13px' }}>{p.nombre}</strong>{' '}
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        (v{p.version} · {p.pdfPaginas} pág.)
                      </span>
                      {sugerida && (
                        <span
                          style={{
                            marginLeft: '6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: '#ccfbf1',
                            color: '#0f766e',
                            border: '1px solid #5eead4',
                          }}
                        >
                          SUGERIDA PARA ESTA VISITA
                        </span>
                      )}
                      {(p.mapeoHuecos || []).length > 0 && (
                        <span
                          title="El PDF se rellena solo con los datos del paciente; el paciente solo lee y firma"
                          style={{
                            marginLeft: '6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: '#eef2ff',
                            color: '#3730a3',
                            border: '1px solid #c7d2fe',
                          }}
                        >
                          RELLENA DATOS EN EL PDF
                        </span>
                      )}
                      {p.descripcion ? (
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{p.descripcion}</div>
                      ) : null}
                    </span>
                  </label>

                  {marcada && (p.definicionCampos || []).length > 0 && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '8px',
                        paddingLeft: '24px',
                      }}
                    >
                      {p.definicionCampos.map((c) => {
                        const v = valorCampo(p.id, c.clave);
                        return (
                          <label
                            key={c.clave}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '3px',
                              fontSize: '11px',
                              color: '#475569',
                            }}
                          >
                            {c.etiqueta} {c.opcional ? '' : '*'}
                            {c.tipo === 'lista' ? (
                              <select
                                value={v}
                                onChange={(e) => ponerValor(p.id, c.clave, e.target.value)}
                                style={inputStyle}
                              >
                                <option value="">— elegir —</option>
                                {(c.opciones || []).map((o) => (
                                  <option key={o} value={o}>
                                    {o}
                                  </option>
                                ))}
                              </select>
                            ) : c.tipo === 'textoLargo' ? (
                              <textarea
                                rows={2}
                                value={v}
                                onChange={(e) => ponerValor(p.id, c.clave, e.target.value)}
                                style={inputStyle}
                              />
                            ) : (
                              <input
                                type={c.tipo === 'fecha' ? 'date' : 'text'}
                                value={v}
                                onChange={(e) => ponerValor(p.id, c.clave, e.target.value)}
                                style={inputStyle}
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {marcada && (
                    <a
                      href={`/api/consentimientos/plantillas/${p.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: '11px', color: '#0e848d', fontWeight: 700, paddingLeft: '24px' }}
                    >
                      Ver el PDF de la plantilla ↗
                    </a>
                  )}
                </div>
              );
            })}

            {/* Datos del firmante */}
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                backgroundColor: '#ffffff',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                ¿Quién firma?
                {esMenor && (
                  <span style={{ color: '#b45309' }}>
                    {' '}
                    · menor de {edad} años: firma el tutor/representante
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: esMenor ? 'not-allowed' : 'pointer',
                    opacity: esMenor ? 0.55 : 1,
                  }}
                >
                  <input
                    type="radio"
                    checked={firmanteRol === 'PACIENTE'}
                    disabled={esMenor}
                    onChange={() => setFirmanteRol('PACIENTE')}
                  />
                  El paciente
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    checked={firmanteRol === 'TUTOR_LEGAL'}
                    onChange={() => setFirmanteRol('TUTOR_LEGAL')}
                  />
                  Su tutor / representante legal
                </label>
              </div>
              {firmanteRol === 'TUTOR_LEGAL' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                  <label
                    style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}
                  >
                    Tutor / representante *
                    <input value={tutorNombre} onChange={(e) => setTutorNombre(e.target.value)} style={inputStyle} />
                  </label>
                  <label
                    style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}
                  >
                    DNI/NIE del tutor
                    <input value={tutorDni} onChange={(e) => setTutorDni(e.target.value)} style={inputStyle} />
                  </label>
                </div>
              )}
              {!citaId && doctores.length > 0 && (
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                    fontSize: '11px',
                    color: '#475569',
                    maxWidth: '260px',
                  }}
                >
                  Doctor/a que atiende
                  <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} style={inputStyle}>
                    <option value="">— sin definir —</option>
                    {doctores.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: '10px', color: '#64748b' }}>
                    Sin cita: se estamparán este profesional y la fecha de hoy en el consentimiento.
                  </span>
                </label>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                <label
                  style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}
                >
                  Dirección (impresa en el consentimiento)
                  <input value={direccion} onChange={(e) => setDireccion(e.target.value)} style={inputStyle} />
                </label>
                <label
                  style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}
                >
                  Población
                  <input value={poblacion} onChange={(e) => setPoblacion(e.target.value)} style={inputStyle} />
                </label>
              </div>
              <div style={{ fontSize: '10px', color: '#64748b' }}>
                Estos datos se guardan en la ficha y quedan congelados en el snapshot del documento firmado.
              </div>
            </div>

            <button
              type="button"
              onClick={() => void enviarATablet()}
              disabled={enviando || seleccionadas.length === 0}
              style={{
                padding: '12px 18px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: enviando || seleccionadas.length === 0 ? '#94a3b8' : '#0e848d',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '14px',
                cursor: enviando || seleccionadas.length === 0 ? 'not-allowed' : 'pointer',
              }}
            >
              {enviando ? 'Enviando…' : `ENVIAR A TABLET (${seleccionadas.length})`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
