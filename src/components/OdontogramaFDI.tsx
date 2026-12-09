'use client';

import React from 'react';

export type EstadoPiezaDental =
  | 'sano'
  | 'caries'
  | 'obturacion'
  | 'corona'
  | 'implante'
  | 'endodoncia'
  | 'ausente';

export type CaraDental = 'V' | 'L' | 'M' | 'D' | 'O';

export interface RegistroPiezaGrafico {
  estadoGeneral: EstadoPiezaDental;
  caras?: Partial<Record<CaraDental, 'caries' | 'obturacion'>>;
}

type TipoPieza = 'molar' | 'premolar' | 'canino' | 'incisivo';

const ARCO_SUPERIOR = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
];

const ARCO_INFERIOR = [
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38',
];

const HERRAMIENTAS: {
  value: EstadoPiezaDental;
  label: string;
  color: string;
  bg: string;
}[] = [
  { value: 'sano', label: 'Sano / Limpiar', color: '#475569', bg: '#f1f5f9' },
  { value: 'caries', label: 'Caries', color: '#dc2626', bg: '#fee2e2' },
  { value: 'obturacion', label: 'Obturación', color: '#2563eb', bg: '#dbeafe' },
  { value: 'corona', label: 'Corona', color: '#0284c7', bg: '#e0f2fe' },
  { value: 'implante', label: 'Implante', color: '#0d9488', bg: '#ccfbf1' },
  { value: 'endodoncia', label: 'Endodoncia', color: '#d97706', bg: '#fef3c7' },
  { value: 'ausente', label: 'Ausente', color: '#374151', bg: '#e5e7eb' },
];

function obtenerTipoPieza(codigo: string): TipoPieza {
  const n = Number(codigo.slice(1));
  if (n >= 6) return 'molar';
  if (n >= 4) return 'premolar';
  if (n === 3) return 'canino';
  return 'incisivo';
}

function colorRelleno(valor?: 'caries' | 'obturacion'): string {
  if (valor === 'caries') return '#ef4444';
  if (valor === 'obturacion') return '#3b82f6';
  return '#fffdf9';
}

function calcularPosicionArco(index: number, total: number, esSuperior: boolean) {
  const t = index / Math.max(1, total - 1); // 0..1
  const x = 44 + t * 712; // 44..756
  const centroDist = Math.abs(t - 0.5) * 2; // 0 en centro (11/21/41/31), 1 en extremos (18/28/48/38)

  // Superior: centro cerca de y=148, extremos suben hacia y=76 sin salirse ni pisar inferior
  // Inferior: centro cerca de y=262, extremos bajan hacia y=334 sin salirse ni pisar superior
  const y = esSuperior
    ? 148 - Math.pow(centroDist, 1.25) * 72
    : 262 + Math.pow(centroDist, 1.25) * 72;

  const rotacion = esSuperior ? (0.5 - t) * 24 : (t - 0.5) * 24;
  return { x, y, rotacion };
}

