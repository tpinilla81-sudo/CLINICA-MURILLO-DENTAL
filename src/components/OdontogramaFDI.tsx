'use client';

import React, { useState } from 'react';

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
type Denticion = 'permanente' | 'temporal';

/**
 * Odontograma con la notación internacional FDI (doble dígito),
 * dibujado con piezas ANATÓMICAS (corona + raíces) al estilo de la lámina
 * dental elegida por la clínica:
 *   · Las piezas se disponen en abanico siguiendo la arcada: los incisivos
 *     verticales y los molares casi horizontales, con las raíces convergiendo
 *     hacia el centro del maxilar (como en el gráfico de referencia).
 *   · Encía rosada con degradado en el interior de cada arcada.
 *   · Números FDI fuera de la arcada, coloreados por cuadrante:
 *     Permanente: C1 18-11 (naranja) · C2 21-28 (azul) · C3 31-38 (verde) · C4 41-48 (azul oscuro)
 *     Temporal:   C5 55-51 · C6 61-65 · C7 71-75 · C8 81-85
 *   · Rótulos «Cuadrante N» sobre la encía y etiquetas verticales de maxilar.
 * La interactividad es la misma de siempre: clic por pieza (PIEZA_COMPLETA)
 * y por cara (V/L/M/D con bandas sobre la corona), sincronía con Tetoque.
 */
const ARCO_SUPERIOR_PERMANENTE = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
];

const ARCO_INFERIOR_PERMANENTE = [
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38',
];

const ARCO_SUPERIOR_TEMPORAL = [
  '55', '54', '53', '52', '51',
  '61', '62', '63', '64', '65',
];

const ARCO_INFERIOR_TEMPORAL = [
  '85', '84', '83', '82', '81',
  '71', '72', '73', '74', '75',
];

/** Color del número de cada pieza según su cuadrante (como en el gráfico elegido). */
const COLOR_CUADRANTE: Record<string, string> = {
  '1': '#d97706', // C1 superior derecho (naranja)
  '2': '#0284c7', // C2 superior izquierdo (azul)
  '3': '#059669', // C3 inferior izquierdo (verde)
  '4': '#1d4ed8', // C4 inferior derecho (azul oscuro)
  '5': '#f59e0b', // C5 temporal sup. derecho
  '6': '#0ea5e9', // C6 temporal sup. izquierdo
  '7': '#10b981', // C7 temporal inf. izquierdo
  '8': '#3b82f6', // C8 temporal inf. derecho
};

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

const MARFIL = '#fffdf7';
const MARFIL_RAIZ = '#f7eeda';
const CONTORNO = '#334155';
const TEAL_TEXTO = '#2E4A55';

function obtenerTipoPieza(codigo: string, denticion: Denticion): TipoPieza {
  const n = Number(codigo.slice(1));
  if (denticion === 'temporal') {
    // Dentición temporal: 51/61-52/62 incisivos, 53/63 canino, 54/64 y 55/65 molares.
    if (n >= 4) return 'molar';
    if (n === 3) return 'canino';
    return 'incisivo';
  }
  if (n >= 6) return 'molar';
  if (n >= 4) return 'premolar';
  if (n === 3) return 'canino';
  return 'incisivo';
}

function colorRelleno(valor?: 'caries' | 'obturacion'): string {
  if (valor === 'caries') return '#ef4444';
  if (valor === 'obturacion') return '#3b82f6';
  return MARFIL;
}

/* ============================================================
 * Geometría del abanico: cada pieza se coloca sobre una elipse
 * (la arcada) y se rota para que su raíz apunte al centro del
 * maxilar, como en la lámina de referencia.
 * ============================================================ */
interface GeometriaArco {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  phiMax: number;
}

const GEO: Record<Denticion, { sup: GeometriaArco; inf: GeometriaArco }> = {
  permanente: {
    sup: { cx: 400, cy: 55, rx: 348, ry: 180, phiMax: 58 },
    inf: { cx: 400, cy: 485, rx: 348, ry: 175, phiMax: 58 },
  },
  temporal: {
    sup: { cx: 400, cy: 55, rx: 348, ry: 180, phiMax: 47 },
    inf: { cx: 400, cy: 485, rx: 348, ry: 175, phiMax: 47 },
  },
};

