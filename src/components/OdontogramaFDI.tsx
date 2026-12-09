'use client';

import React from 'react';
import { EstadoPiezaDental } from '@/lib/datosClinica';

export type CaraDental = 'V' | 'L' | 'M' | 'D' | 'O';

export interface RegistroPiezaGrafico {
  estadoGeneral: EstadoPiezaDental;
  caras?: Partial<Record<CaraDental, 'caries' | 'obturacion'>>;
}

type TipoPieza = 'molar' | 'premolar' | 'canino' | 'incisivo';

// Orden de izquierda a derecha en pantalla (vista oclusal):
// Superior izq en pantalla = Cuadrante 1 (18..11) | Superior der en pantalla = Cuadrante 2 (21..28)
const ARCO_SUPERIOR = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
];

// Inferior izq en pantalla = Cuadrante 4 (48..41) | Inferior der en pantalla = Cuadrante 3 (31..38)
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
  // index 0..15 -> x de 30 a 790
  const t = index / Math.max(1, total - 1); // 0..1
  const x = 36 + t * 728;
  // Curvatura de herradura: extremos más abiertos/separados de la línea media y centro más cerca de la línea media
  const centroDist = Math.abs(t - 0.5) * 2; // 0 en centro, 1 en extremos
  const y = esSuperior
    ? 24 + Math.pow(centroDist, 1.35) * 98
    : 156 - Math.pow(centroDist, 1.35) * 98;
  const rotacion = esSuperior ? (0.5 - t) * 28 : (t - 0.5) * 28;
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

  const rx = tipo === 'molar' ? 18 : tipo === 'premolar' ? 15 : 12.5;
  const ry = tipo === 'molar' ? 16 : tipo === 'premolar' ? 14 : 11.5;

  const caraVestibular: CaraDental = 'V';
  const caraLingual: CaraDental = 'L';
  const esDerecho = codigo.startsWith('1') || codigo.startsWith('4');
  const caraIzq: CaraDental = esDerecho ? 'D' : 'M';
  const caraDer: CaraDental = esDerecho ? 'M' : 'D';

  const offsetEtiquetaY = esSuperior ? -ry - 12 : ry + 20;

  return (
    <g
      transform={`translate(${x}, ${y}) rotate(${rotacion})`}
      onClick={() => onClickPieza(codigo)}
      style={{ cursor: 'pointer', opacity: esAusente ? 0.55 : 1 }}
    >
      {seleccionada && (
        <circle
          cx={0}
          cy={0}
          r={Math.max(rx, ry) + 5}
          fill="none"
          stroke="#0e848d"
          strokeWidth="2"
          strokeDasharray="3 2"
        />
      )}

      {/* Contorno oclusal de la pieza */}
      <ellipse
        cx={0}
        cy={0}
        rx={rx}
        ry={ry}
        fill={colorRelleno(caras.O)}
        stroke={esCorona ? '#0284c7' : '#334155'}
        strokeWidth={esCorona ? '2.2' : '1.4'}
      />

      {/* Zonas clicables internas (Vestibular arriba, Lingual abajo, Mesial/Distal lados) */}
      <path
        d={`M ${-rx + 3} ${-ry + 4} Q 0 ${-ry - 1} ${rx - 3} ${-ry + 4} L ${rx - 6} ${-ry + 9} L ${-rx + 6} ${-ry + 9} Z`}
        fill={colorRelleno(caras[caraVestibular])}
        stroke="none"
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraVestibular);
        }}
      />
      <path
        d={`M ${-rx + 6} ${ry - 9} L ${rx - 6} ${ry - 9} L ${rx - 3} ${ry - 4} Q 0 ${ry + 1} ${-rx + 3} ${ry - 4} Z`}
        fill={colorRelleno(caras[caraLingual])}
        stroke="none"
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraLingual);
        }}
      />
      <rect
        x={-rx + 2}
        y={-ry + 8}
        width={6}
        height={Math.max(4, ry * 2 - 16)}
        fill={colorRelleno(caras[caraIzq])}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraIzq);
        }}
      />
      <rect
        x={rx - 8}
        y={-ry + 8}
        width={6}
        height={Math.max(4, ry * 2 - 16)}
        fill={colorRelleno(caras[caraDer])}
        onClick={(e) => {
          e.stopPropagation();
          onClickCara(codigo, caraDer);
        }}
      />

      {/* Surcos anatómicos según morfología */}
      {tipo === 'molar' && (
        <g stroke="#475569" strokeWidth="1.2" fill="none" pointerEvents="none">
          <line x1={-rx + 5} y1={0} x2={rx - 5} y2={0} />
          <line x1={0} y1={-ry + 5} x2={0} y2={ry - 5} />
          <line x1={-4} y1={-4} x2={4} y2={4} />
        </g>
      )}
      {tipo === 'premolar' && (
        <g stroke="#475569" strokeWidth="1.2" fill="none" pointerEvents="none">
          <line x1={-rx + 5} y1={0} x2={rx - 5} y2={0} />
          <line x1={0} y1={-5} x2={0} y2={5} />
        </g>
      )}
      {(tipo === 'canino' || tipo === 'incisivo') && (
        <line
          x1={-rx + 5}
          y1={0}
          x2={rx - 5}
          y2={0}
          stroke="#64748b"
          strokeWidth="1.1"
          pointerEvents="none"
        />
      )}

      {/* Marcadores clínicos especiales */}
      {esImplante && (
        <circle
          cx={0}
          cy={0}
          r="5"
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
          r="4.5"
          fill="#fef3c7"
          stroke="#d97706"
          strokeWidth="1.8"
          pointerEvents="none"
        />
      )}
      {esAusente && (
        <g stroke="#374151" strokeWidth="2.4" pointerEvents="none">
          <line x1={-rx + 2} y1={-ry + 2} x2={rx - 2} y2={ry - 2} />
          <line x1={rx - 2} y1={-ry + 2} x2={-rx + 2} y2={ry - 2} />
        </g>
      )}

      {/* Número FDI exterior */}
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
          viewBox="0 0 800 360"
          style={{ width: '100%', minWidth: '640px', height: 'auto', display: 'block' }}
        >
          {/* Encía arcada superior */}
          <path
            d="M 16 142 C 16 12, 784 12, 784 142 L 732 142 C 724 58, 76 58, 68 142 Z"
            fill="#f3b6c2"
            opacity="0.75"
          />

          {/* Encía arcada inferior */}
          <path
            d="M 16 218 C 16 348, 784 348, 784 218 L 68 218 C 76 302, 724 302, 732 218 Z"
            fill="#f3b6c2"
            opacity="0.75"
          />

          {/* Línea interarcada y línea media */}
          <line
            x1="20"
            y1="180"
            x2="780"
            y2="180"
            stroke="#64748b"
            strokeWidth="1.2"
            strokeDasharray="5 4"
          />
          <line
            x1="400"
            y1="14"
            x2="400"
            y2="346"
            stroke="#94a3b8"
            strokeWidth="1.1"
            strokeDasharray="4 4"
          />

          {/* Etiquetas de lados */}
          <text x="26" y="34" fontSize="11" fontWeight="700" fill="#475569">
            DERECHA (C1 / C4)
          </text>
          <text x="774" y="34" textAnchor="end" fontSize="11" fontWeight="700" fill="#475569">
            IZQUIERDA (C2 / C3)
          </text>

          {/* Piezas arcada superior */}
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

          {/* Piezas arcada inferior */}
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
