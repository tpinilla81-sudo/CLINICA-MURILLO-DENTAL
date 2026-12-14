'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import LienzoFirma, { LienzoFirmaHandle } from '@/components/tablet/LienzoFirma';
import VisorDocumentoPdf from '@/components/tablet/VisorDocumentoPdf';

/**
 * MODO KIOSCO DE FIRMA EN TABLET (/tablet-firma).
 * Ruta limpia sin menús ni formularios: los datos del paciente ya vienen
 * cargados desde la ficha (recepción los rellenó en el mostrador). Diseño
 * para personas mayores: letra grande y selector de tamaño, alto contraste,
 * botones enormes y UN paso claro cada vez. Varios consentimientos en la
 * misma tanda pasan automáticamente al siguiente sin volver a pedir datos.
 */

type Paso = 'espera' | 'cargando' | 'noencontrada' | 'cerrada' | 'bienvenida' | 'documento' | 'firma' | 'guardando' | 'fin' | 'error';

// MODO RECEPCIÓN: la tablet preguntando cada 3 s si recepción le ha enviado
// una tanda nueva (la prepara en la agenda o en la ficha del paciente).
const INTERVALO_SONDEO_MS = 3000;

interface ItemSesion {
  id: string;
  orden: number;
  plantillaNombre: string;
  estado: 'PENDIENTE' | 'FIRMADO' | 'OMITIDO';
  firmadoAt: string | null;
}

interface SesionTablet {
  id: string;
  token: string;
  codigo: string;
  estado: 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADA' | 'ANULADA' | 'EXPIRADA';
  firmanteRol: string;
  firmanteNombre: string;
  paciente: {
    nombre: string;
    apellidos: string;
    dniNie: string;
    fechaNacimiento: string;
    edad: number | null;
    direccion: string;
    poblacion: string;
    tutorNombre: string;
    tutorDni: string;
  };
  total: number;
  firmados: number;
  items: ItemSesion[];
  actual: {
    itemId: string;
    plantillaNombre: string;
    plantillaVersion: number;
    pdfPaginas: number;
    definicionCampos: { clave: string; etiqueta: string; tipo: string; opcional: boolean; opciones?: string[] }[];
    camposClinicos: Record<string, string>;
  } | null;
}

const NIVELES_TEXTO = [1, 1.25, 1.55];
const ETIQUETAS_NIVEL = ['A', 'A+', 'A++'];

interface TandaDetectada {
  codigo: string;
  pacienteNombre: string;
  pacienteApellidos: string;
  totalDocumentos: number;
  cita: { fechaHoraInicio: string; motivo: string } | null;
}