function posicionPieza(
  indice: number,
  total: number,
  esSuperior: boolean,
  denticion: Denticion,
) {
  const geo = GEO[denticion][esSuperior ? 'sup' : 'inf'];
  const paso = (2 * geo.phiMax) / total;
  const phi = -geo.phiMax + paso * (indice + 0.5);
  const rad = (phi * Math.PI) / 180;
  const x = geo.cx - geo.rx * Math.sin(rad);
  const y = esSuperior ? geo.cy + geo.ry * Math.cos(rad) : geo.cy - geo.ry * Math.cos(rad);
  const dx = geo.cx - x;
  const dy = geo.cy - y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len; // dirección de la raíz (hacia el centro del maxilar)
  const refY = esSuperior ? -1 : 1; // eje local de la raíz (-1 = hacia arriba)
  const rot = (Math.atan2(-refY * ux, refY * uy) * 180) / Math.PI;
  return { x, y, rot };
}

/* ============================================================
 * Medidas y dibujo anatómico de cada tipo de pieza.
 * Coordenadas locales canónicas (piezas superiores): la corona
 * ocupa y ∈ [0, ch] (hacia fuera de la arcada) y la raíz y ∈ [-rl, 0].
 * Para las piezas inferiores se multiplica y por m = -1.
 * ============================================================ */
interface Medidas {
  w: number;
  ch: number;
  rl: number;
}

function medidasPieza(tipo: TipoPieza, denticion: Denticion, codigo: string): Medidas {
  const central = codigo.endsWith('1');
  if (denticion === 'temporal') {
    if (tipo === 'molar') return { w: 13, ch: 13.5, rl: 10.5 };
    if (tipo === 'canino') return { w: 8.5, ch: 14, rl: 12 };
    return { w: central ? 9 : 8, ch: 13, rl: 11 };
  }
  if (tipo === 'molar') return { w: 15, ch: 15, rl: 12.5 };
  if (tipo === 'premolar') return { w: 12, ch: 14.5, rl: 13.5 };
  if (tipo === 'canino') return { w: 10.5, ch: 17, rl: 18 };
  return { w: central ? 11.5 : 10, ch: central ? 16 : 15.5, rl: central ? 15 : 14.5 };
}

/** Silueta de la corona según el tipo de pieza (con y multiplicada por m).
 *  Lados rectos y borde oclusal festoneado para que cada tipo se lea
 *  con nitidez incluso a tamaño pequeño. */
function pathCorona(tipo: TipoPieza, m: number, { w, ch }: Medidas): string {
  const w2 = w / 2;
  const p = (x: number, y: number) => `${x.toFixed(2)} ${(y * m).toFixed(2)}`;
  if (tipo === 'incisivo') {
    // Rectangular con borde incisal plano y esquinas suaves.
    return `M ${p(-w2, 0)} L ${p(-w2, ch * 0.8)} Q ${p(-w2, ch * 0.96)} ${p(-w * 0.36, ch)} L ${p(w * 0.36, ch)} Q ${p(w2, ch * 0.96)} ${p(w2, ch * 0.8)} L ${p(w2, 0)} Q ${p(0, -ch * 0.08)} ${p(-w2, 0)} Z`;
  }
  if (tipo === 'canino') {
    // Cúspide puntiaguda única.
    return `M ${p(-w2, 0)} L ${p(-w2, ch * 0.45)} C ${p(-w2, ch * 0.75)} ${p(-w * 0.3, ch * 0.9)} ${p(0, ch)} C ${p(w * 0.3, ch * 0.9)} ${p(w2, ch * 0.75)} ${p(w2, ch * 0.45)} L ${p(w2, 0)} Q ${p(0, -ch * 0.08)} ${p(-w2, 0)} Z`;
  }
  if (tipo === 'premolar') {
    // Dos cúspides con surco central.
    return `M ${p(-w2, 0)} L ${p(-w2, ch * 0.78)} Q ${p(-w * 0.46, ch * 0.92)} ${p(-w * 0.3, ch)} Q ${p(-w * 0.15, ch * 0.8)} ${p(0, ch * 0.88)} Q ${p(w * 0.15, ch * 0.8)} ${p(w * 0.3, ch)} Q ${p(w * 0.46, ch * 0.92)} ${p(w2, ch * 0.78)} L ${p(w2, 0)} Q ${p(0, -ch * 0.08)} ${p(-w2, 0)} Z`;
  }
  // Molar: cuerpo ancho con tres cúspides visibles.
  return `M ${p(-w2, 0)} L ${p(-w2, ch * 0.7)} Q ${p(-w * 0.48, ch * 0.84)} ${p(-w * 0.34, ch)} Q ${p(-w * 0.17, ch * 0.78)} ${p(0, ch * 0.86)} Q ${p(w * 0.17, ch * 0.78)} ${p(w * 0.34, ch)} Q ${p(w * 0.48, ch * 0.84)} ${p(w2, ch * 0.7)} L ${p(w2, 0)} Q ${p(0, -ch * 0.08)} ${p(-w2, 0)} Z`;
}

