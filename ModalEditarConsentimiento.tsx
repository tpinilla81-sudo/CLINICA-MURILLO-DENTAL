'use client';

import React, { useState } from 'react';
import {
  MAX_NOMBRE_CONSENTIMIENTO,
  MAX_TEXTO_CONSENTIMIENTO,
} from '@/lib/consentimientosBd';
import type { DocumentoUI } from '@/components/consentimientos/tiposBd';

/**
 * VENTANA EMERGENTE · EDITAR CONSENTIMIENTO.
 *
 * Se abre al PINCHAR un consentimiento del listado (o su lápiz ✎). Lo
 * esencial:
 *
 *   · Nombre del consentimiento.
 *   · TEXTO del consentimiento (el ya adaptado a la identidad de la
 *     empresa): se edita aquí mismo y se guarda tal cual.
 *   · Descarga del original subido (⬇).
 *
 * El TRATAMIENTO VINCULADO no está aquí: se marca directamente en la
 * línea del listado con su lista desplegable (al cambiar, se guarda solo).
 */

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.55)',
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'center',
  padding: '24px 12px',
  zIndex: 1200,
  overflowY: 'auto',
};

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '12px',
};

const btnPrimario: React.CSSProperties = {
  height: '32px',
  padding: '0 14px',
  fontSize: '12px',
  fontWeight: 700,
  color: '#ffffff',
  backgroundColor: '#0e848d',
  border: '1px solid #09636a',
  borderRadius: '8px',
  cursor: 'pointer',
};

const btnCancelar: React.CSSProperties = {
  height: '32px',
  padding: '0 14px',
  fontSize: '12px',
  fontWeight: 600,
  color: '#334155',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  cursor: 'pointer',
};

const btnPeligro: React.CSSProperties = {
  height: '32px',
  padding: '0 14px',
  fontSize: '12px',
  fontWeight: 700,
  color: '#ffffff',
  backgroundColor: '#b91c1c',
  border: '1px solid #991b1b',
  borderRadius: '8px',
  cursor: 'pointer',
};

export interface CadenaParaModal {
  nombre: string;
  versiones: DocumentoUI[];
}

// ============================================================================
// VENTANA EMERGENTE · EDITAR CONSENTIMIENTO (al pinchar la fila o el lápiz ✎)
// ============================================================================

