'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { aplicarReemplazos, MAX_NOMBRE_CONSENTIMIENTO } from '@/lib/consentimientosBd';
import {
  ModalConfirmarBorrado,
  ModalEditarConsentimiento,
} from '@/components/consentimientos/ModalEditarConsentimiento';
import type {
  DocumentoUI,
  PropuestaReemplazo,
  TratamientoUI,
} from '@/components/consentimientos/tiposBd';

/**
 * SECCIÓN · CONSENTIMIENTOS (versión esencial).
 *
 * Solo lo imprescindible:
 *
 *   1. CARGA DEL ORIGINAL: se elige el archivo (PDF, imagen o DOCX), se le
 *      pone nombre y se pulsa CONVERTIR. La app extrae el texto, cambia la
 *      identidad del documento por la IDENTIDAD DE LA EMPRESA (que se
 *      edita en la sección Clínicas) y lo guarda en la BD común.
 *   2. LISTADO DE CONSENTIMIENTOS SUBIDOS: cada línea se puede cambiar
 *      desde la propia línea —
 *        · TRATAMIENTO VINCULADO: lista desplegable en la línea; al
 *          cambiar, se guarda solo (la clínica ya no hace falta: el
 *          consentimiento se asocia a través del tratamiento).
 *        · ✎ EDITAR: ventana emergente con el nombre y el TEXTO del
 *          consentimiento (editable ahí mismo).
 *        · ✕ BORRAR: pregunta de seguridad antes de borrar.
 *        · ⬇ DESCARGAR el original subido.
 */

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

function leerArchivoBase64(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => {
      const r = String(lector.result || '');
      resolver(r.slice(r.indexOf(',') + 1));
    };
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.readAsDataURL(archivo);
  });
}

function fechaCorta(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

interface AnalisisRespuesta {
  ok: boolean;
  error?: string;
  textoOriginal?: string;
  propuestas?: PropuestaReemplazo[];
}

interface CadenaDocumentos {
  nombre: string;
  versiones: DocumentoUI[];
}

interface DocumentoActualizadoRespuesta {
  ok: boolean;
  error?: string;
  documento?: DocumentoUI;
}

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '12px',
};

