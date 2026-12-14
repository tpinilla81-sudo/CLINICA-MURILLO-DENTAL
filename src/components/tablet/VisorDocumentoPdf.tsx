'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * VISOR DEL CONSENTIMIENTO EN LA TABLET: lee el PDF página a página con
 * botones GRANDES de «Página anterior» y «Siguiente página». En la última
 * página el botón principal cambia a «Ya lo he leído, firmar» para que el
 * paso siguiente sea evidente. Usa pdf.js (build legacy) para renderizar
 * sobre canvas.
 */

interface Props {
  url: string; // /api/consentimientos/tablet/pdf?token=...
  nombreDocumento: string;
  onLeido: () => void; // pulsado el botón de firmar
  cargandoPdfjs?: (cargando: boolean) => void;
}

type DocPdf = {
  numPages: number;
  getPage: (n: number) => Promise<PaginaPdf>;
};
type PaginaPdf = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
};

export default function VisorDocumentoPdf({ url, nombreDocumento, onLeido, cargandoPdfjs }: Props) {
  const contRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const docRef = useRef<DocPdf | null>(null);
  const [numPaginas, setNumPaginas] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 1) Cargar pdf.js (una sola vez por montaje) + abrir el documento.
  useEffect(() => {
    let cancelado = false;
    (async () => {
      cargandoPdfjs?.(true);
      setCargando(true);
      setError(null);
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.legacy.min.mjs';

        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) {
          const texto = await res.text();
          let mensaje = 'No se pudo abrir el documento.';
          try {
            mensaje = (JSON.parse(texto) as { error?: string }).error || mensaje;
          } catch {
            /* respuesta no JSON */
          }
          throw new Error(mensaje);
        }
        const datos = new Uint8Array(await res.arrayBuffer());
        const tarea = pdfjs.getDocument({ data: datos });
        const doc = (await tarea.promise) as unknown as DocPdf;
        if (cancelado) return;
        docRef.current = doc;
        setNumPaginas(doc.numPages);
        setPagina(1);
      } catch (e) {
        if (!cancelado) {
          setError(e instanceof Error ? e.message : 'No se pudo abrir el documento.');
        }
      } finally {
        if (!cancelado) {
          setCargando(false);
          cargandoPdfjs?.(false);
        }
      }
    })();
    return () => {
      cancelado = true;
      docRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // 2) Renderizar la página actual al canvas.
  const renderPagina = useCallback(async () => {
    const doc = docRef.current;
    const canvas = canvasRef.current;
    const cont = contRef.current;
    if (!doc || !canvas || !cont || pagina < 1) return;
    const page = await doc.getPage(pagina);
    const base = page.getViewport({ scale: 1 });
    const anchoCont = Math.min(cont.clientWidth || 760, 900);
    const escala = anchoCont / base.width;
    const viewport = page.getViewport({ scale: escala });
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
    canvas.width = Math.round(viewport.width * dpr);
    canvas.height = Math.round(viewport.height * dpr);
    canvas.style.width = `${Math.round(viewport.width)}px`;
    canvas.style.maxWidth = '100%';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    await page.render({ canvasContext: ctx, viewport }).promise;
  }, [pagina]);

  useEffect(() => {
    if (!cargando && !error && numPaginas > 0) void renderPagina();
  }, [cargando, error, numPaginas, renderPagina]);

  const esUltima = numPaginas > 0 && pagina >= numPaginas;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        style={{
          fontSize: '0.9em',
          fontWeight: 800,
          color: '#0e848d',
          textAlign: 'center',
          wordBreak: 'break-word',
        }}
      >
        {nombreDocumento}
      </div>

      {cargando && <div style={{ fontSize: '1em', textAlign: 'center', padding: '24px' }}>Abriendo el documento…</div>}

      {error && (
        <div style={{ fontSize: '1em', textAlign: 'center', color: '#b91c1c', fontWeight: 700, padding: '16px' }}>
          {error}
        </div>
      )}

      <div
        ref={contRef}
        style={{
          border: '3px solid #cbd5e1',
          borderRadius: '14px',
          backgroundColor: '#f1f5f9',
          padding: '8px',
          display: 'flex',
          justifyContent: 'center',
          minHeight: '200px',
        }}
      >
        <canvas ref={canvasRef} style={{ maxWidth: '100%', borderRadius: '8px', backgroundColor: '#ffffff' }} />
      </div>

      {numPaginas > 0 && !cargando && !error && (
        <>
          <div style={{ fontSize: '1em', fontWeight: 800, textAlign: 'center', color: '#334155' }}>
            Página {pagina} de {numPaginas}
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              disabled={pagina <= 1}
              style={{
                padding: '18px 26px',
                fontSize: '1em',
                fontWeight: 800,
                borderRadius: '14px',
                border: '2px solid #0e848d',
                backgroundColor: pagina <= 1 ? '#e2e8f0' : '#ffffff',
                color: '#0e848d',
                cursor: pagina <= 1 ? 'not-allowed' : 'pointer',
              }}
            >
              ◀ PÁGINA ANTERIOR
            </button>

            {esUltima ? (
              <button
                type="button"
                onClick={onLeido}
                style={{
                  padding: '18px 26px',
                  fontSize: '1.05em',
                  fontWeight: 900,
                  borderRadius: '14px',
                  border: 'none',
                  backgroundColor: '#0e848d',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                YA LO HE LEÍDO — FIRMAR ▶
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPagina((p) => Math.min(numPaginas, p + 1))}
                style={{
                  padding: '18px 26px',
                  fontSize: '1.05em',
                  fontWeight: 900,
                  borderRadius: '14px',
                  border: 'none',
                  backgroundColor: '#0e848d',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                SIGUIENTE PÁGINA ▶
              </button>
            )}
          </div>
          {!esUltima && (
            <div style={{ fontSize: '0.8em', color: '#64748b', textAlign: 'center' }}>
              Cuando llegues a la última página podrás firmar el documento.
            </div>
          )}
        </>
      )}
    </div>
  );
}
