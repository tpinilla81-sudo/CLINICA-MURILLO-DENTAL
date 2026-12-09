'use client';

import React from 'react';
import { EstadoPiezaDental } from '@/lib/datosClinica';

const CUADRANTE_1 = ['18', '17', '16', '15', '14', '13', '12', '11'];
const CUADRANTE_2 = ['21', '22', '23', '24', '25', '26', '27', '28'];
const CUADRANTE_4 = ['48', '47', '46', '45', '44', '43', '42', '41'];
const CUADRANTE_3 = ['31', '32', '33', '34', '35', '36', '37', '38'];

const ESTADOS_DISPONIBLES: {
  value: EstadoPiezaDental;
  label: string;
  bg: string;
  border: string;
}[] = [
  { value: 'sano', label: 'Sano', bg: '#f1f5f9', border: '#cbd5e1' },
  { value: 'caries', label: 'Caries', bg: '#fee2e2', border: '#fca5a5' },
  { value: 'obturacion', label: 'Obturación', bg: '#dbeafe', border: '#93c5fd' },
  { value: 'corona', label: 'Corona', bg: '#e0f2fe', border: '#7dd3fc' },
  { value: 'implante', label: 'Implante', bg: '#ccfbf1', border: '#5eead4' },
  { value: 'endodoncia', label: 'Endodoncia', bg: '#fef3c7', border: '#fcd34d' },
  { value: 'ausente', label: 'Ausente', bg: '#e5e7eb', border: '#9ca3af' },
];

export function OdontogramaFDI({
  piezas,
  estadoActivo,
  piezaSeleccionada,
  onCambiarEstadoActivo,
  onClickPieza,
}: {
  piezas: Record<string, EstadoPiezaDental>;
  estadoActivo: EstadoPiezaDental;
  piezaSeleccionada?: string;
  onCambiarEstadoActivo: (estado: EstadoPiezaDental) => void;
  onClickPieza: (codigoFdi: string) => void;
}) {
  function renderFilaCuadrantes(izquierda: string[], derecha: string[]) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(16, minmax(44px, 1fr))',
          gap: '4px',
        }}
      >
        {[...izquierda, ...derecha].map((codigo) => {
          const estado = piezas[codigo] || 'sano';
          const meta =
            ESTADOS_DISPONIBLES.find((e) => e.value === estado) || ESTADOS_DISPONIBLES[0];
          const esMarcada = piezaSeleccionada === codigo;
          const esLineaMediaDerecha = codigo === '11' || codigo === '41';

          return (
            <button
              key={codigo}
              type="button"
              onClick={() => onClickPieza(codigo)}
              style={{
                padding: '6px 2px',
                borderRadius: '8px',
                backgroundColor: meta.bg,
                border: esMarcada
                  ? '2px solid #0f172a'
                  : `1px solid ${meta.border}`,
                marginRight: esLineaMediaDerecha ? '6px' : '0px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                {codigo}
              </span>
              <span style={{ fontSize: '10px', fontWeight: 600, color: '#334155' }}>
                {meta.label}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #d6e3e7',
        borderRadius: '12px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <strong style={{ fontSize: '14px', color: '#0f172a' }}>
          Odontograma FDI (32 piezas)
        </strong>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {ESTADOS_DISPONIBLES.map((est) => {
            const activa = estadoActivo === est.value;
            return (
              <button
                key={est.value}
                type="button"
                onClick={() => onCambiarEstadoActivo(est.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  backgroundColor: est.bg,
                  border: activa ? '2px solid #0e848d' : `1px solid ${est.border}`,
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#0f172a',
                  cursor: 'pointer',
                }}
              >
                {est.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ overflowX: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 700,
            color: '#64748b',
          }}
        >
          <span>Superior Derecho (C1: 18–11)</span>
          <span>Arcada Superior</span>
          <span>Superior Izquierdo (C2: 21–28)</span>
        </div>

        {renderFilaCuadrantes(CUADRANTE_1, CUADRANTE_2)}

        <div style={{ height: '1px', backgroundColor: '#e2e8f0', margin: '2px 0' }} />

        {renderFilaCuadrantes(CUADRANTE_4, CUADRANTE_3)}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 700,
            color: '#64748b',
          }}
        >
          <span>Inferior Derecho (C4: 48–41)</span>
          <span>Arcada Inferior</span>
          <span>Inferior Izquierdo (C3: 31–38)</span>
        </div>
      </div>
    </div>
  );
}

export default OdontogramaFDI;
