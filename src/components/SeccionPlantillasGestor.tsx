'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { DefinicionCampo } from '@/lib/consentimientos';
import type { HuecoMapeo } from '@/lib/huecos';
import ModalMapeoHuecos from '@/components/ModalMapeoHuecos';

/**
 * SECCIÓN GESTOR · Plantillas de consentimientos informados.
 *
 * Registro central de los ORIGINALES: subir el PDF limpio de cada
 * consentimiento, definir sus campos clínicos para recepción, marcar las
 * PALABRAS CLAVE con las que la agenda preselecciona la plantilla según el
 * motivo de la visita, activar/desactivar, reemplazar el PDF (sube versión)
 * y borrar (bloqueado si ya hay firmas: trazabilidad RGPD).
 *
 * Las tandas para la tablet se siguen preparando desde la ficha del paciente
 * o pinchando la cita en la agenda; aquí solo vive el máster de documentos.
 */

interface PlantillaUI {
  id: string;
  nombre: string;
  descripcion?: string | null;
  version: number;
  activo: boolean;
  definicionCampos: DefinicionCampo[];
  palabrasClave?: string[];
  mapeoHuecos?: HuecoMapeo[] | null;
  informeDeteccion?: {
    sinCapaTexto?: boolean;
    colocados?: number;
    faltan?: string[];
    noSolicitados?: string[];
    camposClinicosColocados?: string[];
    aplanados?: number;
    avisos?: string[];
    origenes?: { ristra: number; formulario: number; linea: number };
    normalizados?: number;
    verificados?: { ok: number; total: number };
  } | null;
  pdfPaginas: number;
  firmasHistoricas?: number;
}

interface ImportableUI {
  id: string;
  nombre: string;
  descripcion?: string | null;
  version: number;
  archivoTipo: string;
  archivoNombre: string;
  esPdf: boolean;
  yaImportada: boolean;
  tratamientosNombres: string[];
}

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

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
};

const etiqueta: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  fontSize: '11px',
  color: '#475569',
  fontWeight: 600,
};

const chipEstado = (estado: string): React.CSSProperties => {
  const mapa: Record<string, React.CSSProperties> = {
    ACTIVA: { backgroundColor: '#dcfce7', color: '#166534', borderColor: '#86efac' },
    INACTIVA: { backgroundColor: '#e2e8f0', color: '#475569', borderColor: '#cbd5e1' },
  };
  const base = mapa[estado] || mapa.INACTIVA;
  return {
    ...base,
    border: `1px solid ${base.borderColor}`,
    borderRadius: '6px',
    padding: '2px 8px',
    fontSize: '11px',
    fontWeight: 800,
    display: 'inline-block',
    flexShrink: 0,
  };
};

const DEFINICION_EJEMPLO =
  '[\n  { "clave": "piezas", "etiqueta": "Pieza/s dental/es", "tipo": "texto", "opcional": true }\n]';