/** Raíces: una cónica (incisivo, canino, premolar) o dos divergentes (molar). */
function pathRaices(tipo: TipoPieza, m: number, { w, ch, rl }: Medidas): string {
  const p = (x: number, y: number) => `${x.toFixed(2)} ${(y * m).toFixed(2)}`;
  if (tipo === 'molar') {
    return (
      `M ${p(-w * 0.42, 0)} C ${p(-w * 0.5, -rl * 0.25)} ${p(-w * 0.44, -rl * 0.75)} ${p(-w * 0.4, -rl)} ` +
      `C ${p(-w * 0.32, -rl * 0.7)} ${p(-w * 0.2, -rl * 0.2)} ${p(-w * 0.09, 0)} Z ` +
      `M ${p(w * 0.42, 0)} C ${p(w * 0.5, -rl * 0.25)} ${p(w * 0.44, -rl * 0.75)} ${p(w * 0.4, -rl)} ` +
      `C ${p(w * 0.32, -rl * 0.7)} ${p(w * 0.2, -rl * 0.2)} ${p(w * 0.09, 0)} Z`
    );
  }
  return `M ${p(-w * 0.36, 0)} C ${p(-w * 0.36, -rl * 0.28)} ${p(-w * 0.1, -rl * 0.72)} ${p(0, -rl)} C ${p(w * 0.1, -rl * 0.72)} ${p(w * 0.36, -rl * 0.28)} ${p(w * 0.36, 0)} Q ${p(0, ch * 0.05)} ${p(-w * 0.36, 0)} Z`;
}

