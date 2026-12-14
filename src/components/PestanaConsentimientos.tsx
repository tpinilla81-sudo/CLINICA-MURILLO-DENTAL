'use client';

import React, { useCallback, useEffect, useState } from 'react';
import ModalPrepararConsentimientos from '@/components/ModalPrepararConsentimientos';

/**
 * PESTAÑA DE CONSENTIMIENTOS INFORMADOS (ficha del paciente).
 *
 * - Historial de consentimientos firmados (fecha/hora, plantilla, firmante,
 *   hash SHA-256) con Ver/Descargar el PDF consolidado.
 * - Botón «Preparar consentimientos» → abre el modal compartido
 *   ModalPrepararConsentimientos (el mismo que usa la AGENDA al pinchar en
 *   una cita) para marcar plantillas, rellenar campos clínicos y enviar la
 *   tanda a la tablet.
 * - Mientras la tanda está abierta, la ficha muestra el progreso en vivo.
 * - Las plantillas originales se gestionan en la sección GESTOR
 *   «Consentimientos · Plantillas» (registro central de originales).
 */

interface ItemSesionUI {
  id: string;
  orden: number;
  plantillaNombre: string;
  plantillaVersion: number;
  estado: 'PENDIENTE' | 'FIRMADO' | 'OMITIDO';
  firmadoAt: string | null;
}

interface SesionActivaUI {
  id: string;
  token: string;
  codigo: string;
  estado: 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADA' | 'ANULADA' | 'EXPIRADA';
  createdAt: string;
  items: ItemSesionUI[];
}

interface ItemHistorialUI {
  id: string;
  plantillaNombre: string;
  plantillaVersion: number;
  firmadoAt: string;
  firmanteRol?: string | null;
  firmanteNombre?: string | null;
  pdfHash?: string | null;
  sesion?: { codigo?: string } | null;
  camposClinicos?: Record<string, string>;
}

