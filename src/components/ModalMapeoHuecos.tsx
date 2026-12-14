'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DefinicionCampo } from '@/lib/consentimientos';
import {
  detectarHuecos,
  type InformeDeteccion,
  type ItemTextoPdf,
  type PaginaTexto,
} from '@/lib/deteccionHuecos';
import { EJEMPLO_HUECOS, HUECOS_DATOS, type HuecoMapeo } from '@/lib/huecos';

/**
 * EDITOR DE HUECOS de una plantilla de consentimiento: se abre desde la
 * sección del gestor («Consentimientos · Plantillas») con el botón «Huecos».
 *
 * Muestra el PDF real de la plantilla renderizado página a página (pdf.js,
 * igual que el visor de la tablet). El gestor elige un dato en el panel
 * (p. ej. «Nombre y apellidos» o el campo clínico «Pieza/s») y PINCHA en el
 * PDF donde va el hueco: la app rellena ese punto con el dato del paciente
 * en cada firma, sin que nadie lo teclee. La vista previa pinta el valor
 * de muestra tal y como quedará estampado.
 *
 * Las coordenadas se guardan en puntos PDF (origen abajo-izquierda) junto a
 * la plantilla (PlantillaConsentimiento.mapeoHuecos). Al reemplazar el PDF
 * los huecos se limpian automáticamente.
 */

interface Props {
  plantilla: {
    id: string;
    nombre: string;
    pdfPaginas: number;
    definicionCampos: DefinicionCampo[];
    mapeoHuecos?: HuecoMapeo[] | null;
  };
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

type DocPdf = {
  numPages: number;
  getPage: (n: number) => Promise<PaginaPdf>;
};
type PaginaPdf = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
    promise: Promise<void>;
  };
  getTextContent: () => Promise<{ items: unknown[] }>;
};

const ALTO_FIRMA_PT = 50; // alto de la firma estampada (150 pt de ancho)

const EJEMPLO_CAMPO_CLINICO = '36 y 46';

function ejemploDe(clave: string, camposClinicos: DefinicionCampo[]): string {
  if (EJEMPLO_HUECOS[clave] !== undefined) return EJEMPLO_HUECOS[clave];
  const c = camposClinicos.find((x) => x.clave === clave);
  return c ? `${c.etiqueta}: ${EJEMPLO_CAMPO_CLINICO}` : clave;
}

