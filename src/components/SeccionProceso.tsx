'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * SECCIÓN PROCESO — el tratamiento de un paciente como lista de pasos
 * (normalmente prestaciones del CATÁLOGO): PENDIENTE → EN_CURSO →
 * REALIZADO. Al marcar REALIZADO se descuentan del INVENTARIO los
 * materiales de la prestación. Cuando todos los pasos están hechos, el
 * proceso pasa a FINALIZADO solo.
 */

interface ItemProcesoUI {
  id: string;
  orden: number;
  prestacionNombre: string;
  prestacionCodigo: string | null;
  piezaDental: number | null;
  precioUnitario: number;
  estado: string;
  fechaRealizacion: string | null;
  notas: string | null;
}

interface ProcesoUI {
  id: string;
  codigo: string;
  titulo: string;
  estado: string;
  paciente: { id: string; nombre: string; apellidos: string; numHistoria?: string | null };
  profesional: { id: string; nombre: string; apellidos: string } | null;
  presupuesto: { id: string; codigo: string } | null;
  notas: string | null;
  createdAt: string;
  progreso: { total: number; realizados: number; pendientes: number; porcentaje: number };
  items: ItemProcesoUI[];
  totalEstimado: number;
}

interface PacienteOpcion {
  id: string;
  nombre: string;
  apellidos: string;
  numHistoria?: string | null;
}

interface PrestacionOpcion {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  precio: number;
  duracionMinutos: number;
  sesionesEstimadas: number;
}

interface UsuarioOpcion {
  id: string;
  nombre: string;
  rol: string;
  activo: boolean;
}

interface ItemFormulario {
  prestacionCatalogoId: string | null;
  nombre: string;
  piezaDental: string;
  precioUnitario: string;
}

const tarjeta: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #d6e3e7',
  borderRadius: '12px',
  padding: '16px',
};

const inputStyle: React.CSSProperties = {
  padding: '7px 8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '12px',
  width: '100%',
};

const etiquetaCampo: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  fontSize: '11px',
  color: '#475569',
  fontWeight: 600,
};

const botonPrimario: React.CSSProperties = {
  height: '34px',
  padding: '0 14px',
  borderRadius: '8px',
  border: '1px solid #09636a',
  backgroundColor: '#0e848d',
  color: '#ffffff',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
};

const botonSuave: React.CSSProperties = {
  height: '28px',
  padding: '0 10px',
  borderRadius: '6px',
  border: '1px solid #b6cbd1',
  backgroundColor: '#eef7f9',
  color: '#09636a',
  fontSize: '11px',
  fontWeight: 600,
  cursor: 'pointer',
};

const COLOR_ESTADO_PROCESO: Record<string, { fondo: string; texto: string; borde: string }> = {
  ACTIVO: { fondo: '#eff6ff', texto: '#1e40af', borde: '#bfdbfe' },
  PAUSADO: { fondo: '#fef3c7', texto: '#92400e', borde: '#fde68a' },
  FINALIZADO: { fondo: '#f0fdf4', texto: '#166534', borde: '#bbf7d0' },
  CANCELADO: { fondo: '#fef2f2', texto: '#991b1b', borde: '#fecaca' },
};

const COLOR_ESTADO_ITEM: Record<string, { fondo: string; texto: string; borde: string }> = {
  PENDIENTE: { fondo: '#f1f5f9', texto: '#475569', borde: '#cbd5e1' },
  EN_CURSO: { fondo: '#eff6ff', texto: '#1e40af', borde: '#bfdbfe' },
  REALIZADO: { fondo: '#f0fdf4', texto: '#166534', borde: '#bbf7d0' },
};

