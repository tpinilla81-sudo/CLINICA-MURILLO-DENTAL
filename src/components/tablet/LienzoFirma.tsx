'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

/**
 * LIENZO DE FIRMA TÁCTIL (tablet del paciente).
 * Recuadro amplio para firmar con el dedo o lápiz, con botón grande de
 * «Borrar firma» para repetir sin problema. Pensado para personas mayores:
 * trazo grueso, alto contraste y sin gestos raros.
 */

export interface LienzoFirmaHandle {
  /** PNG de la firma en base64, o null si el lienzo está vacío. */
  obtenerPngBase64: () => string | null;
}

interface Props {
  alto?: number;
  onCambiaVacia?: (vacia: boolean) => void;
}

const LienzoFirma = forwardRef<LienzoFirmaHandle, Props>(function LienzoFirma(
  { alto = 320, onCambiaVacia },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dibujandoRef = useRef(false);
  const vaciaRef = useRef(true);
  const [, forzarRender] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const contenedor = canvas.parentElement;
    const anchoCss = Math.min(contenedor?.clientWidth || 800, 900);
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));

    canvas.width = Math.round(anchoCss * dpr);
    canvas.height = Math.round(alto * dpr);
    canvas.style.width = '100%';
    canvas.style.height = `${alto}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, anchoCss, alto);
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    vaciaRef.current = true;
  }, [alto]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function bajar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    canvasRef.current?.setPointerCapture(e.pointerId);
    dibujandoRef.current = true;
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujandoRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function soltar(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujandoRef.current) return;
    e.preventDefault();
    dibujandoRef.current = false;
    if (vaciaRef.current) {
      vaciaRef.current = false;
      onCambiaVacia?.(false);
      forzarRender((n) => n + 1);
    }
  }

  function borrar() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    vaciaRef.current = true;
    onCambiaVacia?.(true);
    forzarRender((n) => n + 1);
  }

  useImperativeHandle(ref, () => ({
    obtenerPngBase64: () => {
      if (vaciaRef.current || !canvasRef.current) return null;
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const coma = dataUrl.indexOf(',');
      return coma >= 0 ? dataUrl.slice(coma + 1) : null;
    },
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div
        style={{
          border: '3px solid #0e848d',
          borderRadius: '14px',
          padding: '6px',
          backgroundColor: '#ffffff',
          touchAction: 'none',
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={bajar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerLeave={soltar}
          onPointerCancel={soltar}
          style={{ display: 'block', touchAction: 'none' }}
        />
      </div>
      <div style={{ fontSize: '0.85em', color: '#475569', textAlign: 'center' }}>
        Firma con el dedo o con el lápiz dentro del recuadro.
      </div>
      <button
        type="button"
        onClick={borrar}
        style={{
          padding: '16px 24px',
          fontSize: '1em',
          fontWeight: 800,
          borderRadius: '14px',
          border: '2px solid #b91c1c',
          backgroundColor: '#fef2f2',
          color: '#b91c1c',
          cursor: 'pointer',
        }}
      >
        BORRAR FIRMA
      </button>
    </div>
  );
});

export default LienzoFirma;
