'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIAS_AUDITABLES,
  categoriaAuditable,
  definirAccion,
  formatearFecha,
  formatearFechaHora,
} from '@/lib/auditoriaVista';

/**
 * SECCIÓN GESTOR · Auditoría de control de acceso.
 *
 * Escenario de uso: llega un inspector porque ha habido una filtración de
 * datos de un paciente y la organización tiene que demostrar quién ha
 * entrado en sus datos. Aquí están el registro completo de accesos y los
 * indicadores de todo lo que la app ya controla (inicios de sesión,
 * permisos, fichas consultadas, PDFs descargados...).
 *
 * - Filtros: fechas, usuario, acción, paciente y texto libre.
 * - Rastro de acceso de UN paciente: quién, cuántas veces y cuándo.
 * - Exportación CSV para entregar al inspector.
 * - Meta-auditoría: consultar este panel también queda registrado.
 */

interface EventoUI {
  id: string;
  fecha: string;
  usuarioId: string | null;
  usuario: string;
  accion: string;
  categoria: string;
  entidad: string;
  entidadId: string | null;
  sujeto: string;
  detalle: string;
}

interface IndicadoresUI {
  total: number;
  fichasConsultadas: number;
  loginsOk: number;
  loginsError: number;
  accesosDenegados: number;
  pdfsDescargados: number;
  bloqueosInactividad: number;
  usuariosDistintos: number;
}

interface TopUsuarioUI {
  usuarioId: string;
  nombre: string;
  total: number;
  fichas: number;
}

interface TopPacienteUI {
  pacienteId: string;
  nombre: string;
  numHistoria: string | null;
  total: number;
  usuariosDistintos: number;
  ultimoAcceso: string | null;
}

interface RastroUI {
  nombre: string;
  numHistoria: string | null;
  total: number;
  usuariosDistintos: number;
  ultimo: { usuario: string; fecha: string } | null;
  usuarios: { usuario: string; total: number; ultimaFecha: string }[];
}

interface RespuestaAuditoria {
  ok: boolean;
  error?: string;
  total: number;
  pagina: number;
  paginas: number;
  porPagina: number;
  eventos: EventoUI[];
  indicadores: IndicadoresUI;
  topUsuarios: TopUsuarioUI[];
  topPacientes: TopPacienteUI[];
  porDia: { fecha: string; total: number; fichas: number }[];
  rastroPaciente: RastroUI | null;
  catalogo: { codigo: string; etiqueta: string; categoria: string }[];
  usuariosFiltro: { id: string; nombre: string; activo: boolean }[];
}

interface PacienteBusqueda {
  id: string;
  nombre: string;
  apellidos: string;
  numHistoria?: string;
  dni?: string;
}

async function api<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  return (await res.json()) as T;
}

const inputStyle: React.CSSProperties = {
  padding: '7px 8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '12px',
};

const etiquetaCampo: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  fontSize: '11px',
  color: '#475569',
  fontWeight: 600,
};

const tarjeta: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #d6e3e7',
  borderRadius: '12px',
  padding: '16px',
};

function BadgeAccion({ accion, categoria }: { accion: string; categoria: string }) {
  const cat = categoriaAuditable(categoria);
  return (
    <span
      style={{
        backgroundColor: cat.fondo,
        color: cat.texto,
        border: `1px solid ${cat.borde}`,
        borderRadius: '6px',
        padding: '2px 8px',
        fontSize: '11px',
        fontWeight: 700,
        display: 'inline-block',
        whiteSpace: 'nowrap',
      }}
    >
      {definirAccion(accion).etiqueta}
    </span>
  );
}

function TarjetaIndicador({
  valor,
  titulo,
  subtitulo,
  alerta,
}: {
  valor: number;
  titulo: string;
  subtitulo: string;
  alerta?: boolean;
}) {
  return (
    <div
      style={{
        ...tarjeta,
        padding: '12px 14px',
        flex: '1 1 150px',
        minWidth: '150px',
        borderTop: alerta ? '3px solid #ef4444' : '3px solid #0e848d',
      }}
    >
      <div style={{ fontSize: '24px', fontWeight: 800, color: alerta ? '#991b1b' : '#0f172a' }}>
        {valor.toLocaleString('es-ES')}
      </div>
      <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#334155', marginTop: '2px' }}>{titulo}</div>
      <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>{subtitulo}</div>
    </div>
  );
}