interface Props {
  paciente: {
    id: string;
    nombre: string;
    apellidos: string;
    fechaNacimiento?: string;
    direccion?: string;
    poblacion?: string;
    tutorNombre?: string;
    tutorDni?: string;
  };
  /** Clínica activa: las tandas se guardan con ella para el modo recepción de la tablet. */
  clinicaId?: string | null;
  onAviso?: (mensaje: string) => void;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

function fechaHoraEspanol(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const chipEstado = (estado: string): React.CSSProperties => {
  const mapa: Record<string, React.CSSProperties> = {
    PENDIENTE: { backgroundColor: '#fef9c3', color: '#854d0e', borderColor: '#fde047' },
    FIRMADO: { backgroundColor: '#dcfce7', color: '#166534', borderColor: '#86efac' },
    OMITIDO: { backgroundColor: '#e2e8f0', color: '#475569', borderColor: '#cbd5e1' },
  };
  const base = mapa[estado] || mapa.PENDIENTE;
  return {
    ...base,
    border: `1px solid ${base.borderColor}`,
    borderRadius: '6px',
    padding: '2px 8px',
    fontSize: '11px',
    fontWeight: 800,
    display: 'inline-block',
  };
};

export default function PestanaConsentimientos({ paciente, clinicaId, onAviso }: Props) {
  const [sesionActiva, setSesionActiva] = useState<SesionActivaUI | null>(null);
  const [historial, setHistorial] = useState<ItemHistorialUI[]>([]);
  const [cargando, setCargando] = useState(true);

  // Modal «Preparar consentimientos» (componente compartido con la agenda).
  const [modalPreparar, setModalPreparar] = useState(false);
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const estado = await api<{
        ok: boolean;
        sesionActiva?: SesionActivaUI | null;
        historial?: ItemHistorialUI[];
      }>(`/api/consentimientos/sesiones?pacienteId=${encodeURIComponent(paciente.id)}`);
      if (estado.ok) {
        setSesionActiva(estado.sesionActiva || null);
        setHistorial(estado.historial || []);
      }
    } catch {
      // mantener lo que ya hay
    } finally {
      setCargando(false);
    }
  }, [paciente.id]);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  // Progreso en vivo de la tanda abierta (polling suave).
  const sesionAbierta = sesionActiva && (sesionActiva.estado === 'PENDIENTE' || sesionActiva.estado === 'EN_CURSO');
  useEffect(() => {
    if (!sesionAbierta) return;
    const t = setInterval(() => {
      void (async () => {
        try {
          const data = await api<{
            ok: boolean;
            sesionActiva?: SesionActivaUI | null;
            historial?: ItemHistorialUI[];
          }>(`/api/consentimientos/sesiones?pacienteId=${encodeURIComponent(paciente.id)}`);
          if (data.ok) {
            setSesionActiva(data.sesionActiva || null);
            setHistorial(data.historial || []);
          }
        } catch {
          /* seguimos con lo que hay */
        }
      })();
    }, 4000);
    return () => clearInterval(t);
  }, [sesionAbierta, paciente.id]);

  async function anularSesion(id: string) {
    if (!window.confirm('¿Anular la tanda pendiente? Lo ya firmado queda guardado.')) return;
    const data = await api<{ ok: boolean; error?: string }>(`/api/consentimientos/sesiones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accion: 'ANULAR' }),
    });
    if (data.ok) onAviso?.('Tanda de consentimientos anulada.');
    else onAviso?.(data.error || 'No se pudo anular.');
    await cargarTodo();
  }

  async function omitirDocumento(sesionId: string, itemId: string, nombre: string) {
    if (!window.confirm(`¿Omitir «${nombre}» de la tanda? Quedará constancia de que se omitió.`)) return;
    const data = await api<{ ok: boolean; error?: string }>(`/api/consentimientos/sesiones/${sesionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ accion: 'OMITIR', itemId }),
    });
    if (!data.ok) onAviso?.(data.error || 'No se pudo omitir el documento.');
    await cargarTodo();
  }

  // ------------------------------------------------------------------
  return (
    <div
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: '10px',
        padding: '12px',
        backgroundColor: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '12px', color: '#0f172a' }}>
            CONSENTIMIENTOS INFORMADOS
          </div>
          <div style={{ fontSize: '11px', color: '#64748b' }}>
            Historial de firmas, preparación de tandas para la tablet y PDF consolidado con hash SHA-256.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              setModalPreparar(true);
              setAvisoLocal(null);
            }}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            '+ Preparar consentimientos'
          </button>
        </div>
      </div>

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

      {/* Tanda activa */}
      {sesionAbierta && sesionActiva && (
        <div
          style={{
            border: '2px solid #0e848d',
            borderRadius: '10px',
            backgroundColor: '#eef7f9',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#09636a' }}>
              TANDA EN LA TABLET · CÓDIGO{' '}
              <span style={{ fontSize: '16px', letterSpacing: '0.12em' }}>{sesionActiva.codigo}</span>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => window.open(`/tablet-firma?t=${sesionActiva!.token}`, '_blank')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #0e848d',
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
                onClick={() => void anularSesion(sesionActiva!.id)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  backgroundColor: '#ffffff',
                  color: '#b91c1c',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Anular
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {sesionActiva.items.map((i) => (
              <span
                key={i.id}
                style={{
                  ...chipEstado(i.estado),
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 8px',
                }}
              >
                {i.orden}. {i.plantillaNombre}
                {i.estado === 'PENDIENTE' && (
                  <button
                    type="button"
                    title="Omitir este documento de la tanda"
                    onClick={() => void omitirDocumento(sesionActiva!.id, i.id, i.plantillaNombre)}
                    style={{
                      border: 'none',
                      backgroundColor: 'transparent',
                      color: '#854d0e',
                      fontWeight: 900,
                      cursor: 'pointer',
                      padding: '0 2px',
                    }}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <div style={{ fontSize: '11px', color: '#475569' }}>
            Enviada {fechaHoraEspanol(sesionActiva.createdAt)} · caduca a las 24 h · el avance se actualiza solo.
          </div>
        </div>
      )}

      {/* Historial de firmas */}
      <div>
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
          Historial de consentimientos firmados ({historial.length})
        </div>
        {historial.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            {cargando ? 'Cargando…' : 'Este paciente todavía no ha firmado consentimientos.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {historial.map((h) => (
              <div
                key={h.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                <span style={chipEstado('FIRMADO')}>{fechaHoraEspanol(h.firmadoAt)}</span>
                <strong>{h.plantillaNombre}</strong>
                <span style={{ color: '#64748b' }}>v{h.plantillaVersion}</span>
                {h.firmanteRol === 'TUTOR_LEGAL' && h.firmanteNombre ? (
                  <span style={{ color: '#b45309', fontSize: '11px' }}>
                    firmado por {h.firmanteNombre} (tutor)
                  </span>
                ) : null}
                {h.pdfHash ? (
                  <span
                    title={`SHA-256 completo: ${h.pdfHash}`}
                    style={{ color: '#64748b', fontSize: '10px', fontFamily: 'monospace' }}
                  >
                    #{h.pdfHash.slice(0, 10)}
                  </span>
                ) : null}
                <span style={{ flex: 1 }} />
                <a
                  href={`/api/consentimientos/firmados/${h.id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#0e848d', fontWeight: 700, fontSize: '11px' }}
                >
                  Ver PDF ↗
                </a>
                <a
                  href={`/api/consentimientos/firmados/${h.id}/pdf?descarga=1`}
                  style={{ color: '#0e848d', fontWeight: 700, fontSize: '11px' }}
                >
                  Descargar
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal compartido «Preparar consentimientos» (igual que en la agenda) */}
      {modalPreparar && (
        <ModalPrepararConsentimientos
          paciente={{
            id: paciente.id,
            nombre: paciente.nombre,
            apellidos: paciente.apellidos,
            fechaNacimiento: paciente.fechaNacimiento,
            direccion: paciente.direccion,
            poblacion: paciente.poblacion,
            tutorNombre: paciente.tutorNombre,
            tutorDni: paciente.tutorDni,
          }}
          tandaAbierta={sesionAbierta ? sesionActiva?.codigo || null : null}
          clinicaId={clinicaId}
          cerrar={() => setModalPreparar(false)}
          enviada={(res) => {
            onAviso?.(`Consentimientos enviados a la tablet. Código para el paciente: ${res.codigo}.`);
            void cargarTodo();
          }}
        />
      )}

    </div>
  );
}