export default function ModoTabletFirma() {
  const params = useSearchParams();
  const tokenParam = (params.get('t') || params.get('token') || '').trim();

  // Clínica de esta tablet: viene en la URL la primera vez (?clinica=…) que
  // recepción abre el kiosco con el botón «Abrir en la tablet», y a partir de
  // entonces queda guardada en el navegador (el kiosco siempre es el mismo).
  const [clinicaId, setClinicaId] = useState('');
  const [tandaNueva, setTandaNueva] = useState<TandaDetectada | null>(null);
  const [pulsarAbrir, setPulsarAbrir] = useState(0); // fuerza reentrada al sondeo

  const [paso, setPaso] = useState<Paso>(tokenParam ? 'cargando' : 'espera');
  const [sesion, setSesion] = useState<SesionTablet | null>(null);
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [nivelTexto, setNivelTexto] = useState<number>(1);

  const firmaRef = useRef<LienzoFirmaHandle | null>(null);
  const [firmaVacia, setFirmaVacia] = useState(true);

  // Tamaño de letra (preferencia del paciente, no datos clínicos) y clínica
  // de la tablet para el modo recepción.
  useEffect(() => {
    // Kiosco: esta pantalla nunca forma parte de la app con menús. La clase
    // en <body> desmonta el shell (columna lateral + padding) del layout.
    document.body.classList.add('modo-tablet-firma');
    return () => {
      document.body.classList.remove('modo-tablet-firma');
    };
  }, []);

  useEffect(() => {
    const clinicaUrl = (params.get('clinica') || '').trim();
    if (clinicaUrl) {
      localStorage.setItem('tablet-firma-clinica', clinicaUrl);
      setClinicaId(clinicaUrl);
    } else {
      setClinicaId(localStorage.getItem('tablet-firma-clinica') || '');
    }
    const guardado = Number(localStorage.getItem('tablet-firma-tamano'));
    if (Number.isInteger(guardado) && guardado >= 0 && guardado <= 2) {
      setNivelTexto(guardado);
    } else if (window.innerWidth < 800) {
      setNivelTexto(1); // móvil/tablet pequeña → letra grande por defecto
    }
  }, [params]);

  const escalar = NIVELES_TEXTO[nivelTexto];
  const fondo = useMemo(() => ({ fontSize: `${17 * escalar}px` }), [escalar]);

  const cambiarNivel = (n: number) => {
    setNivelTexto(n);
    localStorage.setItem('tablet-firma-tamano', String(n));
  };

  // ------------------------------------------------------------------
  // Carga de la sesión
  // ------------------------------------------------------------------
  const cargarSesion = useCallback(async (url: string) => {
    setAviso(null);
    setPaso('cargando');
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; error?: string; sesion?: SesionTablet };
      if (!res.ok || !data.ok || !data.sesion) {
        setAviso(data.error || 'No hay ninguna sesión de firma con ese código.');
        setPaso('noencontrada');
        return;
      }
      const s = data.sesion;
      setSesion(s);
      if (s.estado === 'ANULADA' || s.estado === 'EXPIRADA') {
        setPaso('cerrada');
        return;
      }
      if (s.estado === 'COMPLETADA' || !s.actual) {
        setPaso('fin');
        return;
      }
      setPaso('bienvenida');
    } catch {
      setAviso('No se pudo conectar. Comprueba el wifi y prueba otra vez.');
      setPaso('noencontrada');
    }
  }, []);

  useEffect(() => {
    if (tokenParam) void cargarSesion(`/api/consentimientos/tablet?token=${encodeURIComponent(tokenParam)}`);
  }, [tokenParam, cargarSesion]);

  // ------------------------------------------------------------------
  // MODO RECEPCIÓN: sondeo de tandas nuevas mientras la tablet espera.
  // Solo consulta cuando estamos en la pantalla de espera (nunca durante
  // la lectura o la firma) y mientras nadie esté tecleando un código.
  // ------------------------------------------------------------------
  useEffect(() => {
    if (paso !== 'espera' || tokenParam || !clinicaId) return;
    let cancelado = false;
    let ocupado = false;

    async function sondear() {
      if (cancelado || ocupado) return;
      ocupado = true;
      try {
        const res = await fetch(
          `/api/consentimientos/tablet/proxima?clinicaId=${encodeURIComponent(clinicaId)}`,
          { cache: 'no-store' }
        );
        const data = (await res.json()) as { ok: boolean; sesion?: TandaDetectada | null };
        if (!cancelado && data.ok && data.sesion) {
          setTandaNueva(data.sesion);
          // SALTO AUTOMÁTICO: abre la tanda por su código (el mismo flujo
          // validado que el tecleo manual) y pasa a la pantalla de bienvenida.
          setCodigo('');
          await cargarSesion(`/api/consentimientos/tablet?codigo=${encodeURIComponent(data.sesion.codigo)}`);
        }
      } catch {
        // Red caída: se reintenta en el siguiente ciclo, sin avisos en pantalla.
      } finally {
        ocupado = false;
      }
    }

    void sondear();
    const id = setInterval(() => {
      // No robamos la pantalla mientras alguien escribe un código a mano.
      if (codigo.trim()) return;
      void sondear();
    }, INTERVALO_SONDEO_MS);
    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, [paso, tokenParam, clinicaId, codigo, pulsarAbrir, cargarSesion]);

  function abrirPorCodigo() {
    const limpio = codigo.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (limpio.length < 8) {
      setAviso('El código tiene 8 letras o números (guiones aparte).');
      return;
    }
    void cargarSesion(`/api/consentimientos/tablet?codigo=${encodeURIComponent(limpio)}`);
  }

  // ------------------------------------------------------------------
  // Firma del documento actual
  // ------------------------------------------------------------------
  async function guardarFirma() {
    if (!sesion?.actual) return;
    const png = firmaRef.current?.obtenerPngBase64();
    if (!png) {
      setAviso('La firma está vacía. Dibuja tu firma y pulsa guardar.');
      return;
    }
    setAviso(null);
    setPaso('guardando');
    try {
      const res = await fetch('/api/consentimientos/tablet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: sesion.token, itemId: sesion.actual.itemId, firmaPngBase64: png }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        sesion?: { estado: string; completada: boolean };
      };
      if (!res.ok || !data.ok) {
        setAviso(data.error || 'No se pudo guardar la firma.');
        setPaso('error');
        return;
      }
      if (data.sesion?.completada) {
        // Refrescar para mostrar la pantalla final con el resumen real.
        await cargarSesion(`/api/consentimientos/tablet?token=${encodeURIComponent(sesion.token)}`);
        setPaso('fin');
        return;
      }
      // Siguiente documento de la tanda (sin volver a pedir datos).
      await cargarSesion(`/api/consentimientos/tablet?token=${encodeURIComponent(sesion.token)}`);
      setPaso('bienvenida');
    } catch {
      setAviso('No se pudo conectar al guardar. Vuelve a intentarlo.');
      setPaso('error');
    }
  }

  const pendientesAhora = sesion ? sesion.items.filter((i) => i.estado === 'PENDIENTE').length : 0;
  const actualOrden = sesion?.actual
    ? sesion.items.find((i) => i.id === sesion.actual?.itemId)?.orden ?? 0
    : 0;

  const btnPrincipal: React.CSSProperties = {
    padding: `${18 * escalar}px ${28 * escalar}px`,
    fontSize: '1.15em',
    fontWeight: 900,
    borderRadius: '16px',
    border: 'none',
    backgroundColor: '#0e848d',
    color: '#ffffff',
    cursor: 'pointer',
  };
  const btnSecundario: React.CSSProperties = {
    padding: `${14 * escalar}px ${22 * escalar}px`,
    fontSize: '1em',
    fontWeight: 800,
    borderRadius: '16px',
    border: '2px solid #0e848d',
    backgroundColor: '#ffffff',
    color: '#0e848d',
    cursor: 'pointer',
  };

  return (
    <div
      style={{
        ...fondo,
        minHeight: '100vh',
        backgroundColor: '#f0f9fa',
        padding: `${16 * escalar}px`,
        boxSizing: 'border-box',
      }}
    >
      {/* Pulso del indicador «esperando a recepción» (sin CSS global: la
          tablet es la única pantalla que lo usa). */}
      <style>{`@keyframes tabletPulso { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }`}</style>

      {/* Cabecera: identidad + selector de tamaño de letra */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: `${16 * escalar}px`,
        }}
      >
        <div style={{ fontWeight: 900, color: '#0e848d', fontSize: '1.1em' }}>
          CLÍNICA MURILLO DENTAL · FIRMA DE CONSENTIMIENTOS
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ color: '#475569', fontWeight: 700 }}>Letra:</span>
          {ETIQUETAS_NIVEL.map((et, i) => (
            <button
              key={et}
              type="button"
              onClick={() => cambiarNivel(i)}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: `${0.85 + i * 0.25}em`,
                fontWeight: 900,
                border: nivelTexto === i ? '3px solid #0e848d' : '2px solid #cbd5e1',
                backgroundColor: nivelTexto === i ? '#0e848d' : '#ffffff',
                color: nivelTexto === i ? '#ffffff' : '#334155',
                cursor: 'pointer',
              }}
            >
              {et}
            </button>
          ))}
        </div>
      </div>

      {aviso && (
        <div
          style={{
            padding: `${12 * escalar}px ${16 * escalar}px`,
            borderRadius: '14px',
            backgroundColor: '#fef2f2',
            border: '2px solid #b91c1c',
            color: '#b91c1c',
            fontWeight: 800,
            marginBottom: `${14 * escalar}px`,
          }}
        >
          {aviso}
        </div>
      )}

      {/* PASO: espera de recepción (modo recepción + código manual) */}
      {paso === 'espera' && (
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${28 * escalar}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: `${18 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '1.4em', fontWeight: 900, color: '#0f172a' }}>
            Bienvenido/a
          </div>
          {clinicaId ? (
            <>
              <div style={{ fontSize: '1.1em', color: '#334155' }}>
                Recepción prepara tus documentos en la agenda o en tu ficha y
                <strong> aparecerán aquí solos</strong>. No hace falta tocar nada.
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  alignSelf: 'center',
                  padding: `${10 * escalar}px ${18 * escalar}px`,
                  borderRadius: '999px',
                  backgroundColor: '#eef7f9',
                  border: '2px solid #9ccfd6',
                  color: '#09636a',
                  fontWeight: 800,
                  fontSize: '0.9em',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    backgroundColor: '#0e848d',
                    animation: 'tabletPulso 1.6s ease-in-out infinite',
                  }}
                />
                Esperando a recepción…
              </div>
              <details>
                <summary
                  style={{
                    cursor: 'pointer',
                    fontSize: '0.9em',
                    color: '#475569',
                    fontWeight: 700,
                  }}
                >
                  ¿Tienes un código de 8 letras? Introdúcelo aquí
                </summary>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: `${14 * escalar}px`,
                    marginTop: `${14 * escalar}px`,
                  }}
                >
                  <input
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') abrirPorCodigo();
                    }}
                    placeholder="XXXX-XXXX"
                    inputMode="text"
                    autoCapitalize="characters"
                    style={{
                      padding: `${20 * escalar}px`,
                      fontSize: '1.6em',
                      fontWeight: 900,
                      textAlign: 'center',
                      letterSpacing: '0.2em',
                      borderRadius: '16px',
                      border: '3px solid #0e848d',
                    }}
                  />
                  <button type="button" style={btnPrincipal} onClick={abrirPorCodigo}>
                    ABRIR MIS DOCUMENTOS
                  </button>
                </div>
              </details>
            </>
          ) : (
            <>
              <div style={{ fontSize: '1.1em', color: '#334155' }}>
                Recepción te dará un <strong>código de 8 letras o números</strong> para abrir aquí
                tus documentos. No hace falta escribir nada más.
              </div>
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') abrirPorCodigo();
                }}
                placeholder="XXXX-XXXX"
                inputMode="text"
                autoCapitalize="characters"
                style={{
                  padding: `${20 * escalar}px`,
                  fontSize: '1.6em',
                  fontWeight: 900,
                  textAlign: 'center',
                  letterSpacing: '0.2em',
                  borderRadius: '16px',
                  border: '3px solid #0e848d',
                }}
              />
              <button type="button" style={btnPrincipal} onClick={abrirPorCodigo}>
                ABRIR MIS DOCUMENTOS
              </button>
              <div style={{ fontSize: '0.85em', color: '#64748b' }}>
                Modo recepción desactivado: abre esta tablet desde el botón «Abrir en la tablet»
                de recepción para que las tandas aparezcan solas.
              </div>
            </>
          )}
        </div>
      )}

      {paso === 'cargando' && (
        <div style={{ textAlign: 'center', padding: `${40 * escalar}px`, fontSize: '1.2em', fontWeight: 700, color: '#334155' }}>
          {tandaNueva
            ? `Recepción ha enviado tus documentos, ${tandaNueva.pacienteNombre}. Abriendo…`
            : 'Abriendo… un momento, por favor.'}
        </div>
      )}

      {(paso === 'noencontrada' || paso === 'error') && (
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${28 * escalar}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: `${18 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '1.2em', fontWeight: 900, color: '#b91c1c' }}>
            {paso === 'error' ? 'No se pudo guardar la firma.' : 'Código no encontrado'}
          </div>
          <div style={{ fontSize: '1em', color: '#334155' }}>
            {paso === 'error'
              ? 'Pulsa «Reintentar» para guardar otra vez. Si sigue fallando, avisa a recepción.'
              : 'Pide a recepción que te vuelva a dar el código (o que abra la tablet desde tu ficha).'}
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            {paso === 'error' && (
              <button type="button" style={btnPrincipal} onClick={() => setPaso('firma')}>
                REINTENTAR
              </button>
            )}
            <button
              type="button"
              style={btnSecundario}
              onClick={() => {
                setCodigo('');
                setAviso(null);
                setPaso('espera');
              }}
            >
              VOLVER AL INICIO
            </button>
          </div>
        </div>
      )}

      {paso === 'cerrada' && (
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${28 * escalar}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: `${18 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '1.2em', fontWeight: 900, color: '#b45309' }}>
            Esta tanda de firmas ya no está disponible
          </div>
          <div style={{ fontSize: '1em', color: '#334155' }}>
            {sesion?.estado === 'ANULADA'
              ? 'Recepción la ha cancelado. Entrega la tablet a recepción y pide que la envíe de nuevo.'
              : 'Ha pasado más de un día desde que se preparó. Pide a recepción que la envíe de nuevo.'}
          </div>
          <button
            type="button"
            style={btnSecundario}
            onClick={() => {
              setCodigo('');
              setAviso(null);
              setSesion(null);
              setPaso('espera');
            }}
          >
            VOLVER AL INICIO
          </button>
        </div>
      )}

      {/* PASO: bienvenida a la tanda / entre documentos */}
      {paso === 'bienvenida' && sesion && (
        <div
          style={{
            maxWidth: '820px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${28 * escalar}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: `${16 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '1.3em', fontWeight: 900, color: '#0e848d' }}>
            Hola, {sesion.paciente.nombre}
          </div>
          <div style={{ fontSize: '1.05em', color: '#334155' }}>
            {sesion.firmanteRol === 'TUTOR_LEGAL' && (
              <>
                Vas a firmar como <strong>representante legal</strong> de {sesion.paciente.nombre}{' '}
                {sesion.paciente.apellidos}.
                <br />
              </>
            )}
            Quedan <strong>{pendientesAhora}</strong> documento(s) para leer y firmar.
            Lee cada uno con calma y firma al final. Con calma, sin prisa.
          </div>
          <div style={{ fontSize: '0.95em', color: '#475569' }}>
            Documento siguiente: <strong>{sesion.actual?.plantillaNombre}</strong>
          </div>
          <button
            type="button"
            style={btnPrincipal}
            onClick={() => {
              setFirmaVacia(true);
              setPaso('documento');
            }}
          >
            LEER EL DOCUMENTO ▶
          </button>
        </div>
      )}

      {/* PASO: lectura del documento actual */}
      {paso === 'documento' && sesion?.actual && (
        <div
          style={{
            maxWidth: '960px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${22 * escalar}px`,
          }}
        >
          <div
            style={{
              fontSize: '1em',
              fontWeight: 900,
              color: '#475569',
              marginBottom: `${12 * escalar}px`,
              textAlign: 'center',
            }}
          >
            Documento {actualOrden} de {sesion.total} · {sesion.paciente.nombre}{' '}
            {sesion.paciente.apellidos}
          </div>
          <VisorDocumentoPdf
            url={`/api/consentimientos/tablet/pdf?token=${encodeURIComponent(sesion.token)}`}
            nombreDocumento={sesion.actual.plantillaNombre}
            onLeido={() => {
              setFirmaVacia(true);
              setPaso('firma');
            }}
          />
        </div>
      )}

      {/* PASO: firma del documento actual */}
      {paso === 'firma' && sesion?.actual && (
        <div
          style={{
            maxWidth: '900px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #d6e3e7',
            borderRadius: '22px',
            padding: `${22 * escalar}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: `${16 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '1.25em', fontWeight: 900, color: '#0f172a', textAlign: 'center' }}>
            Firma aquí tu consentimiento
          </div>
          <div style={{ fontSize: '1em', color: '#334155', textAlign: 'center' }}>
            <strong>{sesion.actual.plantillaNombre}</strong> — {sesion.paciente.nombre}{' '}
            {sesion.paciente.apellidos}
            {sesion.firmanteRol === 'TUTOR_LEGAL' && sesion.firmanteNombre ? (
              <>
                {' '}
                (firma como representante: <strong>{sesion.firmanteNombre}</strong>)
              </>
            ) : null}
          </div>

          {sesion.actual.camposClinicos &&
            Object.keys(sesion.actual.camposClinicos).length > 0 && (
              <div
                style={{
                  backgroundColor: '#f0fdfa',
                  border: '2px solid #99f6e4',
                  borderRadius: '14px',
                  padding: `${12 * escalar}px ${16 * escalar}px`,
                  fontSize: '0.95em',
                }}
              >
                <div style={{ fontWeight: 800, color: '#0d9488', marginBottom: '6px' }}>
                  Datos que ha indicado recepción en este documento:
                </div>
                {sesion.actual.definicionCampos
                  .filter((c) => sesion.actual?.camposClinicos[c.clave])
                  .map((c) => (
                    <div key={c.clave} style={{ color: '#134e4a' }}>
                      {c.etiqueta}: <strong>{sesion.actual?.camposClinicos[c.clave]}</strong>
                    </div>
                  ))}
              </div>
            )}

          <LienzoFirma ref={firmaRef} alto={Math.round(300 * escalar)} onCambiaVacia={setFirmaVacia} />

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" style={btnSecundario} onClick={() => setPaso('documento')}>
              ◀ VOLVER AL DOCUMENTO
            </button>
            <button
              type="button"
              style={{ ...btnPrincipal, opacity: firmaVacia ? 0.45 : 1 }}
              disabled={firmaVacia}
              onClick={() => void guardarFirma()}
            >
              GUARDAR FIRMA
            </button>
          </div>
          <div style={{ fontSize: '0.8em', color: '#64748b', textAlign: 'center' }}>
            Si te equivocas, pulsa «Borrar firma» y vuelve a empezar. Sin prisa.
          </div>
        </div>
      )}

      {paso === 'guardando' && (
        <div style={{ textAlign: 'center', padding: `${40 * escalar}px`, fontSize: '1.2em', fontWeight: 800, color: '#0e848d' }}>
          Guardando tu firma…
        </div>
      )}

      {/* PASO: fin de la tanda */}
      {paso === 'fin' && sesion && (
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '3px solid #86efac',
            borderRadius: '22px',
            padding: `${32 * escalar}px`,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: `${16 * escalar}px`,
          }}
        >
          <div style={{ fontSize: '2.4em', color: '#15803d' }}>✓</div>
          <div style={{ fontSize: '1.35em', fontWeight: 900, color: '#14532d' }}>
            ¡Todo firmado correctamente!
          </div>
          <div style={{ fontSize: '1.05em', color: '#334155' }}>
            Gracias, {sesion.paciente.nombre}. Ya has firmado los{' '}
            <strong>{sesion.firmados}</strong> documento(s) que recepción te preparó.
          </div>
          <div style={{ fontSize: '1em', color: '#475569' }}>
            Entrega la tablet a recepción para terminar.
          </div>
          <button
            type="button"
            style={btnSecundario}
            onClick={() => {
              setCodigo('');
              setAviso(null);
              setSesion(null);
              setTandaNueva(null);
              setPulsarAbrir((n) => n + 1); // reactiva el sondeo ya
              setPaso('espera');
            }}
          >
            VOLVER AL INICIO (esperando a recepción)
          </button>
        </div>
      )}
    </div>
  );
}
