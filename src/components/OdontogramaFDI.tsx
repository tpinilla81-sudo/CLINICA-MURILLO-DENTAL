'use client';

import React from 'react';
import { EstadoPiezaDental } from '@/lib/datosClinica';

export type CaraDental = 'V' | 'L' | 'M' | 'D' | 'O';

export interface RegistroPiezaGrafico {
  estadoGeneral: EstadoPiezaDental;
  caras?: Partial<Record<CaraDental, 'caries' | 'obturacion'>>;
}

const CUADRANTE_1 = ['18', '17', '16', '15', '14', '13', '12', '11'];
const CUADRANTE_2 = ['21', '22', '23', '24', '25', '26', '27', '28'];
const CUADRANTE_4 = ['48', '47', '46', '45', '44', '43', '42', '41'];
const CUADRANTE_3 = ['31', '32', '33', '34', '35', '36', '37', '38'];

const HERRAMIENTAS: {
  value: EstadoPiezaDental;
  label: string;
  color: string;
  bg: string;
  detalle: string;
}[] = [
  { value: 'sano', label: 'Sano / Limpiar', color: '#475569', bg: '#f1f5f9', detalle: 'Restaura pieza' },
  { value: 'caries', label: 'Caries (cara)', color: '#dc2626', bg: '#fee2e2', detalle: 'Pinta cara en rojo' },
  { value: 'obturacion', label: 'Obturación (cara)', color: '#2563eb', bg: '#dbeafe', detalle: 'Pinta cara en azul' },
  { value: 'corona', label: 'Corona', color: '#0284c7', bg: '#e0f2fe', detalle: 'Pieza completa' },
  { value: 'implante', label: 'Implante', color: '#0d9488', bg: '#ccfbf1', detalle: 'Fijación en raíz' },
  { value: 'endodoncia', label: 'Endodoncia', color: '#d97706', bg: '#fef3c7', detalle: 'Conducto radicular' },
  { value: 'ausente', label: 'Ausente', color: '#374151', bg: '#e5e7eb', detalle: 'Marca con X' },
];

function colorCara(valor?: 'caries' | 'obturacion'): string {
  if (valor === 'caries') return '#ef4444';
  if (valor === 'obturacion') return '#3b82f6';
  return '#ffffff';
}