function formatearEuros(valor: number): string {
  return `${valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function formatearFecha(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function SeccionProceso() {
  const [procesos, setProcesos] = useState<ProcesoUI[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error' | 'aviso'; texto: string } | null>(null);
  const [filtroEstado, setFiltroEstado] = useState('ALL');

  const [pacientes, setPacientes] = useState<PacienteOpcion[]>([]);
  const [catalogo, setCatalogo] = useState<PrestacionOpcion[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioOpcion[]>([]);
  const [procesoExpandido, setProcesoExpandido] = useState<string | null>(null);

  // Formulario nuevo proceso
  const [formVisible, setFormVisible] = useState(false);
  const [pacienteId, setPacienteId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [profesionalId, setProfesionalId] = useState('');
  const [notas, setNotas] = useState('');
  const [items, setItems] = useState<ItemFormulario[]>([]);
  const [prestacionElegida, setPrestacionElegida] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargarProcesos = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filtroEstado !== 'ALL') params.set('estado', filtroEstado);
      const res = await fetch(`/api/proceso?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.ok) {
        setProcesos(data.procesos);
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudieron cargar los procesos.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al cargar los procesos.' });
    } finally {
      setCargando(false);
    }
  }, [filtroEstado]);

  useEffect(() => {
    cargarProcesos();
  }, [cargarProcesos]);

  useEffect(() => {
    (async () => {
      try {
        const resP = await fetch('/api/pacientes', { cache: 'no-store' });
        const dataP = await resP.json();
        if (dataP.ok && Array.isArray(dataP.pacientes)) {
          setPacientes(dataP.pacientes);
        }
      } catch {
        /* sin pacientes */
      }
      try {
        const resC = await fetch('/api/catalogo?activos=1', { cache: 'no-store' });
        const dataC = await resC.json();
        if (dataC.ok && Array.isArray(dataC.prestaciones)) {
          setCatalogo(dataC.prestaciones);
        }
      } catch {
        /* sin catálogo */
      }
      try {
        // Solo el GESTOR puede listar usuarios; si falla, el formulario
        // funciona igualmente sin responsable asignado.
        const resU = await fetch('/api/usuarios', { cache: 'no-store' });
        const dataU = await resU.json();
        if (dataU.ok && Array.isArray(dataU.usuarios)) {
          setUsuarios(dataU.usuarios.filter((u: UsuarioOpcion) => u.activo));
        }
      } catch {
        /* sin usuarios */
      }
    })();
  }, []);

  const resumen = useMemo(() => {
    const activos = procesos.filter((p) => p.estado === 'ACTIVO');
    return {
      procesos: procesos.length,
      activos: activos.length,
      pasosPendientes: procesos.reduce((acc, p) => acc + p.progreso.pendientes, 0),
      finalizados: procesos.filter((p) => p.estado === 'FINALIZADO').length,
    };
  }, [procesos]);

  function anadirDelCatalogo() {
    const prestacion = catalogo.find((p) => p.id === prestacionElegida);
    if (!prestacion) return;
    setItems((prev) => [
      ...prev,
      {
        prestacionCatalogoId: prestacion.id,
        nombre: prestacion.nombre,
        piezaDental: '',
        precioUnitario: String(prestacion.precio),
      },
    ]);
    setPrestacionElegida('');
  }

  function anadirLibre() {
    setItems((prev) => [
      ...prev,
      { prestacionCatalogoId: null, nombre: '', piezaDental: '', precioUnitario: '0' },
    ]);
  }

  function editarItem(indice: number, cambios: Partial<ItemFormulario>) {
    setItems((prev) => prev.map((it, i) => (i === indice ? { ...it, ...cambios } : it)));
  }

  async function crearProceso(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) {
      setAviso({ tipo: 'error', texto: 'Añade al menos una prestación al proceso.' });
      return;
    }
    if (items.some((it) => !it.prestacionCatalogoId && !it.nombre.trim())) {
      setAviso({ tipo: 'error', texto: 'Todas las prestaciones libres necesitan nombre.' });
      return;
    }
    setGuardando(true);
    setAviso(null);
    try {
      const res = await fetch('/api/proceso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pacienteId,
          titulo,
          profesionalId: profesionalId || null,
          notas,
          items: items.map((it) => ({
            prestacionCatalogoId: it.prestacionCatalogoId,
            nombre: it.nombre || undefined,
            piezaDental: it.piezaDental ? Number(it.piezaDental) : null,
            precioUnitario: Number(it.precioUnitario) || 0,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: `Proceso ${data.proceso.codigo} creado para «${titulo}». Ve avanzando sus pasos desde la lista.`,
        });
        setFormVisible(false);
        setItems([]);
        setTitulo('');
        setNotas('');
        setPrestacionElegida('');
        await cargarProcesos();
        setProcesoExpandido(data.proceso.id);
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo crear el proceso.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al crear el proceso.' });
    } finally {
      setGuardando(false);
    }
  }

  async function moverItem(item: ItemProcesoUI, proceso: ProcesoUI, nuevoEstado: string) {
    setAviso(null);
    try {
      const res = await fetch('/api/proceso', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'item', itemId: item.id, estado: nuevoEstado }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        const partes = [
          `${proceso.codigo} · ${item.prestacionNombre} → ${nuevoEstado}.`,
          ...(data.procesoFinalizado ? [`${proceso.codigo} FINALIZADO: todos los pasos hechos.`] : []),
          ...(Array.isArray(data.avisos) ? data.avisos : []),
        ];
        setAviso({ tipo: 'aviso', texto: partes.join(' ') });
        await cargarProcesos();
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo actualizar el paso.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al actualizar el paso.' });
    }
  }

  async function cambiarEstadoProceso(proceso: ProcesoUI, estado: string) {
    setAviso(null);
    const res = await fetch('/api/proceso', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: proceso.id, estado }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso({ tipo: 'ok', texto: `${proceso.codigo}: ${proceso.estado} → ${estado}.` });
      await cargarProcesos();
    } else {
      setAviso({ tipo: 'error', texto: data.error || 'No se pudo cambiar el estado.' });
    }
  }

  const colorAviso = (tipo: string) =>
    tipo === 'ok' ? { borde: '#86efac', fondo: '#f0fdf4', texto: '#166534' } : tipo === 'aviso' ? { borde: '#fde68a', fondo: '#fffbeb', texto: '#92400e' } : { borde: '#fca5a5', fondo: '#fef2f2', texto: '#991b1b' };

  const tarjetasResumen = [
    { etiqueta: 'Procesos', valor: String(resumen.procesos), detalle: 'todos los estados' },
    { etiqueta: 'Activos', valor: String(resumen.activos), detalle: 'en tratamiento ahora' },
    { etiqueta: 'Pasos pendientes', valor: String(resumen.pasosPendientes), detalle: 'prestaciones por realizar' },
    { etiqueta: 'Finalizados', valor: String(resumen.finalizados), detalle: 'tratamientos completos' },
  ];

  return (
    <main style={{ padding: '20px', maxWidth: '1280px', margin: '0 auto' }}>
      <header style={{ marginBottom: '16px' }}>
        <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 600, color: '#1f2937' }}>
          Proceso de tratamiento
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#6b7280', maxWidth: '820px' }}>
          El plan clínico de cada paciente como lista de pasos del catálogo: PENDIENTE → EN CURSO →
          REALIZADO. Al marcar un paso como realizado se descuentan del inventario los materiales de
          la prestación y, cuando están todos hechos, el proceso se finaliza solo.
        </p>
      </header>

      {aviso && (
        <div
          style={{
            ...tarjeta,
            borderColor: colorAviso(aviso.tipo).borde,
            backgroundColor: colorAviso(aviso.tipo).fondo,
            marginBottom: '12px',
            padding: '10px 14px',
            fontSize: '12.5px',
            color: colorAviso(aviso.tipo).texto,
            fontWeight: 600,
          }}
        >
          {aviso.texto}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '10px',
          marginBottom: '14px',
        }}
      >
        {tarjetasResumen.map((t) => (
          <div key={t.etiqueta} style={tarjeta}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {t.etiqueta}
            </div>
            <div style={{ fontSize: '21px', fontWeight: 600, color: '#0e848d', marginTop: '4px' }}>
              {t.valor}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>{t.detalle}</div>
          </div>
        ))}
      </div>

      {/* Barra de acciones */}
      <div
        style={{
          ...tarjeta,
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          alignItems: 'center',
          marginBottom: '14px',
          padding: '12px 16px',
        }}
      >
        <button
          type="button"
          style={botonPrimario}
          onClick={() => {
            setFormVisible((v) => !v);
            setAviso(null);
          }}
        >
          {formVisible ? 'Cerrar formulario' : '+ Nuevo proceso'}
        </button>
        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          style={{ ...inputStyle, width: '170px' }}
          aria-label="Filtrar por estado"
        >
          <option value="ALL">Todos los estados</option>
          {['ACTIVO', 'PAUSADO', 'FINALIZADO', 'CANCELADO'].map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      </div>

      {/* Formulario nuevo proceso */}
      {formVisible && (
        <form onSubmit={crearProceso} style={{ ...tarjeta, marginBottom: '14px', borderColor: '#0e848d', borderWidth: '2px' }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 600 }}>Nuevo proceso de tratamiento</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '10px',
              marginBottom: '12px',
            }}
          >
            <label style={etiquetaCampo}>
              Paciente *
              <select value={pacienteId} onChange={(e) => setPacienteId(e.target.value)} style={inputStyle} required>
                <option value="">— Elegir paciente —</option>
                {pacientes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} {p.apellidos}
                    {p.numHistoria ? ` (${p.numHistoria})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label style={etiquetaCampo}>
              Título del proceso *
              <input
                style={inputStyle}
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Rehabilitación boca, Brackets…"
              />
            </label>
            {usuarios.length > 0 && (
              <label style={etiquetaCampo}>
                Profesional responsable
                <select
                  value={profesionalId}
                  onChange={(e) => setProfesionalId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">— Sin asignar —</option>
                  {usuarios.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label style={{ ...etiquetaCampo, flex: '2 1 220px' }}>
              Notas
              <input
                style={inputStyle}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej. Fase 1: higiene y empastes"
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>PRESTACIONES</span>
            <select
              value={prestacionElegida}
              onChange={(e) => setPrestacionElegida(e.target.value)}
              style={{ ...inputStyle, width: '300px' }}
            >
              <option value="">Añadir prestación del catálogo…</option>
              {catalogo.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigo} · {p.nombre} — {formatearEuros(p.precio)}
                </option>
              ))}
            </select>
            <button type="button" style={botonSuave} onClick={anadirDelCatalogo} disabled={!prestacionElegida}>
              + Añadir del catálogo
            </button>
            <button type="button" style={botonSuave} onClick={anadirLibre}>
              + Paso libre
            </button>
          </div>

          {items.length === 0 && (
            <div style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 0 8px' }}>
              Añade los pasos del tratamiento: prestaciones del catálogo (precio y materiales
              automáticos) o pasos libres.
            </div>
          )}
          {items.map((it, indice) => (
            <div
              key={indice}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(180px, 3fr) 90px 110px 40px',
                gap: '8px',
                alignItems: 'center',
                marginBottom: '6px',
              }}
            >
              {it.prestacionCatalogoId ? (
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#1f2937' }}>
                  {it.nombre}{' '}
                  <span style={{ fontSize: '10.5px', color: '#0e848d', fontWeight: 700 }}>
                    {catalogo.find((c) => c.id === it.prestacionCatalogoId)?.codigo || ''}
                  </span>
                </div>
              ) : (
                <input
                  style={inputStyle}
                  value={it.nombre}
                  onChange={(e) => editarItem(indice, { nombre: e.target.value })}
                  placeholder="Nombre del paso"
                />
              )}
              <input
                style={inputStyle}
                type="number"
                min="11"
                max="48"
                value={it.piezaDental}
                onChange={(e) => editarItem(indice, { piezaDental: e.target.value })}
                placeholder="Pieza"
                title="Pieza dental (FDI, opcional)"
              />
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="0.01"
                value={it.precioUnitario}
                onChange={(e) => editarItem(indice, { precioUnitario: e.target.value })}
                placeholder="€"
                title="Precio unitario"
              />
              <button
                type="button"
                style={{ ...botonSuave, borderColor: '#fca5a5', color: '#b91c1c', backgroundColor: '#fef2f2' }}
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== indice))}
                title="Quitar paso"
              >
                ✕
              </button>
            </div>
          ))}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <button type="submit" style={botonPrimario} disabled={guardando || !pacienteId}>
              {guardando ? 'Creando…' : 'Crear proceso'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de procesos */}
      {cargando ? (
        <div style={tarjeta}>
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            Cargando procesos…
          </div>
        </div>
      ) : procesos.length === 0 ? (
        <div style={tarjeta}>
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            No hay procesos {filtroEstado !== 'ALL' ? 'en este estado' : 'todavía'}. Crea el primero
            con «+ Nuevo proceso».
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {procesos.map((p) => {
            const expandido = procesoExpandido === p.id;
            const bloqueado = p.estado === 'FINALIZADO' || p.estado === 'CANCELADO';
            return (
              <div key={p.id} style={{ ...tarjeta, borderColor: expandido ? '#0e848d' : '#d6e3e7', borderWidth: expandido ? '2px' : '1px' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, color: '#0e848d', fontSize: '13px' }}>{p.codigo}</span>
                    <span style={{ fontWeight: 600, fontSize: '14px', color: '#1f2937' }}>{p.titulo}</span>
                    <span style={{ color: '#6b7280', fontSize: '12px' }}>
                      {p.paciente.nombre} {p.paciente.apellidos}
                      {p.profesional ? ` · ${p.profesional.nombre}` : ''}
                      {p.presupuesto ? ` · de ${p.presupuesto.codigo}` : ''}
                    </span>
                    <span
                      style={{
                        backgroundColor: COLOR_ESTADO_PROCESO[p.estado]?.fondo,
                        color: COLOR_ESTADO_PROCESO[p.estado]?.texto,
                        border: `1px solid ${COLOR_ESTADO_PROCESO[p.estado]?.borde}`,
                        borderRadius: '999px',
                        padding: '2px 9px',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      {p.estado}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#475569', fontWeight: 700 }}>
                      {formatearEuros(p.totalEstimado)}
                    </span>
                    <button type="button" style={botonSuave} onClick={() => setProcesoExpandido(expandido ? null : p.id)}>
                      {expandido ? 'Ocultar pasos' : `Ver pasos (${p.progreso.total})`}
                    </button>
                  </div>
                </div>

                {/* Barra de progreso */}
                <div
                  style={{
                    marginTop: '10px',
                    height: '8px',
                    borderRadius: '999px',
                    backgroundColor: '#eef2f4',
                    overflow: 'hidden',
                  }}
                  title={`${p.progreso.realizados} de ${p.progreso.total} pasos realizados`}
                >
                  <div
                    style={{
                      width: `${p.progreso.porcentaje}%`,
                      height: '100%',
                      backgroundColor: p.progreso.porcentaje === 100 ? '#15803d' : '#0e848d',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                  {p.progreso.realizados}/{p.progreso.total} pasos realizados ({p.progreso.porcentaje}%) · creado el{' '}
                  {formatearFecha(p.createdAt)}
                  {p.notas ? ` · ${p.notas}` : ''}
                </div>

                {/* Pasos */}
                {expandido && (
                  <div style={{ marginTop: '12px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                          {['#', 'Prestación', 'Pieza', 'Precio', 'Estado', 'Realizada', 'Acciones'].map((h) => (
                            <th
                              key={h}
                              style={{
                                padding: '8px 10px',
                                fontSize: '10.5px',
                                fontWeight: 700,
                                color: '#64748b',
                                textTransform: 'uppercase',
                                borderBottom: '1px solid #d6e3e7',
                              }}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {p.items.map((item) => (
                          <tr key={item.id} style={{ borderBottom: '1px solid #eef2f4' }}>
                            <td style={{ padding: '8px 10px', color: '#94a3b8' }}>{item.orden}</td>
                            <td style={{ padding: '8px 10px', fontWeight: 600 }}>
                              {item.prestacionNombre}
                              {item.prestacionCodigo && (
                                <span style={{ fontSize: '10.5px', color: '#0e848d', marginLeft: '6px' }}>
                                  {item.prestacionCodigo}
                                </span>
                              )}
                              {item.notas && (
                                <div style={{ fontSize: '11px', color: '#94a3b8' }}>{item.notas}</div>
                              )}
                            </td>
                            <td style={{ padding: '8px 10px', color: '#475569' }}>
                              {item.piezaDental || '—'}
                            </td>
                            <td style={{ padding: '8px 10px' }}>{formatearEuros(item.precioUnitario)}</td>
                            <td style={{ padding: '8px 10px' }}>
                              <span
                                style={{
                                  backgroundColor: COLOR_ESTADO_ITEM[item.estado]?.fondo,
                                  color: COLOR_ESTADO_ITEM[item.estado]?.texto,
                                  border: `1px solid ${COLOR_ESTADO_ITEM[item.estado]?.borde}`,
                                  borderRadius: '999px',
                                  padding: '2px 9px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.estado}
                              </span>
                            </td>
                            <td style={{ padding: '8px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                              {formatearFecha(item.fechaRealizacion)}
                            </td>
                            <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                              {!bloqueado && item.estado === 'PENDIENTE' && (
                                <button
                                  type="button"
                                  style={{ ...botonSuave, borderColor: '#bfdbfe', color: '#1e40af', backgroundColor: '#eff6ff' }}
                                  onClick={() => moverItem(item, p, 'EN_CURSO')}
                                >
                                  Empezar
                                </button>
                              )}{' '}
                              {!bloqueado && item.estado !== 'REALIZADO' && (
                                <button
                                  type="button"
                                  style={{ ...botonSuave, borderColor: '#bbf7d0', color: '#166534', backgroundColor: '#f0fdf4' }}
                                  onClick={() => moverItem(item, p, 'REALIZADO')}
                                  title="Marca como realizada: descuenta materiales del inventario"
                                >
                                  Realizada
                                </button>
                              )}
                              {!bloqueado && item.estado === 'EN_CURSO' && (
                                <button
                                  type="button"
                                  style={botonSuave}
                                  onClick={() => moverItem(item, p, 'PENDIENTE')}
                                  title="Volver a pendiente"
                                >
                                  ↩
                                </button>
                              )}
                              {bloqueado && <span style={{ fontSize: '11px', color: '#cbd5e1' }}>—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Acciones del proceso */}
                    <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                      {p.estado === 'ACTIVO' && (
                        <>
                          <button type="button" style={botonSuave} onClick={() => cambiarEstadoProceso(p, 'PAUSADO')}>
                            Pausar
                          </button>
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#bbf7d0', color: '#166534', backgroundColor: '#f0fdf4' }}
                            onClick={() => cambiarEstadoProceso(p, 'FINALIZADO')}
                          >
                            Finalizar
                          </button>
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#fecaca', color: '#991b1b', backgroundColor: '#fef2f2' }}
                            onClick={() => cambiarEstadoProceso(p, 'CANCELADO')}
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                      {p.estado === 'PAUSADO' && (
                        <button type="button" style={botonSuave} onClick={() => cambiarEstadoProceso(p, 'ACTIVO')}>
                          Reanudar
                        </button>
                      )}
                      {(p.estado === 'FINALIZADO' || p.estado === 'CANCELADO') && (
                        <button type="button" style={botonSuave} onClick={() => cambiarEstadoProceso(p, 'ACTIVO')}>
                          Reabrir
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