function PiezaAnatomicaSVG({
  codigo,
  denticion,
  esSuperior,
  x,
  y,
  rot,
  registro,
  seleccionada,
  onClickPieza,
  onClickCara,
}: {
  codigo: string;
  denticion: Denticion;
  esSuperior: boolean;
  x: number;
  y: number;
  rot: number;
  registro: RegistroPiezaGrafico;
  seleccionada: boolean;
  onClickPieza: (codigo: string) => void;
  onClickCara: (codigo: string, cara: CaraDental) => void;
}) {
  const tipo = obtenerTipoPieza(codigo, denticion);
  const medidas = medidasPieza(tipo, denticion, codigo);
  const { w, ch, rl } = medidas;
  const { estadoGeneral, caras = {} } = registro;
  const m = esSuperior ? 1 : -1;

  const esAusente = estadoGeneral === 'ausente';
  const esCorona = estadoGeneral === 'corona';
  const esImplante = estadoGeneral === 'implante';
  const esEndodoncia = estadoGeneral === 'endodoncia';

  const caraVestibular: CaraDental = 'V';
  const caraLingual: CaraDental = 'L';
  const esDerecho = codigo.startsWith('1') || codigo.startsWith('4') || codigo.startsWith('5') || codigo.startsWith('8');
  const caraIzq: CaraDental = esDerecho ? 'D' : 'M';
  const caraDer: CaraDental = esDerecho ? 'M' : 'D';

  const colorCuadrante = COLOR_CUADRANTE[codigo[0]] || '#0f172a';
  const clipId = `clip-corona-${codigo}`;

  const dCorona = pathCorona(tipo, m, medidas);
  const dRaices = pathRaices(tipo, m, medidas);
  const bandaLateral = w * 0.18;

  return (
    <g
      transform={`translate(${x}, ${y}) rotate(${rot})`}
      onClick={() => onClickPieza(codigo)}
      style={{ cursor: 'pointer', opacity: esAusente ? 0.45 : 1 }}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={dCorona} />
        </clipPath>
      </defs>

      {seleccionada && (
        <ellipse
          cx={0}
          cy={(m * (ch - rl)) / 2}
          rx={w * 0.62 + 2.5}
          ry={(ch + rl) / 2 + 2.5}
          fill="none"
          stroke="#0e848d"
          strokeWidth="1.8"
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}

      {/* Raíces (clic = pieza completa, como siempre) */}
      <path d={dRaices} fill={MARFIL_RAIZ} stroke={CONTORNO} strokeWidth="1.3" />

      {/* Corona: relleno base = cara oclusal/incisal (O) */}
      <path
        d={dCorona}
        fill={colorRelleno(caras.O)}
        stroke={esCorona ? '#0284c7' : CONTORNO}
        strokeWidth={esCorona ? '2.4' : '1.4'}
      />

      {/* Bandas de caras, recortadas a la silueta de la corona */}
      <g clipPath={`url(#${clipId})`}>
        {/* Lingual/palatina: banda junto al cuello (lado interno de la arcada) */}
        <rect
          x={-w / 2 - 1}
          y={-1}
          width={w + 2}
          height={ch * 0.25 + 1}
          fill={colorRelleno(caras[caraLingual])}
          transform={`scale(1, ${m})`}
          onClick={(e) => {
            e.stopPropagation();
            onClickCara(codigo, caraLingual);
          }}
          style={{ cursor: 'pointer' }}
        />
        {/* Vestibular: banda del borde incisal (lado externo de la arcada) */}
        <rect
          x={-w / 2 - 1}
          y={ch * 0.62}
          width={w + 2}
          height={ch * 0.38 + 1}
          fill={colorRelleno(caras[caraVestibular])}
          transform={`scale(1, ${m})`}
          onClick={(e) => {
            e.stopPropagation();
            onClickCara(codigo, caraVestibular);
          }}
          style={{ cursor: 'pointer' }}
        />
        {/* Mesial / distal */}
        <rect
          x={-w / 2 - 0.5}
          y={-1}
          width={bandaLateral}
          height={ch + 2}
          fill={colorRelleno(caras[caraIzq])}
          transform={`scale(1, ${m})`}
          onClick={(e) => {
            e.stopPropagation();
            onClickCara(codigo, caraIzq);
          }}
          style={{ cursor: 'pointer' }}
        />
        <rect
          x={w / 2 - bandaLateral + 0.5}
          y={-1}
          width={bandaLateral}
          height={ch + 2}
          fill={colorRelleno(caras[caraDer])}
          transform={`scale(1, ${m})`}
          onClick={(e) => {
            e.stopPropagation();
            onClickCara(codigo, caraDer);
          }}
          style={{ cursor: 'pointer' }}
        />
      </g>

      {/* Contorno de la corona por encima de las bandas (para que no lo tapen) */}
      <path
        d={dCorona}
        fill="none"
        stroke={esCorona ? '#0284c7' : CONTORNO}
        strokeWidth={esCorona ? '2.4' : '1.4'}
        pointerEvents="none"
      />

      {/* Detalles anatómicos sutiles (cúspides y fisuras) */}
      <g stroke="#94a3b8" strokeWidth="0.9" fill="none" pointerEvents="none" opacity="0.75">
        {tipo === 'molar' && (
          <>
            <path d={`M 0 ${(m * ch * 0.88).toFixed(2)} L 0 ${(m * ch * 0.62).toFixed(2)}`} />
            <path
              d={`M ${(-w * 0.28).toFixed(2)} ${(m * ch * 0.82).toFixed(2)} L ${(w * 0.28).toFixed(2)} ${(m * ch * 0.82).toFixed(2)}`}
            />
          </>
        )}
        {tipo === 'premolar' && (
          <path d={`M 0 ${(m * ch * 0.92).toFixed(2)} L 0 ${(m * ch * 0.66).toFixed(2)}`} />
        )}
        {tipo === 'canino' && (
          <path d={`M 0 ${(m * ch * 0.3).toFixed(2)} L 0 ${(m * ch * 0.88).toFixed(2)}`} />
        )}
        {tipo === 'incisivo' && (
          <path
            d={`M ${(-w * 0.36).toFixed(2)} ${(m * ch * 0.5).toFixed(2)} L ${(w * 0.36).toFixed(2)} ${(m * ch * 0.5).toFixed(2)}`}
          />
        )}
      </g>

      {/* Estados generales */}
      {esCorona && (
        <path d={dCorona} fill="rgba(2,132,199,0.16)" stroke="#0284c7" strokeWidth="2.4" pointerEvents="none" />
      )}
      {esImplante && (
        <g pointerEvents="none">
          <rect
            x={-2.4}
            y={m < 0 ? 0 : -rl * 0.92}
            width={4.8}
            height={rl * 0.8}
            rx={2}
            fill="#ccfbf1"
            stroke="#0d9488"
            strokeWidth="1.6"
          />
          <path
            d={`M -3 ${(m * -rl * 0.3).toFixed(2)} L 3 ${(m * -rl * 0.3).toFixed(2)} M -3 ${(m * -rl * 0.52).toFixed(2)} L 3 ${(m * -rl * 0.52).toFixed(2)} M -3 ${(m * -rl * 0.74).toFixed(2)} L 3 ${(m * -rl * 0.74).toFixed(2)}`}
            stroke="#0d9488"
            strokeWidth="1.2"
          />
        </g>
      )}
      {esEndodoncia && (
        <path
          d={
            tipo === 'molar'
              ? `M ${(-w * 0.12).toFixed(2)} ${(m * ch * 0.5).toFixed(2)} L ${(-w * 0.3).toFixed(2)} ${(m * -rl * 0.92).toFixed(2)} M ${(w * 0.12).toFixed(2)} ${(m * ch * 0.5).toFixed(2)} L ${(w * 0.3).toFixed(2)} ${(m * -rl * 0.92).toFixed(2)}`
              : `M 0 ${(m * ch * 0.5).toFixed(2)} L 0 ${(m * -rl * 0.92).toFixed(2)}`
          }
          stroke="#dc2626"
          strokeWidth="1.7"
          fill="none"
          pointerEvents="none"
        />
      )}
      {esAusente && (
        <g stroke="#374151" strokeWidth="2.2" pointerEvents="none">
          <path d={`M ${(-w * 0.55).toFixed(2)} ${(m * -rl * 0.6).toFixed(2)} L ${(w * 0.55).toFixed(2)} ${(m * ch * 0.9).toFixed(2)}`} />
          <path d={`M ${(w * 0.55).toFixed(2)} ${(m * -rl * 0.6).toFixed(2)} L ${(-w * 0.55).toFixed(2)} ${(m * ch * 0.9).toFixed(2)}`} />
        </g>
      )}

      {/* Número FDI fuera de la arcada, en horizontal (contra-rotado).
          En coords locales el exterior de la arcada es siempre la dirección
          de la corona: (0, m). Si se usara el vector radial global aquí dentro,
          el grupo rotado lo desviaría una segunda vez (R(2·rot)). */}
      <g transform={`translate(0, ${m * (ch + 9.5)}) rotate(${-rot})`} pointerEvents="none">
        <text x={0} y={4} textAnchor="middle" fontSize="10.5" fontWeight="800" fill={colorCuadrante}>
          {codigo}
        </text>
      </g>
    </g>
  );
}

function EtiquetaCuadrante({
  x,
  y,
  numero,
}: {
  x: number;
  y: number;
  numero: string;
}) {
  const color = COLOR_CUADRANTE[numero] || TEAL_TEXTO;
  return (
    <text x={x} y={y} textAnchor="middle" pointerEvents="none">
      <tspan fontSize="10" fontWeight="700" fill={TEAL_TEXTO}>
        Cuadrante{' '}
      </tspan>
      <tspan fontSize="12" fontWeight="900" fill={color}>
        {numero}
      </tspan>
    </text>
  );
}

function EtiquetaMaxilar({ y, texto }: { y: number; texto: string }) {
  return (
    <g transform={`translate(766, ${y}) rotate(-90)`} pointerEvents="none">
      <rect x={-56} y={-10} width={112} height={20} rx={5} fill="#BCDEDD" />
      <text x={0} y={3.8} textAnchor="middle" fontSize="10.5" fontWeight="800" fill={TEAL_TEXTO} letterSpacing="0.5">
        {texto}
      </text>
    </g>
  );
}

/* Encía con degradado: la región interior de la arcada, cuyo borde sigue
 * EXACTAMENTE la misma elipse sobre la que se apoyan las piezas
 * (así ningún cuello ni raíz queda fuera de la encía). */
/* Polilínea del borde de la arcada (donde se apoyan los cuellos de las piezas),
 * para trazar encima una banda de encía que las “asiente”. */
function pathRim(geo: GeometriaArco, esSuperior: boolean): string {
  const n = 28;
  const puntos: string[] = [];
  for (let i = 0; i <= n; i++) {
    const phi = -geo.phiMax + ((2 * geo.phiMax) * i) / n;
    const rad = (phi * Math.PI) / 180;
    const x = geo.cx - geo.rx * Math.sin(rad);
    const y = esSuperior ? geo.cy + geo.ry * Math.cos(rad) : geo.cy - geo.ry * Math.cos(rad);
    puntos.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `M ${puntos.join(' L ')}`;
}

function pathEncia(geo: GeometriaArco, esSuperior: boolean): string {
  const n = 28;
  const puntos: string[] = [];
  for (let i = 0; i <= n; i++) {
    const phi = -geo.phiMax + ((2 * geo.phiMax) * i) / n;
    const rad = (phi * Math.PI) / 180;
    const x = geo.cx - geo.rx * Math.sin(rad);
    const y = esSuperior ? geo.cy + geo.ry * Math.cos(rad) : geo.cy - geo.ry * Math.cos(rad);
    puntos.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const [xA, yA] = puntos[0].split(',').map(Number);
  const [xB, yB] = puntos[puntos.length - 1].split(',').map(Number);
  const cyCierre = esSuperior ? geo.cy - 12 : geo.cy + 18;
  return (
    `M ${puntos.join(' L ')} ` +
    `C ${(xB - 17).toFixed(0)} ${((yB + geo.cy) / 2).toFixed(0)}, ${(geo.cx + 150).toFixed(0)} ${cyCierre}, ${geo.cx} ${cyCierre} ` +
    `C ${(geo.cx - 150).toFixed(0)} ${cyCierre}, ${(xA + 17).toFixed(0)} ${((yA + geo.cy) / 2).toFixed(0)}, ${xA} ${yA} Z`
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
  const [denticion, setDenticion] = useState<Denticion>('permanente');

  const esTemporal = denticion === 'temporal';
  const arcoSuperior = esTemporal ? ARCO_SUPERIOR_TEMPORAL : ARCO_SUPERIOR_PERMANENTE;
  const arcoInferior = esTemporal ? ARCO_INFERIOR_TEMPORAL : ARCO_INFERIOR_PERMANENTE;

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

  const titulo = esTemporal
    ? 'DENTICIÓN TEMPORAL (FDI C5-C8)'
    : 'DENTICIÓN PERMANENTE (FDI C1-C4)';

  const cuadrantes = esTemporal
    ? [
        { x: 300, y: 155, numero: '5' },
        { x: 500, y: 155, numero: '6' },
        { x: 500, y: 420, numero: '7' },
        { x: 300, y: 420, numero: '8' },
      ]
    : [
        { x: 235, y: 135, numero: '1' },
        { x: 565, y: 135, numero: '2' },
        { x: 565, y: 418, numero: '3' },
        { x: 235, y: 418, numero: '4' },
      ];

  return (
    <div
      style={{
        backgroundColor: '#fdfbf5',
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
          <span
            style={{
              display: 'inline-block',
              backgroundColor: '#BCDEDD',
              color: TEAL_TEXTO,
              padding: '4px 12px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 800,
              letterSpacing: '1px',
            }}
          >
            {titulo}
          </span>
          <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
            Haz clic en cada pieza o cara (V, L/P, M, D) para registrar hallazgos y sincronizar con Tetoque.
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          {/* Selector de dentición (permanente / temporal) */}
          <div
            style={{
              display: 'inline-flex',
              borderRadius: '8px',
              overflow: 'hidden',
              border: '1px solid #cbd5e1',
            }}
          >
            <button
              type="button"
              onClick={() => setDenticion('permanente')}
              style={{
                padding: '5px 9px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                backgroundColor: esTemporal ? '#f1f5f9' : '#0e848d',
                color: esTemporal ? '#475569' : '#ffffff',
              }}
            >
              PERMANENTE
            </button>
            <button
              type="button"
              onClick={() => setDenticion('temporal')}
              style={{
                padding: '5px 9px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                backgroundColor: esTemporal ? '#0e848d' : '#f1f5f9',
                color: esTemporal ? '#ffffff' : '#475569',
              }}
            >
              TEMPORAL
            </button>
          </div>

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
          viewBox="0 0 800 522"
          style={{ width: '100%', minWidth: '640px', height: 'auto', display: 'block' }}
        >
          <defs>
            <radialGradient id="gradEnciaSup" gradientUnits="userSpaceOnUse" cx="400" cy="140" r="320">
              <stop offset="0%" stopColor="#F2A0A2" />
              <stop offset="55%" stopColor="#F6BDB9" />
              <stop offset="100%" stopColor="#FBD5D3" />
            </radialGradient>
            <radialGradient id="gradEnciaInf" gradientUnits="userSpaceOnUse" cx="400" cy="382" r="320">
              <stop offset="0%" stopColor="#F2A0A2" />
              <stop offset="55%" stopColor="#F6BDB9" />
              <stop offset="100%" stopColor="#FBD5D3" />
            </radialGradient>
          </defs>

          {/* Fondo de la lámina (gris muy claro, como el gráfico de referencia) */}
          <rect x="10" y="8" width="780" height="506" rx="12" fill="#F0F1F3" />

          {/* Encía de cada arcada + banda del borde que asienta las piezas */}
          <path d={pathEncia(GEO[denticion].sup, true)} fill="url(#gradEnciaSup)" opacity="0.92" />
          <path d={pathRim(GEO[denticion].sup, true)} fill="none" stroke="#e8949e" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          <path d={pathEncia(GEO[denticion].inf, false)} fill="url(#gradEnciaInf)" opacity="0.92" />
          <path d={pathRim(GEO[denticion].inf, false)} fill="none" stroke="#e8949e" strokeWidth="6" strokeLinecap="round" opacity="0.85" />

          {/* Cruz de referencia: línea media vertical + separación horizontal entre arcadas */}
          <line x1="400" y1="34" x2="400" y2="494" stroke={CONTORNO} strokeWidth="1.1" opacity="0.85" />
          <line x1="48" y1="272" x2="752" y2="272" stroke={CONTORNO} strokeWidth="1.1" opacity="0.85" />

          {/* Etiquetas verticales de maxilar (como en la lámina) */}
          <EtiquetaMaxilar y={148} texto="maxilar superior" />
          <EtiquetaMaxilar y={382} texto="maxilar inferior" />

          {/* Rótulos de cuadrante sobre la encía */}
          {cuadrantes.map((c) => (
            <EtiquetaCuadrante key={c.numero} x={c.x} y={c.y} numero={c.numero} />
          ))}

          {/* Lado derecho / izquierdo del paciente */}
          <text x={24} y={22} fontSize="10" fontWeight="800" fill="#64748b" letterSpacing="1">
            DERECHA
          </text>
          <text x={776} y={22} textAnchor="end" fontSize="10" fontWeight="800" fill="#64748b" letterSpacing="1">
            IZQUIERDA
          </text>

          {arcoSuperior.map((codigo, idx) => {
            const pos = posicionPieza(idx, arcoSuperior.length, true, denticion);
            return (
              <PiezaAnatomicaSVG
                key={codigo}
                codigo={codigo}
                denticion={denticion}
                esSuperior={true}
                x={pos.x}
                y={pos.y}
                rot={pos.rot}
                registro={obtenerRegistro(codigo)}
                seleccionada={piezaSeleccionada === codigo}
                onClickPieza={onClickPieza}
                onClickCara={manejarClickCara}
              />
            );
          })}

          {arcoInferior.map((codigo, idx) => {
            const pos = posicionPieza(idx, arcoInferior.length, false, denticion);
            return (
              <PiezaAnatomicaSVG
                key={codigo}
                codigo={codigo}
                denticion={denticion}
                esSuperior={false}
                x={pos.x}
                y={pos.y}
                rot={pos.rot}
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