function PiezaDentalSVG({
  codigo,
  esSuperior,
  registro,
  seleccionada,
  onClickCara,
  onClickPieza,
}: {
  codigo: string;
  esSuperior: boolean;
  registro: RegistroPiezaGrafico;
  seleccionada: boolean;
  onClickCara: (codigo: string, cara: CaraDental) => void;
  onClickPieza: (codigo: string) => void;
}) {
  const { estadoGeneral, caras = {} } = registro;
  const esAusente = estadoGeneral === 'ausente';
  const esCorona = estadoGeneral === 'corona';
  const esImplante = estadoGeneral === 'implante';
  const esEndodoncia = estadoGeneral === 'endodoncia';

  // Trapecios de las 5 caras sobre caja 44x44 (centro en 8, 8..36, 36)
  // Superior: arriba=V, abajo=L | Inferior: arriba=L, abajo=V
  const caraArriba: CaraDental = esSuperior ? 'V' : 'L';
  const caraAbajo: CaraDental = esSuperior ? 'L' : 'V';
  // Derecho anatomico (C1 y C4): izquierda=D, derecha=M | Izquierdo anatomico (C2 y C3): izquierda=M, derecha=D
  const esLadoDerechoPaciente = codigo.startsWith('1') || codigo.startsWith('4');
  const caraIzquierda: CaraDental = esLadoDerechoPaciente ? 'D' : 'M';
  const caraDerecha: CaraDental = esLadoDerechoPaciente ? 'M' : 'D';

  const renderRaiz = () => (
    <svg width="44" height="26" viewBox="0 0 44 26" style={{ display: 'block' }}>
      {esImplante ? (
        <g transform={esSuperior ? 'translate(0,0)' : 'translate(0,26) scale(1,-1)'}>
          <rect x="17" y="4" width="10" height="19" rx="2" fill="#ccfbf1" stroke="#0d9488" strokeWidth="1.5" />
          <line x1="15" y1="8" x2="29" y2="8" stroke="#0d9488" strokeWidth="1.6" />
          <line x1="15" y1="12" x2="29" y2="12" stroke="#0d9488" strokeWidth="1.6" />
          <line x1="15" y1="16" x2="29" y2="16" stroke="#0d9488" strokeWidth="1.6" />
          <line x1="16" y1="20" x2="28" y2="20" stroke="#0d9488" strokeWidth="1.6" />
        </g>
      ) : (
        <g transform={esSuperior ? 'translate(0,0)' : 'translate(0,26) scale(1,-1)'}>
          <path
            d="M12 25 L16 5 Q22 1 28 5 L32 25 Z"
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth="1.3"
          />
          {esEndodoncia && (
            <line
              x1="22"
              y1="5"
              x2="22"
              y2="24"
              stroke="#d97706"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}
        </g>
      )}
    </svg>
  );

  const renderCorona5Caras = () => (
    <svg width="44" height="44" viewBox="0 0 44 44" style={{ display: 'block' }}>
      {/* Cara superior */}
      <polygon
        points="4,4 40,4 31,13 13,13"
        fill={colorCara(caras[caraArriba])}
        stroke={esCorona ? '#0284c7' : '#64748b'}
        strokeWidth={esCorona ? '1.8' : '1.1'}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraArriba);
        }}
        style={{ cursor: 'pointer' }}
      />
      {/* Cara inferior */}
      <polygon
        points="13,31 31,31 40,40 4,40"
        fill={colorCara(caras[caraAbajo])}
        stroke={esCorona ? '#0284c7' : '#64748b'}
        strokeWidth={esCorona ? '1.8' : '1.1'}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraAbajo);
        }}
        style={{ cursor: 'pointer' }}
      />
      {/* Cara izquierda */}
      <polygon
        points="4,4 13,13 13,31 4,40"
        fill={colorCara(caras[caraIzquierda])}
        stroke={esCorona ? '#0284c7' : '#64748b'}
        strokeWidth={esCorona ? '1.8' : '1.1'}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraIzquierda);
        }}
        style={{ cursor: 'pointer' }}
      />
      {/* Cara derecha */}
      <polygon
        points="40,4 40,40 31,31 31,13"
        fill={colorCara(caras[caraDerecha])}
        stroke={esCorona ? '#0284c7' : '#64748b'}
        strokeWidth={esCorona ? '1.8' : '1.1'}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraDerecha);
        }}
        style={{ cursor: 'pointer' }}
      />
      {/* Cara central (Oclusal / Incisal) */}
      <rect
        x="13"
        y="13"
        width="18"
        height="18"
        fill={colorCara(caras.O)}
        stroke={esCorona ? '#0284c7' : '#64748b'}
        strokeWidth={esCorona ? '1.8' : '1.1'}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, 'O');
        }}
        style={{ cursor: 'pointer' }}
      />

      {/* Aro de Corona */}
      {esCorona && (
        <rect
          x="2.5"
          y="2.5"
          width="39"
          height="39"
          rx="6"
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.6"
          pointerEvents="none"
        />
      )}

      {/* Aspa de Ausente */}
      {esAusente && (
        <g pointerEvents="none">
          <line x1="4" y1="4" x2="40" y2="40" stroke="#374151" strokeWidth="3" />
          <line x1="40" y1="4" x2="4" y2="40" stroke="#374151" strokeWidth="3" />
        </g>
      )}
    </svg>
  );

  return (
    <div
      onClick={() => onClickPieza(codigo)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '4px 2px',
        borderRadius: '8px',
        backgroundColor: seleccionada ? '#eef7f9' : '#ffffff',
        border: seleccionada ? '1.5px solid #0e848d' : '1px solid #e2e8f0',
        opacity: esAusente ? 0.65 : 1,
        cursor: 'pointer',
        userSelect: 'none',
      }}
      title={`Pieza ${codigo} · ${estadoGeneral}`}
    >
      {esSuperior ? (
        <>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
            {codigo}
          </span>
          {renderRaiz()}
          {renderCorona5Caras()}
        </>
      ) : (
        <>
          {renderCorona5Caras()}
          {renderRaiz()}
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
            {codigo}
          </span>
        </>
      )}
    </div>
  );
}