function BarraProporcion({ total, maximo, color }: { total: number; maximo: number; color: string }) {
  const alto = maximo > 0 ? Math.max(4, Math.round((total / maximo) * 40)) : 4;
  return (
    <div style={{ width: '100%', display: 'flex', alignItems: 'flex-end', height: '44px' }}>
      <div style={{ width: '100%', height: `${alto}px`, backgroundColor: color, borderRadius: '3px 3px 0 0' }} />
    </div>
  );
}

export function SeccionAuditoriaGestor() {
  const [datos, setDatos] = useState<RespuestaAuditoria | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  // Filtros
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [usuarioId, setUsuarioId] = useState('');
  const [accion, setAccion] = useState('');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [pacienteFiltro, setPacienteFiltro] = useState<{ id: string; nombre: string } | null>(null);

  // Selector de paciente (búsqueda sobre el padrón)
  const [busquedaPaciente, setBusquedaPaciente] = useState('');
  const [resultadosPaciente, setResultadosPaciente] = useState<PacienteBusqueda[]>([]);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const construirQuery = useCallback(
    (conFormatoCsv = false) => {
      const params = new URLSearchParams();
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      if (usuarioId) params.set('usuarioId', usuarioId);
      if (accion) params.set('accion', accion);
      if (q.trim()) params.set('q', q.trim());
      if (pacienteFiltro) params.set('pacienteId', pacienteFiltro.id);
      if (!conFormatoCsv) params.set('pagina', String(pagina));
      if (conFormatoCsv) params.set('formato', 'csv');
      return `/api/auditoria?${params.toString()}`;
    },
    [desde, hasta, usuarioId, accion, q, pacienteFiltro, pagina]
  );

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await api<RespuestaAuditoria>(construirQuery());
      if (!data.ok) {
        setAviso(data.error || 'No se pudo cargar el registro de auditoría.');
        setDatos(null);
      } else {
        setDatos(data);
        setAviso(null);
      }
    } catch {
      setAviso('No se pudo conectar con el servidor.');
    } finally {
      setCargando(false);
    }
  }, [construirQuery]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Búsqueda de pacientes con retardo para no saturar la API.
  useEffect(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    const texto = busquedaPaciente.trim();
    if (texto.length < 2) {
      setResultadosPaciente([]);
      return;
    }
    temporizador.current = setTimeout(async () => {
      try {
        const data = await api<{ ok: boolean; pacientes: PacienteBusqueda[] }>(
          `/api/pacientes?q=${encodeURIComponent(texto)}`
        );
        setResultadosPaciente((data.pacientes || []).slice(0, 6));
      } catch {
        setResultadosPaciente([]);
      }
    }, 350);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [busquedaPaciente]);

  const maximoDia = useMemo(
    () => Math.max(1, ...(datos?.porDia || []).map((d) => d.total)),
    [datos]
  );
  const maximoUsuario = useMemo(
    () => Math.max(1, ...(datos?.topUsuarios || []).map((u) => u.total)),
    [datos]
  );

  function limpiarFiltros() {
    setDesde('');
    setHasta('');
    setUsuarioId('');
    setAccion('');
    setQ('');
    setPacienteFiltro(null);
    setBusquedaPaciente('');
    setPagina(1);
  }

  function elegirPaciente(p: PacienteBusqueda) {
    setPacienteFiltro({ id: p.id, nombre: `${p.nombre} ${p.apellidos}`.trim() });
    setResultadosPaciente([]);
    setBusquedaPaciente('');
    setPagina(1);
  }

  function exportarCsv() {
    const url = construirQuery(true);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = '';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setAviso('Exportación CSV descargada (también queda registrada en el propio registro).');
  }

  const ind = datos?.indicadores;
  const hayFiltros = Boolean(desde || hasta || usuarioId || accion || q.trim() || pacienteFiltro);

  // Agrupar el catálogo por categorías para el desplegable de acción.
  const catalogoPorCategoria = useMemo(() => {
    const mapa = new Map<string, { codigo: string; etiqueta: string }[]>();
    for (const a of datos?.catalogo || []) {
      const lista = mapa.get(a.categoria) || [];
      lista.push({ codigo: a.codigo, etiqueta: a.etiqueta });
      mapa.set(a.categoria, lista);
    }
    return mapa;
  }, [datos?.catalogo]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', width: '100%' }}>
      {/* Cabecera */}
      <div style={tarjeta}>
        <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '2px', color: '#0e848d' }}>
          GESTOR · AUDITORÍA Y CONTROL DE ACCESO
        </div>
        <h1 style={{ margin: '4px 0 6px', fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
          Auditoría de accesos a los datos
        </h1>
        <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
          Registro central de quién entra en qué datos y cuándo: inicios de sesión, accesos a fichas de
          pacientes, permisos denegados, consentimientos descargados... Si llega un inspector por una
          filtración, filtra por el paciente afectado y obtén el <strong>rastro de acceso</strong> y el
          CSV para entregar. Toda consulta de este panel queda a su vez registrada.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
          <button
            type="button"
            onClick={() => void cargar()}
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#09636a',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              borderRadius: '8px',
              cursor: 'pointer',
            }}
          >
            ↻ Actualizar
          </button>
          <button
            type="button"
            onClick={exportarCsv}
            style={{
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#ffffff',
              backgroundColor: '#0e848d',
              border: '1px solid #0e848d',
              borderRadius: '8px',
              cursor: 'pointer',
            }}
          >
            ↓ Exportar CSV {hayFiltros ? '(con filtros)' : '(completo)'}
          </button>
          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              style={{
                padding: '7px 12px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#475569',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                cursor: 'pointer',
              }}
            >
              ✕ Limpiar filtros
            </button>
          )}
        </div>
        {aviso && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 10px',
              fontSize: '12px',
              color: '#92400e',
              backgroundColor: '#fef3c7',
              border: '1px solid #fde68a',
              borderRadius: '8px',
            }}
          >
            {aviso}
          </div>
        )}
      </div>

      {/* Indicadores */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <TarjetaIndicador
          valor={ind?.total ?? 0}
          titulo="Eventos registrados"
          subtitulo={hayFiltros ? 'con los filtros actuales' : 'todo el histórico'}
        />
        <TarjetaIndicador
          valor={ind?.fichasConsultadas ?? 0}
          titulo="Accesos a fichas de pacientes"
          subtitulo="consultas de datos personales"
        />
        <TarjetaIndicador
          valor={ind?.loginsOk ?? 0}
          titulo="Inicios de sesión"
          subtitulo={`${ind?.usuariosDistintos ?? 0} usuarios con actividad`}
        />
        <TarjetaIndicador
          valor={ind?.loginsError ?? 0}
          titulo="Intentos de acceso fallidos"
          subtitulo="usuario o contraseña incorrectos"
          alerta
        />
        <TarjetaIndicador
          valor={ind?.accesosDenegados ?? 0}
          titulo="Accesos denegados por permisos"
          subtitulo="perfil sin autorización"
          alerta
        />
        <TarjetaIndicador
          valor={ind?.pdfsDescargados ?? 0}
          titulo="PDFs de consent. descargados"
          subtitulo="documentos firmados"
        />
        <TarjetaIndicador
          valor={ind?.bloqueosInactividad ?? 0}
          titulo="Bloqueos por inactividad"
          subtitulo="sesiones cerradas solas"
          alerta
        />
      </div>

      {/* Rastro del paciente filtrado (escenario inspector) */}
      {datos?.rastroPaciente && (
        <div
          style={{
            ...tarjeta,
            backgroundColor: '#eef7f9',
            border: '1px solid #bddbe2',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'baseline' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '2px', color: '#0e848d' }}>
              RASTRO DE ACCESO DEL PACIENTE
            </div>
            <button
              type="button"
              onClick={() => {
                setPacienteFiltro(null);
                setPagina(1);
              }}
              style={{
                marginLeft: 'auto',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#475569',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              ✕ Quitar filtro
            </button>
          </div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {datos.rastroPaciente.nombre}
            {datos.rastroPaciente.numHistoria ? (
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
                {' '}
                · {datos.rastroPaciente.numHistoria}
              </span>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '8px', fontSize: '12px', color: '#334155' }}>
            <span>
              <strong>{datos.rastroPaciente.total}</strong> eventos sobre este paciente
            </span>
            <span>
              <strong>{datos.rastroPaciente.usuariosDistintos}</strong> personas distintas han entrado
            </span>
            {datos.rastroPaciente.ultimo && (
              <span>
                Último acceso: <strong>{datos.rastroPaciente.ultimo.usuario}</strong> ·{' '}
                {formatearFechaHora(datos.rastroPaciente.ultimo.fecha)}
              </span>
            )}
          </div>
          {datos.rastroPaciente.usuarios.length > 0 && (
            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {datos.rastroPaciente.usuarios.map((u) => (
                <div
                  key={`${u.usuario}-${u.ultimaFecha}`}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    fontSize: '12px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #d6e3e7',
                    borderRadius: '8px',
                    padding: '6px 10px',
                  }}
                >
                  <strong>{u.usuario}</strong>
                  <span style={{ color: '#64748b' }}>{u.total} acceso(s)</span>
                  <span style={{ color: '#64748b', marginLeft: 'auto' }}>
                    último {formatearFechaHora(u.ultimaFecha)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filtros */}
      <div style={tarjeta}>
        <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
          Filtrar el registro
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' }}>
          <label style={etiquetaCampo}>
            Desde
            <input
              type="date"
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value);
                setPagina(1);
              }}
              style={inputStyle}
            />
          </label>
          <label style={etiquetaCampo}>
            Hasta
            <input
              type="date"
              value={hasta}
              onChange={(e) => {
                setHasta(e.target.value);
                setPagina(1);
              }}
              style={inputStyle}
            />
          </label>
          <label style={etiquetaCampo}>
            Usuario
            <select
              value={usuarioId}
              onChange={(e) => {
                setUsuarioId(e.target.value);
                setPagina(1);
              }}
              style={{ ...inputStyle, minWidth: '170px' }}
            >
              <option value="">Todos</option>
              {(datos?.usuariosFiltro || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                  {u.activo ? '' : ' (inactiva)'}
                </option>
              ))}
            </select>
          </label>
          <label style={etiquetaCampo}>
            Acción
            <select
              value={accion}
              onChange={(e) => {
                setAccion(e.target.value);
                setPagina(1);
              }}
              style={{ ...inputStyle, minWidth: '190px' }}
            >
              <option value="">Todas</option>
              {[...catalogoPorCategoria.entries()].map(([cat, acciones]) => (
                <optgroup key={cat} label={categoriaAuditable(cat).etiqueta}>
                  {acciones.map((a) => (
                    <option key={a.codigo} value={a.codigo}>
                      {a.etiqueta}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label style={{ ...etiquetaCampo, position: 'relative' }}>
            Paciente
            <input
              type="text"
              placeholder="Nombre, DNI o nº historia…"
              value={pacienteFiltro ? '' : busquedaPaciente}
              disabled={Boolean(pacienteFiltro)}
              onChange={(e) => setBusquedaPaciente(e.target.value)}
              style={{ ...inputStyle, minWidth: '180px' }}
            />
            {pacienteFiltro && (
              <span
                style={{
                  position: 'absolute',
                  top: '24px',
                  left: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#0e848d',
                }}
              >
                {pacienteFiltro.nombre}
              </span>
            )}
            {!pacienteFiltro && resultadosPaciente.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  top: '48px',
                  left: 0,
                  zIndex: 20,
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(15,23,42,0.12)',
                  overflow: 'hidden',
                  width: '240px',
                }}
              >
                {resultadosPaciente.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => elegirPaciente(p)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '7px 10px',
                      fontSize: '12px',
                      backgroundColor: '#ffffff',
                      border: 'none',
                      borderBottom: '1px solid #eef2f5',
                      cursor: 'pointer',
                    }}
                  >
                    <strong>{p.nombre} {p.apellidos}</strong>
                    <span style={{ color: '#64748b' }}>
                      {' · '}{p.numHistoria || p.dni || ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </label>
          <label style={etiquetaCampo}>
            Texto libre
            <input
              type="text"
              placeholder="Buscar en el detalle…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPagina(1);
              }}
              style={{ ...inputStyle, minWidth: '160px' }}
            />
          </label>
        </div>
      </div>

      {/* Tira de actividad + paneles */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
        {(datos?.porDia || []).length > 0 && (
          <div style={{ ...tarjeta, flex: '1 1 320px', minWidth: '300px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
              Actividad de los últimos 14 días
            </div>
            <div style={{ color: '#64748b', fontSize: '10px', marginTop: '2px' }}>
              Barra azul: eventos del día · barra verde: accesos a fichas
            </div>
            <div
              style={{
                display: 'flex',
                gap: '4px',
                alignItems: 'flex-end',
                marginTop: '12px',
                height: '64px',
              }}
            >
              {datos?.porDia.map((d) => (
                <div
                  key={d.fecha}
                  title={`${formatearFecha(d.fecha)}: ${d.total} eventos (${d.fichas} a fichas)`}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                >
                  <BarraProporcion total={d.total} maximo={maximoDia} color="#93c5fd" />
                  <BarraProporcion total={d.fichas} maximo={maximoDia} color="#34d399" />
                  <span style={{ fontSize: '8px', color: '#94a3b8', marginTop: '2px' }}>
                    {d.fecha.slice(8, 10)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {(datos?.topUsuarios || []).length > 0 && (
          <div style={{ ...tarjeta, flex: '1 1 260px', minWidth: '250px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Quién accede más</div>
            <div style={{ color: '#64748b', fontSize: '10px', marginTop: '2px' }}>
              Eventos totales y accesos a fichas de pacientes
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
              {datos?.topUsuarios.map((u) => (
                <button
                  key={u.usuarioId || 'sin-usuario'}
                  type="button"
                  onClick={() => {
                    setUsuarioId(u.usuarioId);
                    setPagina(1);
                  }}
                  title="Filtrar por este usuario"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '6px 10px',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {u.nombre}
                    </div>
                    <div
                      style={{
                        height: '6px',
                        borderRadius: '3px',
                        backgroundColor: '#e2e8f0',
                        marginTop: '3px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.round((u.total / maximoUsuario) * 100)}%`,
                          height: '100%',
                          backgroundColor: '#0e848d',
                        }}
                      />
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>{u.total}</div>
                    <div style={{ fontSize: '9px', color: '#0f766e' }}>{u.fichas} fichas</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {(datos?.topPacientes || []).length > 0 && (
          <div style={{ ...tarjeta, flex: '1 1 260px', minWidth: '250px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
              Pacientes con más accesos
            </div>
            <div style={{ color: '#64748b', fontSize: '10px', marginTop: '2px' }}>
              Pincha un paciente para ver su rastro de acceso
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
              {datos?.topPacientes.map((p) => (
                <button
                  key={p.pacienteId}
                  type="button"
                  onClick={() => {
                    setPacienteFiltro({ id: p.pacienteId, nombre: p.nombre });
                    setBusquedaPaciente('');
                    setPagina(1);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '6px 10px',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {p.nombre}
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#64748b' }}>
                      {p.usuariosDistintos} usuario(s) ·{' '}
                      {p.ultimoAcceso ? `últ. ${formatearFecha(p.ultimoAcceso)}` : 'sin fecha'}
                    </div>
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', flexShrink: 0 }}>
                    {p.total}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Leyenda de categorías */}
      <div style={{ ...tarjeta, padding: '10px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Categorías:</span>
          {CATEGORIAS_AUDITABLES.map((c) => (
            <span
              key={c.clave}
              title={c.descripcion}
              style={{
                backgroundColor: c.fondo,
                color: c.texto,
                border: `1px solid ${c.borde}`,
                borderRadius: '6px',
                padding: '2px 8px',
                fontSize: '10.5px',
                fontWeight: 700,
              }}
            >
              {c.etiqueta}
            </span>
          ))}
        </div>
      </div>

      {/* Tabla de eventos */}
      <div style={tarjeta}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'baseline',
            marginBottom: '10px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>Registro de eventos</div>
          <div style={{ fontSize: '11px', color: '#64748b' }}>
            {datos ? `${datos.total.toLocaleString('es-ES')} eventos` : ''} · página{' '}
            {datos?.pagina ?? 1} de {datos?.paginas ?? 1} · máx. {datos?.porPagina ?? 50} por página
          </div>
        </div>

        {cargando && !datos && <div style={{ fontSize: '12px', color: '#64748b' }}>Cargando…</div>}

        {datos && datos.eventos.length === 0 && (
          <div
            style={{
              padding: '18px',
              textAlign: 'center',
              fontSize: '12px',
              color: '#64748b',
              backgroundColor: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '8px',
            }}
          >
            No hay eventos que coincidan con los filtros.
          </div>
        )}

        {datos && datos.eventos.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '11.5px',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0' }}>
                  {['Fecha / hora', 'Usuario', 'Acción', 'Sujeto', 'Detalle'].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: 'left',
                        padding: '6px 8px',
                        fontSize: '10px',
                        fontWeight: 800,
                        letterSpacing: '0.6px',
                        color: '#64748b',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datos.eventos.map((e) => (
                  <tr
                    key={e.id}
                    style={{ borderBottom: '1px solid #eef2f5' }}
                    title={e.detalle}
                  >
                    <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', color: '#334155' }}>
                      {formatearFechaHora(e.fecha)}
                    </td>
                    <td style={{ padding: '6px 8px', fontWeight: 600, color: '#0f172a' }}>
                      {e.usuario}
                    </td>
                    <td style={{ padding: '6px 8px' }}>
                      <BadgeAccion accion={e.accion} categoria={e.categoria} />
                    </td>
                    <td style={{ padding: '6px 8px', color: '#334155' }}>
                      {e.entidad === 'Paciente' ? (
                        <strong>{e.sujeto || '(paciente eliminado)'}</strong>
                      ) : (
                        e.sujeto ? `${e.entidad} · ${e.sujeto}` : e.entidad
                      )}
                    </td>
                    <td
                      style={{
                        padding: '6px 8px',
                        color: '#64748b',
                        maxWidth: '340px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {e.detalle || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Paginación */}
        {datos && datos.paginas > 1 && (
          <div
            style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center',
              justifyContent: 'flex-end',
              marginTop: '10px',
            }}
          >
            <button
              type="button"
              disabled={datos.pagina <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              style={{
                padding: '5px 12px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#09636a',
                backgroundColor: '#eef7f9',
                border: '1px solid #bddbe2',
                borderRadius: '6px',
                cursor: datos.pagina <= 1 ? 'default' : 'pointer',
                opacity: datos.pagina <= 1 ? 0.4 : 1,
              }}
            >
              ← Anterior
            </button>
            <span style={{ fontSize: '11px', color: '#64748b' }}>
              Página {datos.pagina} de {datos.paginas}
            </span>
            <button
              type="button"
              disabled={datos.pagina >= datos.paginas}
              onClick={() => setPagina((p) => p + 1)}
              style={{
                padding: '5px 12px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#09636a',
                backgroundColor: '#eef7f9',
                border: '1px solid #bddbe2',
                borderRadius: '6px',
                cursor: datos.pagina >= datos.paginas ? 'default' : 'pointer',
                opacity: datos.pagina >= datos.paginas ? 0.4 : 1,
              }}
            >
              Siguiente →
            </button>
          </div>
        )}

        <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '10px' }}>
          Todo acceso a este registro (consultas y exportaciones CSV) queda reflejado en el propio
          registro con las acciones «Consulta del registro de auditoría» y «Exportación CSV».
        </div>
      </div>
    </div>
  );
}

export default SeccionAuditoriaGestor;