export function SeccionPlantillasGestor() {
  const [plantillas, setPlantillas] = useState<PlantillaUI[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  // Alta de plantilla nueva
  const [nueva, setNueva] = useState({
    nombre: '',
    descripcion: '',
    palabrasClave: '',
    definicion: DEFINICION_EJEMPLO,
    archivo: null as File | null,
  });
  const [subiendo, setSubiendo] = useState(false);

  // Edición en línea de una plantilla existente
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [edicion, setEdicion] = useState({
    nombre: '',
    descripcion: '',
    palabrasClave: '',
    archivo: null as File | null,
  });
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [retratandoId, setRetratandoId] = useState<string | null>(null);

  // Editor de huecos del PDF (qué datos se rellenan solos en cada firma)
  const [mapeandoId, setMapeandoId] = useState<string | null>(null);

  // Importación desde la BD de consentimientos (documentos ya subidos)
  const [importables, setImportables] = useState<ImportableUI[] | null>(null);
  const [importandoId, setImportandoId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await api<{ ok: boolean; plantillas?: PlantillaUI[]; error?: string }>(
        '/api/consentimientos/plantillas?todas=1'
      );
      if (data.ok && data.plantillas) setPlantillas(data.plantillas);
      else if (data.error) setAviso(data.error);
    } catch {
      // mantener lo que ya hay
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Documentos VIGENTES de la BD de consentimientos («Consentimientos»),
  // para importarlos como plantilla sin re-subir el PDF a mano.
  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const data = await api<{ ok: boolean; importables?: ImportableUI[]; error?: string }>(
          '/api/consentimientos/plantillas/importar-bd'
        );
        if (vigente) setImportables(data.ok && data.importables ? data.importables : []);
      } catch {
        if (vigente) setImportables([]);
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  const importarDeBd = async (d: ImportableUI) => {
    if (importandoId) return;
    setImportandoId(d.id);
    setAviso(null);
    try {
      const data = await api<{
        ok: boolean;
        error?: string;
        analisis?: { huecos: number; aplanados?: number; avisos?: string[] };
        palabrasClave?: string[];
      }>('/api/consentimientos/plantillas/importar-bd', {
        method: 'POST',
        body: JSON.stringify({ consentimientoId: d.id }),
      });
      if (!data.ok) {
        setAviso(data.error || 'No se pudo importar el consentimiento.');
        return;
      }
      const a = data.analisis;
      setAviso(
        `«${d.nombre}» importada de la BD como plantilla` +
          (a ? ` · ${a.huecos} hueco(s) detectados` : '') +
          (data.palabrasClave?.length ? ` · palabras clave: ${data.palabrasClave.join(', ')}` : '') +
          '. Ya aparece abajo y se puede enviar a la tablet desde la ficha del paciente o la agenda.'
      );
      await cargar();
      // Refresca la lista de importables para marcar la nueva como importada.
      try {
        const data2 = await api<{ ok: boolean; importables?: ImportableUI[] }>(
          '/api/consentimientos/plantillas/importar-bd'
        );
        if (data2.ok && data2.importables) setImportables(data2.importables);
      } catch {
        // se mantiene la lista previa
      }
    } catch {
      setAviso('No se pudo importar el consentimiento.');
    } finally {
      setImportandoId(null);
    }
  };

  const plantillasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return plantillas;
    return plantillas.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        (p.descripcion || '').toLowerCase().includes(q) ||
        (p.palabrasClave || []).some((k) => k.toLowerCase().includes(q))
    );
  }, [plantillas, busqueda]);

  const activas = plantillas.filter((p) => p.activo).length;

  const subirPlantilla = async (e: React.FormEvent) => {
    e.preventDefault();
    setAviso(null);
    if (!nueva.nombre.trim() || !nueva.archivo) {
      setAviso('La plantilla necesita nombre y archivo PDF.');
      return;
    }
    setSubiendo(true);
    try {
      const pdfBase64 = await leerArchivoBase64(nueva.archivo);
      const data = await api<{
        ok: boolean;
        error?: string;
        analisis?: {
          huecos: number;
          aplanados: number;
          avisos: string[];
          informe?: {
            normalizados?: number;
            verificados?: { ok: number; total: number };
            origenes?: { ristra: number; formulario: number; linea: number };
          };
        };
      }>('/api/consentimientos/plantillas', {
        method: 'POST',
        body: JSON.stringify({
          nombre: nueva.nombre.trim(),
          descripcion: nueva.descripcion.trim(),
          palabrasClave: nueva.palabrasClave.trim(),
          definicionCampos: nueva.definicion,
          pdfBase64,
        }),
      });
      if (!data.ok) {
        setAviso(data.error || 'No se pudo subir la plantilla.');
        return;
      }
      setNueva({ nombre: '', descripcion: '', palabrasClave: '', definicion: DEFINICION_EJEMPLO, archivo: null });
      const a = data.analisis;
      const nombrePrevio = nueva.nombre.trim();
      setAviso(
        `Plantilla «${nombrePrevio}» registrada.` +
          (a
            ? ` Documento tratado al subir: ${a.huecos} hueco(s) detectados y guardados` +
              (a.aplanados ? ` · ${a.aplanados} campo(s) de formulario aplanados` : '') +
              (a.informe?.normalizados ? ` · ${a.informe.normalizados} ristra(s) de puntos normalizadas` : '') +
              (a.informe?.verificados
                ? ` · ristras verificadas ${a.informe.verificados.ok}/${a.informe.verificados.total}`
                : '') +
              '. Revísalos con el botón «Huecos».' +
              (a.avisos.length ? ` Avisos: ${a.avisos.join(' ')}` : '')
            : '')
      );
      await cargar();
    } catch {
      setAviso('No se pudo leer el PDF seleccionado.');
    } finally {
      setSubiendo(false);
    }
  };

  function abrirEdicion(p: PlantillaUI) {
    setAviso(null);
    setEditandoId((prev) => (prev === p.id ? null : p.id));
    setEdicion({
      nombre: p.nombre,
      descripcion: p.descripcion || '',
      palabrasClave: (p.palabrasClave || []).join(', '),
      archivo: null,
    });
  }

  async function guardarEdicion(p: PlantillaUI) {
    if (!edicion.nombre.trim()) {
      setAviso('El nombre de la plantilla no puede quedar vacío.');
      return;
    }
    setGuardandoEdicion(true);
    try {
      const cuerpo: Record<string, unknown> = {
        nombre: edicion.nombre.trim(),
        descripcion: edicion.descripcion.trim(),
        palabrasClave: edicion.palabrasClave.trim(),
      };
      if (edicion.archivo) {
        cuerpo.pdfBase64 = await leerArchivoBase64(edicion.archivo);
      }
      const data = await api<{
        ok: boolean;
        error?: string;
        plantilla?: { mapeoHuecos?: HuecoMapeo[] | null };
      }>(`/api/consentimientos/plantillas/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify(cuerpo),
      });
      if (!data.ok) {
        setAviso(data.error || 'No se pudo actualizar la plantilla.');
        return;
      }
      const huecosNuevos = (data.plantilla?.mapeoHuecos || []).length;
      setAviso(
        `Plantilla «${edicion.nombre.trim()}» actualizada` +
          (edicion.archivo
            ? ` (PDF reemplazado y re-analizado, ahora v${p.version + 1}${
                huecosNuevos ? ` · ${huecosNuevos} huecos propuestos automáticamente` : ' · sin huecos detectables: márcalos a mano'
              }).`
            : '.')
      );
      setEditandoId(null);
      await cargar();
    } catch {
      setAviso('No se pudo leer el PDF de reemplazo.');
    } finally {
      setGuardandoEdicion(false);
    }
  }

  // Re-tratar el documento guardado con el sistema actual (sin re-subirlo):
  // aplana formularios, convierte campos y líneas de relleno a ristras
  // estándar, normaliza puntos/rayas y vuelve a detectar los huecos.
  async function retratarPlantilla(p: PlantillaUI) {
    if (retratandoId) return;
    setRetratandoId(p.id);
    setAviso(null);
    try {
      const data = await api<{
        ok: boolean;
        error?: string;
        analisis?: {
          huecos: number;
          avisos: string[];
          informe?: { verificados?: { ok: number; total: number } };
        };
      }>(`/api/consentimientos/plantillas/${p.id}/reprocesar`, { method: 'POST' });
      if (!data.ok) {
        setAviso(data.error || 'No se pudo re-tratar la plantilla.');
        return;
      }
      const a = data.analisis;
      setAviso(
        `Plantilla «${p.nombre}» re-tratada: ${a?.huecos ?? 0} hueco(s) detectados` +
          (a?.informe?.verificados
            ? ` · ristras verificadas ${a.informe.verificados.ok}/${a.informe.verificados.total}`
            : '') +
          '.' + (a?.avisos?.length ? ` Avisos: ${a.avisos.join(' ')}` : '')
      );
      await cargar();
    } catch {
      setAviso('No se pudo re-tratar la plantilla.');
    } finally {
      setRetratandoId(null);
    }
  }

  async function alternarPlantilla(p: PlantillaUI) {
    setOcupado(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/consentimientos/plantillas/${p.id}`,
        { method: 'PATCH', body: JSON.stringify({ activo: !p.activo }) }
      );
      if (!data.ok) setAviso(data.error || 'No se pudo actualizar la plantilla.');
      else setAviso(`«${p.nombre}» ${p.activo ? 'desactivada' : 'activada'}.`);
      await cargar();
    } finally {
      setOcupado(false);
    }
  }

  async function borrarPlantilla(p: PlantillaUI) {
    const confirmado = window.confirm(
      `¿Borrar la plantilla «${p.nombre}»?\n\nSolo se puede borrar si nunca ha producido consentimientos firmados ni está en tandas activas. Si ya se ha usado, desactívala para retirarla sin perder la trazabilidad.`
    );
    if (!confirmado || ocupado) return;
    setOcupado(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/consentimientos/plantillas/${p.id}`,
        { method: 'DELETE' }
      );
      if (!data.ok) setAviso(data.error || 'No se pudo borrar la plantilla.');
      else {
        setAviso(`Plantilla «${p.nombre}» eliminada.`);
        if (editandoId === p.id) setEditandoId(null);
      }
      await cargar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
      {/* Cabecera de la sección */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '2px', color: '#0e848d' }}>
          GESTOR · CONSENTIMIENTOS INFORMADOS
        </div>
        <h1 style={{ margin: '4px 0 6px', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
          Plantillas de consentimientos
        </h1>
        <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
          Registro central de los documentos que <strong>se firman en la tablet</strong>: las tandas que
          se preparan desde la ficha del paciente o desde una cita de la agenda salen de aquí. Sube el
          PDF de cada consentimiento y la app lo <strong>trata automáticamente al subirlo</strong>:
          aplana los formularios interactivos, convierte casillas y líneas de relleno en ristras
          estándar «____», detecta los <strong>huecos</strong> donde van los datos del paciente y
          comprueba que cada ristra quedó en su sitio. Define también los campos clínicos que
          rellenará recepción y las <strong>palabras clave</strong> con las que la agenda
          preselecciona cada plantilla según el motivo de la visita. Si el consentimiento ya está en
          la sección <strong>Consentimientos (BD)</strong>, impórtalo con un clic — no hace falta
          volver a subir el PDF.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', fontSize: '12px' }}>
          <span style={chipEstado('ACTIVA')}>{activas} activas</span>
          <span style={chipEstado('INACTIVA')}>{plantillas.length - activas} inactivas</span>
          <span style={{ color: '#64748b' }}>
            {plantillas.reduce((acc, p) => acc + (p.firmasHistoricas || 0), 0)} firmas históricas totales
          </span>
        </div>
      </div>

      {aviso && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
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

      {/* Importación desde la BD de consentimientos */}
      {importables && importables.length > 0 && (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
            IMPORTAR DESDE LA BD DE CONSENTIMIENTOS
            <span style={{ fontWeight: 600, color: '#64748b', marginLeft: '8px' }}>
              (documentos VIGENTES ya subidos en la sección «Consentimientos»)
            </span>
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.5 }}>
            Al importar, el PDF guardado en la BD pasa por el mismo tratamiento que una subida manual
            (formularios aplanados, ristras «____», huecos detectados) y nace como plantilla ACTIVA
            lista para enviarse a la tablet. Las palabras clave se rellenan con los tratamientos
            enlazados; puedes ajustarlas después con «Editar».
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {importables.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '8px 10px',
                  backgroundColor: d.yaImportada ? '#f8fafc' : '#ffffff',
                }}
              >
                <strong>{d.nombre}</strong>
                <span style={{ color: '#64748b' }}>
                  BD v{d.version} · {d.archivoNombre}
                </span>
                {d.tratamientosNombres.length > 0 && (
                  <span style={{ color: '#64748b', fontSize: '11px' }}>
                    · {d.tratamientosNombres.slice(0, 3).join(', ')}
                    {d.tratamientosNombres.length > 3 ? '…' : ''}
                  </span>
                )}
                <span style={{ flex: 1 }} />
                {!d.esPdf ? (
                  <span
                    title="Las plantillas de firma solo admiten PDF"
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#b45309',
                    }}
                  >
                    No importable: no es PDF
                  </span>
                ) : d.yaImportada ? (
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#047857' }}>
                    ✓ Ya está en el registro de plantillas
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void importarDeBd(d)}
                    disabled={importandoId !== null}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid #0e848d',
                      backgroundColor: importandoId === d.id ? '#e2e8f0' : '#eef7f9',
                      color: '#09636a',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: importandoId === d.id ? 'wait' : 'pointer',
                    }}
                  >
                    {importandoId === d.id ? 'Importando…' : 'Importar como plantilla'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Alta de plantilla nueva */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
          AÑADIR PLANTILLA ORIGINAL
        </div>
        <form
          onSubmit={subirPlantilla}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '8px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '10px',
          }}
        >
          <label style={etiqueta}>
            Nombre *
            <input
              value={nueva.nombre}
              onChange={(e) => setNueva((n) => ({ ...n, nombre: e.target.value }))}
              placeholder="Anestesia local"
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Descripción
            <input
              value={nueva.descripcion}
              onChange={(e) => setNueva((n) => ({ ...n, descripcion: e.target.value }))}
              placeholder="Para cualquier tratamiento con anestesia infiltrativa"
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Palabras clave de la agenda (separadas por comas)
            <input
              value={nueva.palabrasClave}
              onChange={(e) => setNueva((n) => ({ ...n, palabrasClave: e.target.value }))}
              placeholder="ej: endodoncia, conducto, muelas"
              style={inputStyle}
            />
            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
              Si el motivo de la cita en la agenda contiene alguno de estos términos, la plantilla se
              premarcará al lanzar los consentimientos de la visita.
            </span>
          </label>
          <label style={etiqueta}>
            PDF del consentimiento (máx. 3 MB) *
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setNueva((n) => ({ ...n, archivo: e.target.files?.[0] || null }))}
              style={inputStyle}
            />
            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
              Al subirlo, la app lo trata y lo guarda en formato estándar: formulario aplanado,
              blancos convertidos a ristras «____» y huecos detectados y verificados. No importa si
              el aspecto cambia un poco.
            </span>
          </label>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Campos clínicos para recepción (JSON, opcional)
            <textarea
              rows={3}
              value={nueva.definicion}
              onChange={(e) => setNueva((n) => ({ ...n, definicion: e.target.value }))}
              style={{ ...inputStyle, fontFamily: 'monospace', fontSize: '11px' }}
            />
            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
              Cada campo: clave (letras/números/_), etiqueta, tipo (texto | textoLargo | lista |
              fecha), opcional true/false y, en listas, opciones. Ej.: pieza/s dental/es, motivo,
              condiciones particulares.
            </span>
          </label>
          <button
            type="submit"
            disabled={subiendo}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: subiendo ? '#94a3b8' : '#0e848d',
              color: '#ffffff',
              fontWeight: 800,
              cursor: subiendo ? 'wait' : 'pointer',
            }}
          >
            {subiendo ? 'Subiendo…' : 'Subir plantilla'}
          </button>
        </form>
      </div>

      {/* Registro de plantillas */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
            REGISTRO DE PLANTILLAS ({plantillas.length})
          </div>
          <input
            placeholder="Buscar por nombre, descripción o palabra clave…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ ...inputStyle, maxWidth: '320px' }}
          />
        </div>

        {cargando && plantillas.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>Cargando plantillas…</div>
        ) : plantillasFiltradas.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            {plantillas.length === 0
              ? importables && importables.some((d) => d.esPdf && !d.yaImportada)
                ? 'Todavía no hay plantillas. Tienes consentimientos en la BD listos para importar más arriba (un clic, sin re-subir el PDF); o sube el PDF limpio de un consentimiento nuevo abajo.'
                : 'Todavía no hay plantillas. Sube el PDF limpio de tu primer consentimiento abajo.'
              : 'Ninguna plantilla coincide con la búsqueda.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {plantillasFiltradas.map((p) => {
              const estaEditando = editandoId === p.id;
              return (
                <div
                  key={p.id}
                  style={{
                    border: p.activo ? '1px solid #e2e8f0' : '1px dashed #cbd5e1',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    backgroundColor: p.activo ? '#ffffff' : '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                    }}
                  >
                    <span style={chipEstado(p.activo ? 'ACTIVA' : 'INACTIVA')}>
                      {p.activo ? 'ACTIVA' : 'INACTIVA'}
                    </span>
                    <strong style={{ fontSize: '13px' }}>{p.nombre}</strong>
                    <span style={{ color: '#64748b' }}>
                      v{p.version} · {p.pdfPaginas} pág. · {(p.definicionCampos || []).length} campos
                      clínicos · {(p.mapeoHuecos || []).length} huecos
                      {(p.mapeoHuecos || []).length > 0 && p.informeDeteccion ? ' (auto)' : ''} ·{' '}
                      {p.firmasHistoricas || 0} firmas
                    </span>
                    {(p.mapeoHuecos || []).length > 0 &&
                      p.informeDeteccion?.verificados &&
                      p.informeDeteccion.verificados.total > 0 && (
                        <span
                          style={{
                            color:
                              p.informeDeteccion.verificados.ok >= p.informeDeteccion.verificados.total
                                ? '#047857'
                                : '#b45309',
                            fontWeight: 700,
                            fontSize: '11px',
                          }}
                          title="Ristras del documento confirmadas en su sitio exacto (estampadas por la app al tratarlo o nativas del original)"
                        >
                          ✓ {p.informeDeteccion.verificados.ok}/{p.informeDeteccion.verificados.total}{' '}
                          verificadas
                        </span>
                      )}
                    {(p.mapeoHuecos || []).length === 0 &&
                      p.informeDeteccion?.sinCapaTexto && (
                        <span
                          style={{
                            color: '#b45309',
                            fontWeight: 700,
                            fontSize: '11px',
                          }}
                          title="El PDF subido no tiene texto seleccionable: los huecos se marcan a mano"
                        >
                          ⚠ PDF sin texto (escaneo)
                        </span>
                      )}
                    <span style={{ flex: 1 }} />
                    <a
                      href={`/api/consentimientos/plantillas/${p.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0e848d', fontWeight: 700, fontSize: '11px' }}
                    >
                      Ver PDF ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => setMapeandoId(p.id)}
                      title="Marcar dónde se escriben los datos del paciente dentro del PDF"
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border:
                          (p.mapeoHuecos || []).length > 0
                            ? '1px solid #0e848d'
                            : '1px solid #cbd5e1',
                        backgroundColor: (p.mapeoHuecos || []).length > 0 ? '#eef7f9' : '#ffffff',
                        color: '#09636a',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Huecos{(p.mapeoHuecos || []).length > 0 ? ` (${p.mapeoHuecos!.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => void retratarPlantilla(p)}
                      disabled={retratandoId !== null}
                      title="Vuelve a tratar el documento guardado con el sistema actual: aplanar formularios, convertir blancos a ristras estándar y re-detectar los huecos, sin subir el archivo de nuevo"
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: retratandoId === p.id ? '#e2e8f0' : '#ffffff',
                        color: '#334155',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: retratandoId === p.id ? 'wait' : 'pointer',
                      }}
                    >
                      {retratandoId === p.id ? 'Tratando…' : 'Re-tratar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirEdicion(p)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#0e848d',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {estaEditando ? 'Cerrar' : 'Editar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void alternarPlantilla(p)}
                      disabled={ocupado}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#334155',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {p.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void borrarPlantilla(p)}
                      disabled={(p.firmasHistoricas || 0) > 0 || ocupado}
                      title={
                        (p.firmasHistoricas || 0) > 0
                          ? 'No se puede borrar: ya hay firmas que la referencian (desactívala)'
                          : 'Borrar plantilla'
                      }
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #fecaca',
                        backgroundColor: '#ffffff',
                        color: '#b91c1c',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: (p.firmasHistoricas || 0) > 0 ? 'not-allowed' : 'pointer',
                        opacity: (p.firmasHistoricas || 0) > 0 ? 0.5 : 1,
                      }}
                    >
                      Borrar
                    </button>
                  </div>

                  {(p.descripcion || (p.palabrasClave || []).length > 0) && !estaEditando && (
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {p.descripcion ? <div>{p.descripcion}</div> : null}
                      {(p.palabrasClave || []).length > 0 ? (
                        <div>
                          Palabras clave (agenda):{' '}
                          <strong>{(p.palabrasClave || []).join(', ')}</strong>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Panel de edición en línea */}
                  {estaEditando && (
                    <div
                      style={{
                        backgroundColor: '#eef7f9',
                        border: '1px solid #bddbe2',
                        borderRadius: '10px',
                        padding: '10px',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '8px',
                      }}
                    >
                      <label style={etiqueta}>
                        Nombre
                        <input
                          value={edicion.nombre}
                          onChange={(e) => setEdicion((d) => ({ ...d, nombre: e.target.value }))}
                          style={inputStyle}
                        />
                      </label>
                      <label style={etiqueta}>
                        Descripción
                        <input
                          value={edicion.descripcion}
                          onChange={(e) => setEdicion((d) => ({ ...d, descripcion: e.target.value }))}
                          style={inputStyle}
                        />
                      </label>
                      <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
                        Palabras clave de la agenda (separadas por comas)
                        <input
                          value={edicion.palabrasClave}
                          onChange={(e) => setEdicion((d) => ({ ...d, palabrasClave: e.target.value }))}
                          style={inputStyle}
                        />
                        <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
                          La agenda premarca esta plantilla cuando el motivo de la cita contenga
                          alguno de estos términos.
                        </span>
                      </label>
                      <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
                        Reemplazar el PDF original (opcional)
                        <input
                          type="file"
                          accept="application/pdf"
                          onChange={(e) => setEdicion((d) => ({ ...d, archivo: e.target.files?.[0] || null }))}
                          style={inputStyle}
                        />
                        <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
                          Al sustituir el documento, la versión sube automáticamente (v{p.version} → v
                          {p.version + 1}) para dejar constancia del cambio.
                        </span>
                      </label>
                      <div
                        style={{
                          gridColumn: 'span 2',
                          display: 'flex',
                          justifyContent: 'flex-end',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setEditandoId(null)}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#334155',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void guardarEdicion(p)}
                          disabled={guardandoEdicion}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: guardandoEdicion ? '#94a3b8' : '#0e848d',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: '12px',
                            cursor: guardandoEdicion ? 'wait' : 'pointer',
                          }}
                        >
                          {guardandoEdicion ? 'Guardando…' : 'Guardar plantilla'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.5 }}>
          Las plantillas con firmas históricas no se pueden borrar (trazabilidad RGPD: los PDF firmados
          ya emitidos las referencian); se desactivan para dejar de ofrecerse. Todo cambio queda en el
          registro de auditoría.
        </div>
      </div>

      {mapeandoId &&
        (() => {
          const p = plantillas.find((x) => x.id === mapeandoId);
          if (!p) return null;
          return (
            <ModalMapeoHuecos
              plantilla={{
                id: p.id,
                nombre: p.nombre,
                pdfPaginas: p.pdfPaginas,
                definicionCampos: p.definicionCampos || [],
                mapeoHuecos: p.mapeoHuecos || null,
              }}
              onCerrar={() => setMapeandoId(null)}
              onGuardado={(mensaje) => {
                setAviso(mensaje);
                void cargar();
              }}
            />
          );
        })()}
    </div>
  );
}

export default SeccionPlantillasGestor;