export function SeccionConsentimientos() {
  const [documentos, setDocumentos] = useState<DocumentoUI[]>([]);
  const [tratamientos, setTratamientos] = useState<TratamientoUI[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  // Carga del original + conversión.
  const [archivo, setArchivo] = useState<File | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [convirtiendo, setConvirtiendo] = useState(false);
  const inputArchivoRef = useRef<HTMLInputElement | null>(null);

  // Tratamiento que se está guardando en alguna línea (para deshabilitar
  // su desplegable mientras llega la respuesta).
  const [guardandoTratamiento, setGuardandoTratamiento] = useState<string | null>(null);

  // Ventanas emergentes: edición (pinchar la fila o ✎) y borrado (✕).
  const [cadenaEditando, setCadenaEditando] = useState<CadenaDocumentos | null>(null);
  const [cadenaBorrando, setCadenaBorrando] = useState<CadenaDocumentos | null>(null);

  // ---------------------------------------------------------------- carga
  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await api<{
        ok: boolean;
        error?: string;
        documentos?: DocumentoUI[];
        tratamientos?: TratamientoUI[];
      }>('/api/consentimientos/bd');
      if (data.ok) {
        setDocumentos(data.documentos || []);
        setTratamientos(data.tratamientos || []);
      } else if (data.error) {
        setAviso(data.error);
      }
    } catch {
      // se mantiene lo ya cargado
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Un consentimiento por nombre (la última versión de la cadena).
  const cadenas = useMemo<CadenaDocumentos[]>(() => {
    const mapa = new Map<string, CadenaDocumentos>();
    for (const d of documentos) {
      const cadena = mapa.get(d.nombre) || { nombre: d.nombre, versiones: [] };
      cadena.versiones.push(d);
      mapa.set(d.nombre, cadena);
    }
    return Array.from(mapa.values());
  }, [documentos]);

  // ------------------------------------------------------- convertir (alta)
  async function convertir() {
    setAviso(null);
    if (!archivo) {
      setAviso('Elige primero el archivo original del consentimiento (PDF, imagen o DOCX).');
      return;
    }
    const nombre = nombreNuevo.trim();
    if (!nombre) {
      setAviso('Ponle un nombre al consentimiento (ej. «Consentimiento Ortodoncia»).');
      return;
    }

    setConvirtiendo(true);
    try {
      const archivoBase64 = await leerArchivoBase64(archivo);

      // 1 · Analizar: extrae el texto y detecta la identidad de origen.
      const analisis = await api<AnalisisRespuesta>('/api/consentimientos/bd/analizar', {
        method: 'POST',
        body: JSON.stringify({ archivoBase64, archivoNombre: archivo.name }),
      });
      if (!analisis.ok || !analisis.textoOriginal) {
        setAviso(analisis.error || 'No se pudo leer el documento.');
        return;
      }

      // 2 · Convertir: se aplican todas las propuestas de reemplazo con la
      //     identidad de la empresa (la que se edita en la sección Clínicas).
      const { texto, cambios } = aplicarReemplazos(analisis.textoOriginal, analisis.propuestas || []);

      // 3 · Guardar en la BD común.
      const guardado = await api<{ ok: boolean; error?: string }>('/api/consentimientos/bd', {
        method: 'POST',
        body: JSON.stringify({
          nombre,
          archivoBase64,
          archivoNombre: archivo.name,
          textoOriginal: analisis.textoOriginal,
          textoAdaptado: texto,
          cambios,
        }),
      });
      if (!guardado.ok) {
        setAviso(guardado.error || 'No se pudo guardar el consentimiento.');
        return;
      }

      // Limpieza del formulario y recarga del listado.
      setArchivo(null);
      setNombreNuevo('');
      if (inputArchivoRef.current) inputArchivoRef.current.value = '';
      await cargar();
    } catch {
      setAviso('No se pudo convertir el documento. Revisa el archivo e inténtalo de nuevo.');
    } finally {
      setConvirtiendo(false);
    }
  }

  // ------------------------------------------- tratamiento en la línea
  // Al cambiar la lista desplegable de una línea se guarda al momento.
  async function cambiarTratamiento(documento: DocumentoUI, tratamientoId: string) {
    setAviso(null);
    setGuardandoTratamiento(documento.id);
    try {
      const data = await api<DocumentoActualizadoRespuesta>(
        `/api/consentimientos/bd/${documento.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ tratamientosIds: tratamientoId ? [tratamientoId] : [] }),
        }
      );
      if (!data.ok || !data.documento) {
        setAviso(data.error || 'No se pudo guardar el tratamiento vinculado.');
        return;
      }
      // Actualización local de la línea (sin recargar toda la página).
      setDocumentos((prev) => prev.map((d) => (d.id === data.documento!.id ? data.documento! : d)));
    } catch {
      setAviso('No se pudo guardar el tratamiento vinculado.');
    } finally {
      setGuardandoTratamiento(null);
    }
  }

  // ---------------------------------------------------------------- render
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Cabecera */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
        }}
      >
        <h1 style={{ margin: '0', fontSize: '20px', fontWeight: 600, color: '#1f2937' }}>
          Consentimientos
        </h1>
        <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
          Sube el documento original, púlsalo para editar el texto y vincula el tratamiento en la
          propia línea. La identidad que se imprime al convertir se configura en la sección
          Clínicas.
        </div>
      </div>

      {/* Carga del original + botón de conversión */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
          CARGA DEL ORIGINAL
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '8px',
            alignItems: 'center',
          }}
        >
          <input
            ref={inputArchivoRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
            disabled={convirtiendo}
            onChange={(e) => setArchivo(e.target.files?.[0] || null)}
            style={{ ...inputStyle, color: '#475569' }}
            aria-label="Archivo original del consentimiento"
          />
          <input
            value={nombreNuevo}
            onChange={(e) => setNombreNuevo(e.target.value)}
            maxLength={MAX_NOMBRE_CONSENTIMIENTO}
            placeholder="Nombre del consentimiento *"
            disabled={convirtiendo}
            style={inputStyle}
          />
          <button
            type="button"
            onClick={() => void convertir()}
            disabled={convirtiendo}
            style={{
              height: '36px',
              padding: '0 18px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#ffffff',
              backgroundColor: convirtiendo ? '#7fb6bc' : '#0e848d',
              border: '1px solid #09636a',
              borderRadius: '8px',
              cursor: convirtiendo ? 'wait' : 'pointer',
            }}
          >
            {convirtiendo ? 'Convirtiendo…' : 'Convertir'}
          </button>
        </div>
        <div style={{ fontSize: '11px', color: '#94a3b8' }}>
          PDF, imagen o DOCX (máx. 5 MB). Al convertir, la identidad del documento se sustituye por
          la identidad de la empresa y queda disponible en todas las clínicas.
        </div>
      </div>

      {aviso && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
          }}
        >
          {aviso}
        </div>
      )}

      {/* Listado de consentimientos subidos */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
          CONSENTIMIENTOS SUBIDOS ({cadenas.length})
        </div>

        {cargando ? (
          <div style={{ color: '#6b7280', fontSize: '13px' }}>Cargando consentimientos…</div>
        ) : cadenas.length === 0 ? (
          <div
            style={{
              border: '1px dashed #cbd5e1',
              borderRadius: '10px',
              padding: '24px',
              textAlign: 'center',
              color: '#6b7280',
              fontSize: '13px',
            }}
          >
            Todavía no hay consentimientos subidos. Sube el original arriba y pulsa{' '}
            <strong>Convertir</strong>.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {cadenas.map((cadena) => {
              const ultima = cadena.versiones[0];
              if (!ultima) return null;
              const tratamientoActual = (ultima.tratamientos || [])[0]?.id || '';
              const ocupado = guardandoTratamiento === ultima.id;
              return (
                <div
                  key={cadena.nombre}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    alignItems: 'center',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 12px',
                  }}
                >
                  {/* Al pinchar el nombre se abre la ventana de edición */}
                  <button
                    type="button"
                    onClick={() => setCadenaEditando(cadena)}
                    title="Pinchar para editar el texto"
                    style={{
                      border: 'none',
                      backgroundColor: 'transparent',
                      padding: '0',
                      textAlign: 'left',
                      cursor: 'pointer',
                      flex: 1,
                      minWidth: '200px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#1f2937' }}>
                      {cadena.nombre}
                    </span>
                    <span style={{ fontSize: '11px', color: '#6b7280' }}>
                      {fechaCorta(ultima.createdAt)} · v{ultima.version}
                    </span>
                  </button>

                  {/* Tratamiento vinculado: lista desplegable en la MISMA línea;
                      al cambiar se guarda solo. */}
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#475569',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Tratamiento
                    <select
                      value={tratamientoActual}
                      disabled={ocupado}
                      onChange={(e) =>
                        void cambiarTratamiento(ultima, e.target.value)
                      }
                      aria-label={`Tratamiento vinculado de ${cadena.nombre}`}
                      style={{
                        ...inputStyle,
                        maxWidth: '240px',
                        fontWeight: 600,
                        color: tratamientoActual ? '#0f172a' : '#94a3b8',
                      }}
                    >
                      <option value="">— Sin vincular —</option>
                      {tratamientos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre} ({t.codigo})
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Acciones: editar ✎ · borrar ✕ (con confirmación) · descargar ⬇ */}
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setCadenaEditando(cadena)}
                      title="Editar el texto del consentimiento"
                      aria-label={`Editar ${cadena.nombre}`}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#0f172a',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => setCadenaBorrando(cadena)}
                      title="Borrar consentimiento"
                      aria-label={`Borrar ${cadena.nombre}`}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid #fecaca',
                        backgroundColor: '#fef2f2',
                        color: '#b91c1c',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      ✕
                    </button>
                    <a
                      href={`/api/consentimientos/bd/${ultima.id}/archivo`}
                      title={`Descargar el original (${ultima.archivoNombre || 'archivo'})`}
                      aria-label={`Descargar ${cadena.nombre}`}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid #bddbe2',
                        backgroundColor: '#eef7f9',
                        color: '#09636a',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        textDecoration: 'none',
                      }}
                    >
                      ⬇
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ventana emergente de edición: al pinchar la fila o el lápiz ✎ */}
      {cadenaEditando && (
        <ModalEditarConsentimiento
          cadena={cadenaEditando}
          cerrar={() => setCadenaEditando(null)}
          guardado={() => {
            setCadenaEditando(null);
            void cargar();
          }}
        />
      )}

      {/* Confirmación de borrado: la X ✕ de cada fila */}
      {cadenaBorrando && (
        <ModalConfirmarBorrado
          cadena={cadenaBorrando}
          cerrar={() => setCadenaBorrando(null)}
          borrado={() => {
            setCadenaBorrando(null);
            void cargar();
          }}
        />
      )}
    </div>
  );
}