export function ModalEditarConsentimiento({
  cadena,
  cerrar,
  guardado,
}: {
  cadena: CadenaParaModal;
  cerrar: () => void;
  guardado: () => void;
}) {
  const documento = cadena.versiones[0];

  const [nombre, setNombre] = useState(cadena.nombre);
  const [texto, setTexto] = useState(documento?.textoAdaptado || '');

  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!documento) return null;

  async function guardar() {
    const nuevoNombre = nombre.trim();
    if (!nuevoNombre) {
      setError('El nombre del consentimiento no puede quedar vacío.');
      return;
    }
    if (!texto.trim()) {
      setError('El texto del consentimiento no puede quedar vacío.');
      return;
    }

    // Solo se envían los campos que han cambiado de verdad.
    const cuerpo: Record<string, unknown> = {};
    if (nuevoNombre !== cadena.nombre) cuerpo.nombre = nuevoNombre;
    if (texto !== (documento.textoAdaptado || '')) cuerpo.textoAdaptado = texto;

    if (Object.keys(cuerpo).length === 0) {
      cerrar(); // nada que guardar
      return;
    }

    setOcupado(true);
    setError(null);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/consentimientos/bd/${documento.id}`,
        { method: 'PATCH', body: JSON.stringify(cuerpo) }
      );
      if (!data.ok) {
        setError(data.error || 'No se pudo actualizar el consentimiento.');
        return;
      }
      guardado();
    } catch {
      setError('No se pudo actualizar el consentimiento.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Editar consentimiento ${cadena.nombre}`}
      style={overlayStyle}
      onClick={(e) => {
        if (e.target === e.currentTarget && !ocupado) cerrar();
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
              EDITAR CONSENTIMIENTO
            </div>
            <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>
              Edita el nombre y el texto del consentimiento; el tratamiento se vincula en la línea
              del listado.
            </div>
          </div>
          <button
            type="button"
            onClick={cerrar}
            disabled={ocupado}
            title="Cerrar"
            aria-label="Cerrar la ventana de edición"
            style={{
              padding: '3px 9px',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div
            style={{
              color: '#991b1b',
              fontSize: '12px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              padding: '8px 10px',
            }}
          >
            {error}
          </div>
        )}

        {/* Nombre */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Nombre</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={MAX_NOMBRE_CONSENTIMIENTO}
            placeholder="Ej. Consentimiento Ortodoncia Invisible"
            style={inputStyle}
          />
        </label>

        {/* Texto del consentimiento (editable) */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
            Texto del consentimiento
          </span>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX_TEXTO_CONSENTIMIENTO}
            placeholder="Texto del consentimiento tal como se imprimirá…"
            style={{
              ...inputStyle,
              minHeight: '260px',
              fontFamily: 'inherit',
              lineHeight: 1.6,
              resize: 'vertical',
            }}
          />
          <span style={{ fontSize: '10px', color: '#94a3b8' }}>
            {texto.length.toLocaleString('es-ES')} de {MAX_TEXTO_CONSENTIMIENTO.toLocaleString('es-ES')} caracteres
          </span>
        </label>

        {/* Descarga del original */}
        <a
          href={`/api/consentimientos/bd/${documento.id}/archivo`}
          style={{
            alignSelf: 'flex-start',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            height: '32px',
            padding: '0 14px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#09636a',
            backgroundColor: '#eef7f9',
            border: '1px solid #bddbe2',
            borderRadius: '8px',
            cursor: 'pointer',
            textDecoration: 'none',
          }}
          title={`Descargar el original subido (${documento.archivoNombre || 'archivo'})`}
        >
          ⬇ Descargar original
        </a>

        {/* Pie */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" onClick={cerrar} disabled={ocupado} style={btnCancelar}>
            Cancelar
          </button>
          <button type="button" onClick={() => void guardar()} disabled={ocupado} style={btnPrimario}>
            {ocupado ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// VENTANA EMERGENTE · CONFIRMAR BORRADO (X ✕ de cada fila)
// ============================================================================

export function ModalConfirmarBorrado({
  cadena,
  cerrar,
  borrado,
}: {
  cadena: CadenaParaModal;
  cerrar: () => void;
  borrado: () => void;
}) {
  const documento = cadena.versiones[0];
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!documento) return null;

  async function borrar() {
    setOcupado(true);
    setError(null);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/consentimientos/bd/${documento.id}`,
        { method: 'DELETE' }
      );
      if (!data.ok) {
        setError(data.error || 'No se pudo borrar el consentimiento.');
        return;
      }
      borrado();
    } catch {
      setError('No se pudo borrar el consentimiento.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Borrar consentimiento ${cadena.nombre}`}
      style={overlayStyle}
      onClick={(e) => {
        if (e.target === e.currentTarget && !ocupado) cerrar();
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '16px',
          width: '100%',
          maxWidth: '480px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          borderTop: '4px solid #b91c1c',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '13px', fontWeight: 900, color: '#991b1b', letterSpacing: '0.6px' }}>
          BORRAR CONSENTIMIENTO
        </div>

        <div style={{ fontSize: '12px', color: '#1f2937', lineHeight: 1.6 }}>
          ¿Seguro que quieres borrar <strong>«{cadena.nombre}»</strong>?
        </div>

        <div style={{ fontSize: '11px', color: '#6b7280' }}>
          Se elimina el consentimiento y el archivo original subido
          {documento.archivoNombre ? ` (${documento.archivoNombre})` : ''}. Esta acción es{' '}
          <strong>definitiva</strong> y no se puede deshacer.
        </div>

        {error && (
          <div
            style={{
              color: '#991b1b',
              fontSize: '12px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              padding: '8px 10px',
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" onClick={cerrar} disabled={ocupado} style={btnCancelar}>
            Cancelar
          </button>
          <button type="button" onClick={() => void borrar()} disabled={ocupado} style={btnPeligro}>
            {ocupado ? 'Borrando…' : 'Sí, borrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