function PiezaOclusalSVG({
  codigo,
  esSuperior,
  x,
  y,
  rotacion,
  registro,
  seleccionada,
  onClickPieza,
  onClickCara,
}: {
  codigo: string;
  esSuperior: boolean;
  x: number;
  y: number;
  rotacion: number;
  registro: RegistroPiezaGrafico;
  seleccionada: boolean;
  onClickPieza: (codigo: string) => void;
  onClickCara: (codigo: string, cara: CaraDental) => void;
}) {
  const tipo = obtenerTipoPieza(codigo);
  const { estadoGeneral, caras = {} } = registro;
  const esAusente = estadoGeneral === 'ausente';
  const esCorona = estadoGeneral === 'corona';
  const esImplante = estadoGeneral === 'implante';
  const esEndodoncia = estadoGeneral === 'endodoncia';

  const rx = tipo === 'molar' ? 16 : tipo === 'premolar' ? 13.5 : 11;
  const ry = tipo === 'molar' ? 14 : tipo === 'premolar' ? 12 : 10;

  const caraVestibular: CaraDental = 'V';
  const caraLingual: CaraDental = 'L';
  const esDerecho = codigo.startsWith('1') || codigo.startsWith('4');
  const caraIzq: CaraDental = esDerecho ? 'D' : 'M';
  const caraDer: CaraDental = esDerecho ? 'M' : 'D';

  const offsetEtiquetaY = esSuperior ? -ry - 7 : ry + 15;

  return (
    <g
      transform={`translate(${x}, ${y}) rotate(${rotacion})`}
      onClick={() => onClickPieza(codigo)}
      style={{ cursor: 'pointer', opacity: esAusente ? 0.6 : 1 }}
    >
      {seleccionada && (
        <circle
          cx={0}
          cy={0}
          r={Math.max(rx, ry) + 4}
          fill="none"
          stroke="#0e848d"
          strokeWidth="2"
          strokeDasharray="3 2"
        />
      )}

      <ellipse
        cx={0}
        cy={0}
        rx={rx}
        ry={ry}
        fill={colorRelleno(caras.O)}
        stroke={esCorona ? '#0284c7' : '#334155'}
        strokeWidth={esCorona ? '2.2' : '1.4'}
      />

      <path
        d={`M ${-rx + 3} ${-ry + 3} Q 0 ${-ry - 1} ${rx - 3} ${-ry + 3} L ${rx - 5} ${-ry + 8} L ${-rx + 5} ${-ry + 8} Z`}
        fill={colorRelleno(caras[caraVestibular])}
        stroke="none"
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraVestibular);
        }}
      />
      <path
        d={`M ${-rx + 5} ${ry - 8} L ${rx - 5} ${ry - 8} L ${rx - 3} ${ry - 3} Q 0 ${ry + 1} ${-rx + 3} ${ry - 3} Z`}
        fill={colorRelleno(caras[caraLingual])}
        stroke="none"
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraLingual);
        }}
      />
      <rect
        x={-rx + 2}
        y={-ry + 7}
        width={5}
        height={Math.max(4, ry * 2 - 14)}
        fill={colorRelleno(caras[caraIzq])}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraIzq);
        }}
      />
      <rect
        x={rx - 7}
        y={-ry + 7}
        width={5}
        height={Math.max(4, ry * 2 - 14)}
        fill={colorRelleno(caras[caraDer])}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraDer);
        }}
      />

      {tipo === 'molar' && (
        <g stroke="#475569" strokeWidth="1.2" fill="none" pointerEvents="none">
          <line x1={-rx + 4} y1={0} x2={rx - 4} y2={0} />
          <line x1={0} y1={-ry + 4} x2={0} y2={ry - 4} />
          <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} />
        </g>
      )}
      {tipo === 'premolar' && (
        <g stroke="#475569" strokeWidth="1.2" fill="none" pointerEvents="none">
          <line x1={-rx + 4} y1={0} x2={rx - 4} y2={0} />
          <line x1={0} y1={-4} x2={0} y2={4} />
        </g>
      )}
      {(tipo === 'canino' || tipo === 'incisivo') && (
        <line
          x1={-rx + 4}
          y1={0}
          x2={rx - 4}
          y2={0}
          stroke="#64748b"
          strokeWidth="1.1"
          pointerEvents="none"
        />
      )}

      {esImplante && (
        <circle
          cx={0}
          cy={0}
          r="4.5"
          fill="#ccfbf1"
          stroke="#0d9488"
          strokeWidth="1.8"
          pointerEvents="none"
        />
      )}
      {esEndodoncia && (
        <circle
          cx={0}
          cy={0}
          r="4"
          fill="#fef3c7"
          stroke="#d97706"
          strokeWidth="1.8"
          pointerEvents="none"
        />
      )}
      {esAusente && (
        <g stroke="#374151" strokeWidth="2.3" pointerEvents="none">
          <line x1={-rx + 2} y1={-ry + 2} x2={rx - 2} y2={ry - 2} />
          <line x1={rx - 2} y1={-ry + 2} x2={-rx + 2} y2={ry - 2} />
        </g>
      )}

      <text
        x={0}
        y={offsetEtiquetaY}
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        fill="#0f172a"
        pointerEvents="none"
      >
        {codigo}
      </text>
    </g>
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
    if (
      onClickCara &&
      (estadoActivo === 'caries' || estadoActivo === 'obturacion' || estadoActivo === 'sano')
    ) {
      onClickCara(codigo, cara);
    } else {
      onClickPieza(codigo);
    }
  }

  return (
    <div
      style={{
        backgroundColor: '#f7f3e8',
        border: '1px solid #dfd7c3',
        borderRadius: '14px',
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
        <div>
          <strong style={{ fontSize: '14px', color: '#1e293b', letterSpacing: '0.5px' }}>
            ODONTOGRAMA DE ARCADAS · VISTA OCLUSAL (FDI)
          </strong>
          <div style={{ fontSize: '11px', color: '#475569' }}>
            Haz clic en cada pieza o cara (V, L/P, M, D, O) para registrar hallazgos y sincronizar con Tetoque.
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

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox="0 0 800 410"
          style={{ width: '100%', minWidth: '640px', height: 'auto', display: 'block' }}
        >
          {/* Encía arcada superior (centrada en los dientes superiores) */}
          <path
            d="M 24 156 C 24 52, 776 52, 776 156 L 732 156 C 724 94, 76 94, 68 156 Z"
            fill="#f3b6c2"
            opacity="0.72"
          />

          {/* Encía arcada inferior (centrada en los dientes inferiores) */}
          <path
            d="M 24 254 C 24 358, 776 358, 776 254 L 68 254 C 76 316, 724 316, 732 254 Z"
            fill="#f3b6c2"
            opacity="0.72"
          />

          {/* Línea interarcada horizontal y línea media vertical */}
          <line
            x1="24"
            y1="205"
            x2="776"
            y2="205"
            stroke="#64748b"
            strokeWidth="1.2"
            strokeDasharray="5 4"
          />
          <line
            x1="400"
            y1="22"
            x2="400"
            y2="388"
            stroke="#94a3b8"
            strokeWidth="1.1"
            strokeDasharray="4 4"
          />

          <text x="28" y="28" fontSize="11" fontWeight="700" fill="#475569">
            DERECHA (C1 / C4)
          </text>
          <text x="772" y="28" textAnchor="end" fontSize="11" fontWeight="700" fill="#475569">
            IZQUIERDA (C2 / C3)
          </text>

          {ARCO_SUPERIOR.map((codigo, idx) => {
            const pos = calcularPosicionArco(idx, ARCO_SUPERIOR.length, true);
            return (
              <PiezaOclusalSVG
                key={codigo}
                codigo={codigo}
                esSuperior={true}
                x={pos.x}
                y={pos.y}
                rotacion={pos.rotacion}
                registro={obtenerRegistro(codigo)}
                seleccionada={piezaSeleccionada === codigo}
                onClickPieza={onClickPieza}
                onClickCara={manejarClickCara}
              />
            );
          })}

          {ARCO_INFERIOR.map((codigo, idx) => {
            const pos = calcularPosicionArco(idx, ARCO_INFERIOR.length, false);
            return (
              <PiezaOclusalSVG
                key={codigo}
                codigo={codigo}
                esSuperior={false}
                x={pos.x}
                y={pos.y}
                rotacion={pos.rotacion}
                registro={obtenerRegistro(codigo)}
                seleccionada={piezaSeleccionada === codigo}
                onClickPieza={onClickPieza}
                onClickCara={manejarClickCara}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default OdontogramaFDI;
