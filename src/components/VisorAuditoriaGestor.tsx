'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EventoAuditoria,
  TipoEventoAuditoria,
  exportarAuditoriaCSV,
  exportarAuditoriaJSON,
  limpiarEventosAuditoria,
  obtenerEventosAuditoria,
} from '@/lib/auditoriaSeguridad';

interface VisorAuditoriaGestorProps {
  soloClinicaActivaId?: string;
}

const AUDIT_BRAND = {
  primary: '#0e848d',
  primaryDark: '#09636a',
  softBg: '#eef7f9',
  surface: '#ffffff',
  panelBg: '#f8fafc',
  border: '#d6e3e7',
  borderStrong: '#b6cbd1',
  ink: '#1f2937',
  muted: '#6b7280',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  dangerText: '#991b1b',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

const TIPOS_FILTRO: ('ALL' | TipoEventoAuditoria)[] = [
  'ALL',
  'LOGIN_EXITOSO',
  'LOGIN_FALLIDO',
  'LOGOUT_MANUAL',
  'BLOQUEO_INACTIVIDAD',
  'ACCESO_DENEGADO',
  'CAMBIO_CLINICA',
  'ACTUALIZACION_CUENTA_PASSWORD',
  'CONSULTA_HISTORIA_CLINICA',
  'EDICION_DATOS_CLINICOS',
  'ACCION_SISTEMA',
];

function descargarArchivo(contenido: string, nombreArchivo: string, mimeType: string) {
  const blob = new Blob([contenido], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

export function VisorAuditoriaGestor({ soloClinicaActivaId }: VisorAuditoriaGestorProps) {
  const [eventos, setEventos] = useState<EventoAuditoria[]>([]);
  const [tipoFiltro, setTipoFiltro] = useState<'ALL' | TipoEventoAuditoria>('ALL');
  const [busqueda, setBusqueda] = useState('');
  const [filtrarPorClinica, setFiltrarPorClinica] = useState(false);

  const cargarEventos = useCallback(() => {
    setEventos(obtenerEventosAuditoria());
  }, []);

  useEffect(() => {
    cargarEventos();
    window.addEventListener('murillo-auditoria-changed', cargarEventos);
    window.addEventListener('storage', cargarEventos);
    return () => {
      window.removeEventListener('murillo-auditoria-changed', cargarEventos);
      window.removeEventListener('storage', cargarEventos);
    };
  }, [cargarEventos]);

  const eventosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return eventos.filter((ev) => {
      if (tipoFiltro !== 'ALL' && ev.tipo !== tipoFiltro) return false;
      if (filtrarPorClinica && soloClinicaActivaId && ev.clinicaId !== soloClinicaActivaId) {
        return false;
      }
      if (!q) return true;
      const texto = [
        ev.usuarioNombre,
        ev.cuentaId,
        ev.rol,
        ev.clinicaId,
        ev.ruta || '',
        ev.detalle,
        ev.tipo,
      ]
        .join(' ')
        .toLowerCase();
      return texto.includes(q);
    });
  }, [eventos, tipoFiltro, filtrarPorClinica, soloClinicaActivaId, busqueda]);

  function handleExportarJSON() {
    const fecha = new Date().toISOString().slice(0, 10);
    descargarArchivo(
      exportarAuditoriaJSON(),
      `auditoria-seguridad-${fecha}.json`,
      'application/json;charset=utf-8'
    );
  }

  function handleExportarCSV() {
    const fecha = new Date().toISOString().slice(0, 10);
    descargarArchivo(
      exportarAuditoriaCSV(),
      `auditoria-seguridad-${fecha}.csv`,
      'text/csv;charset=utf-8'
    );
  }

  function handleLimpiar() {
    if (!eventos.length) return;
    limpiarEventosAuditoria();
    cargarEventos();
  }

  return (
    <section
      style={{
        fontFamily: AUDIT_BRAND.font,
        backgroundColor: AUDIT_BRAND.surface,
        border: `1px solid ${AUDIT_BRAND.border}`,
        borderRadius: '10px',
        padding: '18px',
        color: AUDIT_BRAND.ink,
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          borderBottom: `1px solid ${AUDIT_BRAND.border}`,
          paddingBottom: '12px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '10px',
              fontWeight: 600,
              letterSpacing: '1.6px',
              textTransform: 'uppercase',
              color: AUDIT_BRAND.primary,
            }}
          >
            TRAZABILIDAD Y SEGURIDAD
          </div>
          <h2 style={{ margin: '2px 0 0', fontSize: '17px', fontWeight: 600 }}>
            Registro de auditoría ({eventosFiltrados.length})
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportarCSV}
            style={{
              height: '32px',
              padding: '0 12px',
              fontSize: '12px',
              fontWeight: 600,
              color: AUDIT_BRAND.primaryDark,
              backgroundColor: AUDIT_BRAND.softBg,
              border: `1px solid ${AUDIT_BRAND.primary}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Exportar CSV
          </button>

          <button
            type="button"
            onClick={handleExportarJSON}
            style={{
              height: '32px',
              padding: '0 12px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: AUDIT_BRAND.primary,
              border: `1px solid ${AUDIT_BRAND.primaryDark}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Exportar JSON
          </button>

          <button
            type="button"
            onClick={handleLimpiar}
            style={{
              height: '32px',
              padding: '0 12px',
              fontSize: '12px',
              fontWeight: 600,
              color: AUDIT_BRAND.dangerText,
              backgroundColor: AUDIT_BRAND.dangerBg,
              border: `1px solid ${AUDIT_BRAND.dangerBorder}`,
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Limpiar log
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '10px',
          alignItems: 'center',
        }}
      >
        <select
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value as 'ALL' | TipoEventoAuditoria)}
          style={{
            height: '34px',
            padding: '0 10px',
            fontSize: '12px',
            borderRadius: '6px',
            border: `1px solid ${AUDIT_BRAND.borderStrong}`,
            backgroundColor: AUDIT_BRAND.surface,
            color: AUDIT_BRAND.ink,
          }}
        >
          {TIPOS_FILTRO.map((t) => (
            <option key={t} value={t}>
              {t === 'ALL' ? 'Todos los eventos' : t}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar usuario, clínica, ruta o detalle..."
          style={{
            height: '34px',
            padding: '0 10px',
            fontSize: '12px',
            borderRadius: '6px',
            border: `1px solid ${AUDIT_BRAND.borderStrong}`,
            backgroundColor: AUDIT_BRAND.surface,
            color: AUDIT_BRAND.ink,
          }}
        />

        {soloClinicaActivaId && (
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              color: AUDIT_BRAND.ink,
            }}
          >
            <input
              type="checkbox"
              checked={filtrarPorClinica}
              onChange={(e) => setFiltrarPorClinica(e.target.checked)}
            />
            Solo clínica activa ({soloClinicaActivaId})
          </label>
        )}
      </div>

      <div
        style={{
          overflowX: 'auto',
          border: `1px solid ${AUDIT_BRAND.border}`,
          borderRadius: '8px',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '12px',
            textAlign: 'left',
          }}
        >
          <thead style={{ backgroundColor: AUDIT_BRAND.panelBg, color: AUDIT_BRAND.muted }}>
            <tr>
              <th style={{ padding: '8px 10px', borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>Fecha/Hora</th>
              <th style={{ padding: '8px 10px', borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>Evento</th>
              <th style={{ padding: '8px 10px', borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>Usuario</th>
              <th style={{ padding: '8px 10px', borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>Clínica</th>
              <th style={{ padding: '8px 10px', borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {eventosFiltrados.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  style={{ padding: '16px', textAlign: 'center', color: AUDIT_BRAND.muted }}
                >
                  No hay eventos de auditoría que coincidan con el filtro.
                </td>
              </tr>
            ) : (
              eventosFiltrados.map((ev) => (
                <tr key={ev.id} style={{ borderBottom: `1px solid ${AUDIT_BRAND.border}` }}>
                  <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: AUDIT_BRAND.muted }}>
                    {new Date(ev.fechaHoraIso).toLocaleString('es-ES')}
                  </td>
                  <td style={{ padding: '8px 10px', fontWeight: 600, color: AUDIT_BRAND.primaryDark }}>
                    {ev.tipo}
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    {ev.usuarioNombre} ({ev.rol})
                  </td>
                  <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                    {ev.clinicaId || '—'}
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    {ev.detalle}
                    {ev.ruta ? (
                      <span style={{ color: AUDIT_BRAND.muted, marginLeft: '6px' }}>[{ev.ruta}]</span>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