export function OdontogramaFDI({
  piezas,
  registrosGraficos,
  estadoActivo,
  piezaSeleccionada,
  onCambiarEstadoActivo,
  onClickPieza,
  onClickCara,
}: {
  piezas: Record<string, EstadoPiezaDental>;
  registrosGraficos?: Record<string, RegistroPiezaGrafico>;
  estadoActivo: EstadoPiezaDental;
  piezaSeleccionada?: string;
  onCambiarEstadoActivo: (estado: EstadoPiezaDental) => void;
  onClickPieza: (codigoFdi: string) => void;
  onClickCara?: (codigoFdi: string, cara: CaraDental) => void;
}) {
  function obtenerRegistro(codigo: string): RegistroPiezaGrafico {
    if (registrosGraficos?.[codigo]) return registrosGraficos[codigo];
    return { estadoGeneral: piezas[codigo] || 'sano', caras: {} };
  }

  function manejarClickCara(codigo: string, cara: CaraDental) {
    if (onClickCara && (estadoActivo === 'caries' || estadoActivo === 'obturacion' || estadoActivo === 'sano')) {
      onClickCara(codigo, cara);
    } else {
      onClickPieza(codigo);
    }
  }

  function renderArcada(izquierda: string[], derecha: string[], esSuperior: boolean) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(16, minmax(48px, 1fr))',
          gap: '4px',
        }}
      >
        {[...izquierda, ...derecha].map((codigo) => {
          const esLineaMedia = codigo === '11' || codigo === '41';
          return (
            <div key={codigo} style={{ marginRight: esLineaMedia ? '8px' : '0px' }}>
              <PiezaDentalSVG
                codigo={codigo}
                esSuperior={esSuperior}
                registro={obtenerRegistro(codigo)}
                seleccionada={piezaSeleccionada === codigo}
                onClickCara={manejarClickCara}
                onClickPieza={onClickPieza}
              />
            </div>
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
        gap: '12px',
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
        <div>
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>
            Odontograma Gráfico FDI (Anatómico · 5 caras por pieza)
          </strong>
          <div style={{ fontSize: '11px', color: '#64748b' }}>
            Haz clic en cada cara (V, L/P, M, D, O) para caries/obturación o en la raíz/pieza para corona, implante, endodoncia o ausente.
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {HERRAMIENTAS.map((h) => {
            const activa = estadoActivo === h.value;
            return (
              <button
                key={h.value}
                type="button"
                onClick={() => onCambiarEstadoActivo(h.value)}
                title={h.detalle}
                style={{
                  padding: '5px 9px',
                  borderRadius: '7px',
                  backgroundColor: h.bg,
                  border: activa ? `2px solid ${h.color}` : '1px solid #cbd5e1',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#0f172a',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: h.color,
                    display: 'inline-block',
                  }}
                />
                {h.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ overflowX: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '4px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 700,
            color: '#64748b',
          }}
        >
          <span>Cuadrante 1 · Superior Derecho (18–11)</span>
          <span>Línea Media</span>
          <span>Cuadrante 2 · Superior Izquierdo (21–28)</span>
        </div>

        {renderArcada(CUADRANTE_1, CUADRANTE_2, true)}

        <div style={{ height: '1px', backgroundColor: '#cbd5e1', margin: '2px 0' }} />

        {renderArcada(CUADRANTE_4, CUADRANTE_3, false)}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 700,
            color: '#64748b',
          }}
        >
          <span>Cuadrante 4 · Inferior Derecho (48–41)</span>
          <span>Línea Media</span>
          <span>Cuadrante 3 · Inferior Izquierdo (31–38)</span>
        </div>
      </div>
    </div>
  );
}

export default OdontogramaFDI;