export default function ModalMapeoHuecos({ plantilla, onCerrar, onGuardado }: Props) {
  const [huecos, setHuecos] = useState<HuecoMapeo[]>(
    Array.isArray(plantilla.mapeoHuecos) ? [...plantilla.mapeoHuecos!] : []
  );
  const [campoActivo, setCampoActivo] = useState<string | null>(null);
  const [doc, setDoc] = useState<DocPdf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [informe, setInforme] = useState<InformeDeteccion | null>(null);
  const [detectando, setDetectando] = useState(false);
  const deteccionAutoRef = useRef(false);
  const inicialesRef = useRef<HuecoMapeo[]>(plantilla.mapeoHuecos || []);

  // Escala fija del editor: las páginas se muestran a ~1.15 (A4 ≈ 684 px).
  const ESCALA = 1.15;
  const limpiosRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const contRef = useRef<HTMLDivElement | null>(null);

  const camposClinicos = useMemo(
    () => (plantilla.definicionCampos || []).filter((c) => c && c.clave),
    [plantilla.definicionCampos]
  );

  // ------------------------------------------------- detección automática
  // Lee la capa de texto del PDF con pdf.js (lo mismo que hace el visor),
  // reconoce las etiquetas del consentimiento y coloca los huecos en su
  // línea en blanco. Añade SOLO los datos que aún no tienen hueco marcado:
  // nunca borra lo puesto a mano.
  const ejecutarDeteccionSobre = useCallback(
    async (d: DocPdf | null) => {
    if (!d) return;
    setDetectando(true);
    setAviso(null);
    try {
      const paginas: PaginaTexto[] = [];
      for (let n = 1; n <= d.numPages; n++) {
        const p = await d.getPage(n);
        const vp = p.getViewport({ scale: 1 });
        const tc = await p.getTextContent();
        const items = (tc.items || []).filter(
          (x): x is ItemTextoPdf =>
            !!x && typeof (x as ItemTextoPdf).str === 'string' && Array.isArray((x as ItemTextoPdf).transform)
        );
        paginas.push({ pagina: n, ancho: vp.width, alto: vp.height, items });
      }
      // con los campos clínicos de la plantilla, la detección también coloca
      // los blancos de «Pieza/s», «Motivo»… por su etiqueta
      const { propuestas, informe: inf } = detectarHuecos(
        paginas,
        camposClinicos.map((c) => ({ clave: c.clave, etiqueta: c.etiqueta }))
      );
      setInforme(inf);
      setHuecos((prev) => {
        const nuevas = propuestas.filter((pg) => !prev.some((h) => h.clave === pg.clave));
        return nuevas.length ? [...prev, ...nuevas] : prev;
      });
    } catch {
      setAviso('No se pudo analizar el texto del PDF.');
    } finally {
      setDetectando(false);
    }
  },
    [camposClinicos]
  );

  // --------------------------------------------------------------- cargar PDF
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.legacy.min.mjs';
        const res = await fetch(`/api/consentimientos/plantillas/${plantilla.id}/pdf`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('No se pudo abrir el PDF de la plantilla.');
        const datos = new Uint8Array(await res.arrayBuffer());
        const tarea = pdfjs.getDocument({ data: datos });
        const d = (await tarea.promise) as unknown as DocPdf;
        if (cancelado) return;
        setDoc(d);
        // Plantilla sin huecos: proponerlos automáticamente leyendo su texto.
        if (!deteccionAutoRef.current && inicialesRef.current.length === 0) {
          deteccionAutoRef.current = true;
          void ejecutarDeteccionSobre(d);
        }
      } catch (e) {
        if (!cancelado) setError(e instanceof Error ? e.message : 'No se pudo abrir el PDF.');
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [plantilla.id, ejecutarDeteccionSobre]);

  // Cerrar con Escape (sin guardar) y al hacer clic fuera.
  useEffect(() => {
    const manejar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', manejar);
    return () => window.removeEventListener('keydown', manejar);
  }, [onCerrar]);

  // --------------------------------------------------- pintar página + huecos
  const pintarPagina = useCallback(
    (pagina: number, canvas: HTMLCanvasElement | null) => {
      if (!doc || !canvas) return;
      void (async () => {
        const p = await doc.getPage(pagina);
        const vp = p.getViewport({ scale: ESCALA });
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // 1) render limpio en un canvas fuera de pantalla (caché por página)
        let limpio = limpiosRef.current.get(pagina);
        if (!limpio) {
          limpio = document.createElement('canvas');
          limpio.width = canvas.width;
          limpio.height = canvas.height;
          const ctxLimpio = limpio.getContext('2d');
          if (!ctxLimpio) return;
          ctxLimpio.fillStyle = '#ffffff';
          ctxLimpio.fillRect(0, 0, limpio.width, limpio.height);
          await p.render({ canvasContext: ctxLimpio, viewport: vp }).promise;
          limpiosRef.current.set(pagina, limpio);
        }

        // 2) copia limpia + huecos de esa página con su valor de MUESTRA,
        //    exactamente igual que los estampa el servidor (línea base en y).
        ctx.drawImage(limpio, 0, 0);
        const altoPt = vp.height / ESCALA;
        for (const h of huecos.filter((x) => x.pagina === pagina)) {
          const tam = (h.tamano ?? 11) * ESCALA;
          if (h.clave === 'firma') {
            const xPx = h.x * ESCALA;
            const yTopPx = (altoPt - h.y - ALTO_FIRMA_PT) * ESCALA;
            ctx.save();
            ctx.setLineDash([6, 4]);
            ctx.strokeStyle = '#0e848d';
            ctx.lineWidth = 2;
            ctx.strokeRect(xPx, yTopPx, 150 * ESCALA, ALTO_FIRMA_PT * ESCALA);
            ctx.restore();
            ctx.fillStyle = 'rgba(14, 132, 141, 0.75)';
            ctx.font = `700 ${Math.max(11, 12 * ESCALA)}px system-ui, sans-serif`;
            ctx.fillText('✍ firma del paciente', xPx + 8, yTopPx + 30 * ESCALA);
            continue;
          }
          ctx.fillStyle = 'rgba(26, 34, 51, 0.92)';
          ctx.font = `700 ${tam}px system-ui, sans-serif`;
          ctx.fillText(ejemploDe(h.clave, camposClinicos), h.x * ESCALA, (altoPt - h.y) * ESCALA);
        }
      })();
    },
    [doc, huecos, camposClinicos]
  );

  // Repintar todas las páginas visibles al cambiar los huecos.
  useEffect(() => {
    if (!doc || !contRef.current) return;
    const canvases = contRef.current.querySelectorAll<HTMLCanvasElement>('canvas[data-pagina]');
    canvases.forEach((c) => pintarPagina(Number(c.dataset.pagina), c));
  }, [doc, huecos, pintarPagina]);

  // ----------------------------------------------------------- interactions
  const colocarHueco = (pagina: number, canvas: HTMLCanvasElement, e: React.MouseEvent) => {
    if (!campoActivo) return;
    const rect = canvas.getBoundingClientRect();
    const xPx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const yPx = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const altoPt = canvas.height / ESCALA;
    const xPt = xPx / ESCALA;
    const yArribaPt = yPx / ESCALA;
    const tam = 11;
    // El clic marca el COMIENZO del texto: la línea base queda «tam» debajo.
    const yPt = campoActivo === 'firma' ? altoPt - yArribaPt - ALTO_FIRMA_PT : altoPt - yArribaPt - tam;
    setHuecos((prev) => [
      ...prev,
      { clave: campoActivo, pagina, x: Math.round(xPt * 10) / 10, y: Math.round(yPt * 10) / 10 },
    ]);
  };

  const quitarUltimoDeClave = (clave: string) => {
    setHuecos((prev) => {
      const idx = [...prev].map((h, i) => ({ h, i })).filter((x) => x.h.clave === clave).pop();
      if (!idx) return prev;
      const copia = [...prev];
      copia.splice(idx.i, 1);
      return copia;
    });
  };

  const guardar = async () => {
    setGuardando(true);
    setAviso(null);
    try {
      const res = await fetch(`/api/consentimientos/plantillas/${plantilla.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mapeoHuecos: huecos.length ? huecos : null,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAviso(data.error || 'No se pudieron guardar los huecos.');
        return;
      }
      onGuardado(
        huecos.length
          ? `«${plantilla.nombre}»: ${huecos.length} hueco(s) marcados; los PDF se rellenarán con los datos del paciente.`
          : `«${plantilla.nombre}»: huecos retirados.`
      );
      onCerrar();
    } catch {
      setAviso('No se pudo conectar. Inténtalo otra vez.');
    } finally {
      setGuardando(false);
    }
  };

  const botonDato = (clave: string, etiqueta: string) => {
    const activo = campoActivo === clave;
    const count = huecos.filter((h) => h.clave === clave).length;
    return (
      <button
        key={clave}
        type="button"
        onClick={() => {
          setCampoActivo(activo ? null : clave);
          if (activo) quitarUltimoDeClave(clave); // segundo clic deshace el último
        }}
        style={{
          padding: '6px 10px',
          borderRadius: '8px',
          border: activo ? '2px solid #0e848d' : '1px solid #cbd5e1',
          backgroundColor: activo ? '#0e848d' : '#ffffff',
          color: activo ? '#ffffff' : '#1f2937',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        {etiqueta}
        {count > 0 && (
          <span
            style={{
              backgroundColor: activo ? 'rgba(255,255,255,0.25)' : '#eef7f9',
              color: activo ? '#ffffff' : '#09636a',
              borderRadius: '999px',
              padding: '0 6px',
              fontSize: '10px',
              fontWeight: 800,
            }}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  const numPaginas = doc?.numPages || plantilla.pdfPaginas || 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        zIndex: 60,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '18px',
        overflow: 'auto',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #d6e3e7',
          width: 'min(1180px, 100%)',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          marginBottom: '24px',
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
          <div style={{ flex: 1, minWidth: '260px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#0e848d', letterSpacing: '1.2px' }}>
              RELLENAR HUECOS DEL PDF
            </div>
            <div style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>{plantilla.nombre}</div>
            <div style={{ fontSize: '12px', color: '#475569' }}>
              La app lee el PDF y coloca los huecos sola (justo el dato que pide, en su línea en
              blanco); tú solo revisas y guardas. También puedes marcarlos a mano.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => void ejecutarDeteccionSobre(doc)}
              disabled={!doc || detectando}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #0e848d',
                backgroundColor: detectando ? '#eef7f9' : '#ffffff',
                color: '#0e848d',
                fontSize: '12px',
                fontWeight: 800,
                cursor: !doc || detectando ? 'default' : 'pointer',
                opacity: !doc || detectando ? 0.6 : 1,
              }}
            >
              {detectando ? 'Detectando…' : 'Detectar automáticamente'}
            </button>
            <button
              type="button"
              onClick={() => setHuecos([])}
              disabled={huecos.length === 0 || guardando}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Vaciar ({huecos.length})
            </button>
            <button
              type="button"
              onClick={() => void guardar()}
              disabled={guardando}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#0e848d',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {guardando ? 'Guardando…' : 'Guardar huecos'}
            </button>
            <button
              type="button"
              onClick={onCerrar}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #fecaca',
                backgroundColor: '#ffffff',
                color: '#b91c1c',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cerrar
            </button>
          </div>
        </div>

        {aviso && (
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
            {aviso}
          </div>
        )}
        {error && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '13px',
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* Panel de datos */}
          <div
            style={{
              width: '250px',
              minWidth: '250px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              fontSize: '12px',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                1 · Elige el dato
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  maxHeight: '300px',
                  overflow: 'auto',
                  padding: '8px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                }}
              >
                {HUECOS_DATOS.map((h) => botonDato(h.clave, h.etiqueta))}
                {camposClinicos.length > 0 && (
                  <>
                    <div
                      style={{
                        margin: '4px 0 0',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#64748b',
                        letterSpacing: '0.6px',
                      }}
                    >
                      CAMPOS CLÍNICOS (LOS RELLENA RECEPCIÓN)
                    </div>
                    {camposClinicos.map((c) => botonDato(c.clave, c.etiqueta))}
                  </>
                )}
              </div>
            </div>
            <div
              style={{
                backgroundColor: '#eef7f9',
                border: '1px solid #bddbe2',
                borderRadius: '10px',
                padding: '9px',
                color: '#09636a',
                fontSize: '11.5px',
                lineHeight: 1.45,
              }}
            >
              <strong>2 · Pincha en el PDF</strong> justo donde empieza el hueco (el punto del
              «Nombre: _____»). Para corregir, vuelve a pinchar el dato elegido: retira su última
              marca.
              <div style={{ marginTop: '6px' }}>
                La <strong>firma manuscrita</strong> se estampa en el recuadro que marques, y la
                fecha de la firma se escribe sola ese día.
              </div>
              <div style={{ marginTop: '6px', fontSize: '10.5px', color: '#0f766e' }}>
                Vista previa con datos de muestra ({EJEMPLO_HUECOS.nombreCompleto}). El PDF real
                llevará los datos de cada paciente.
              </div>
            </div>
            {informe && (
              <div
                style={{
                  backgroundColor: '#eef7f9',
                  border: '1px solid #bddbe2',
                  borderRadius: '10px',
                  padding: '9px',
                  color: '#09636a',
                  fontSize: '11.5px',
                  lineHeight: 1.45,
                }}
              >
                {informe.sinCapaTexto ? (
                  <>
                    Este PDF no tiene texto seleccionable (parece un escaneo o una imagen): no se
                    puede detectar automáticamente. Marca los huecos a mano como siempre.
                  </>
                ) : (
                  <>
                    <strong>
                      Detección automática: {informe.colocados} de {HUECOS_DATOS.length} datos
                      colocados.
                    </strong>
                    {(informe.camposClinicosColocados || []).length > 0 && (
                      <div style={{ marginTop: '2px' }}>
                        Campos clínicos detectados:{' '}
                        {informe.camposClinicosColocados.join(', ')}.
                      </div>
                    )}
                    {(informe.noSolicitados || []).length > 0 && (
                      <div style={{ marginTop: '4px', color: '#0f766e' }}>
                        No solicitados por este documento: {(informe.noSolicitados || []).join(', ')} — este
                        consentimiento no los pide; no hace falta marcarlos.
                      </div>
                    )}
                    {informe.faltan.length > 0 ? (
                      <div style={{ marginTop: '4px', color: '#b45309' }}>
                        Sin encontrar: {informe.faltan.join(', ')} — si el documento los pide, se
                        marcan a mano con un clic.
                      </div>
                    ) : (
                      <div style={{ marginTop: '4px' }}>
                        Nada pendiente: revisa las propuestas sobre el PDF y guarda.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* PDF */}
          <div
            ref={contRef}
            style={{
              flex: 1,
              minWidth: '320px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              maxHeight: '72vh',
              overflow: 'auto',
              padding: '10px',
              backgroundColor: '#f1f5f9',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
            }}
          >
            {!doc && !error && (
              <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontWeight: 700 }}>
                Abriendo el PDF…
              </div>
            )}
            {doc &&
              Array.from({ length: numPaginas }, (_, i) => i + 1).map((pag) => (
                <div key={pag} style={{ position: 'relative', width: 'fit-content' }}>
                  <div
                    style={{
                      position: 'absolute',
                      top: '-14px',
                      left: 0,
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#64748b',
                    }}
                  >
                    Página {pag} de {numPaginas}
                  </div>
                  <canvas
                    data-pagina={pag}
                    onClick={(e) => {
                      const canvas = e.currentTarget;
                      colocarHueco(pag, canvas, e);
                    }}
                    style={{
                      border: '1px solid #cbd5e1',
                      borderRadius: '4px',
                      backgroundColor: '#ffffff',
                      cursor: campoActivo ? 'crosshair' : 'default',
                      display: 'block',
                      marginTop: '16px',
                    }}
                  />
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
