'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * SECCIÓN CATÁLOGO — todo lo que se hace en la clínica (empastes,
 * cirugías, endodoncia…), al detalle: precio, coste de materiales,
 * duración, sesiones y los materiales que consume del inventario.
 * De aquí se alimentan presupuestos, procesos de tratamiento,
 * facturación e inventario.
 */

interface MaterialUI {
  itemStockId: string | null;
  nombre: string;
  cantidad: number;
  unidad: string;
}

interface PrestacionUI {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  descripcion: string | null;
  precio: number;
  costeMateriales: number;
  duracionMinutos: number;
  sesionesEstimadas: number;
  requiereLab: boolean;
  materiales: MaterialUI[];
  notasInternas: string | null;
  activo: boolean;
}

interface ItemStockLigero {
  id: string;
  referencia: string;
  nombre: string;
  unidad: string;
}

const CATEGORIAS = [
  'Empastes',
  'Higiene',
  'Cirugía',
  'Endodoncia',
  'Prótesis',
  'Implantes',
  'Ortodoncia',
  'Estética',
  'Radiología',
  'Urgencias',
  'Otros',
];

const COLOR_CATEGORIA: Record<string, string> = {
  Empastes: '#b45309',
  Higiene: '#0e848d',
  'Cirugía': '#b91c1c',
  Endodoncia: '#7c3aed',
  'Prótesis': '#0369a1',
  Implantes: '#15803d',
  Ortodoncia: '#be185d',
  'Estética': '#a16207',
  'Radiología': '#475569',
  Urgencias: '#dc2626',
  Otros: '#6b7280',
};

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

function formatearEuros(valor: number): string {
  return `${valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

interface FormularioPrestacion {
  id: string | null;
  codigo: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  precio: string;
  costeMateriales: string;
  duracionMinutos: string;
  sesionesEstimadas: string;
  requiereLab: boolean;
  notasInternas: string;
  materiales: MaterialUI[];
}

const FORM_VACIO: FormularioPrestacion = {
  id: null,
  codigo: '',
  nombre: '',
  categoria: 'Empastes',
  descripcion: '',
  precio: '',
  costeMateriales: '0',
  duracionMinutos: '30',
  sesionesEstimadas: '1',
  requiereLab: false,
  notasInternas: '',
  materiales: [],
};

export default function SeccionCatalogo() {
  const [prestaciones, setPrestaciones] = useState<PrestacionUI[]>([]);
  const [itemsInventario, setItemsInventario] = useState<ItemStockLigero[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [filtroCategoria, setFiltroCategoria] = useState('ALL');
  const [busqueda, setBusqueda] = useState('');
  const [verInactivas, setVerInactivas] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Tratamiento pendiente de eliminar (pregunta de seguridad previa).
  const [eliminando, setEliminando] = useState<PrestacionUI | null>(null);
  const [borrando, setBorrando] = useState(false);

  const [formulario, setFormulario] = useState<FormularioPrestacion | null>(null);

  const cargarCatalogo = useCallback(async () => {
    const params = new URLSearchParams();
    if (!verInactivas) params.set('activos', '1');
    if (filtroCategoria !== 'ALL') params.set('categoria', filtroCategoria);
    try {
      const res = await fetch(`/api/catalogo?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.ok) {
        setPrestaciones(data.prestaciones);
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo cargar el catálogo.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al cargar el catálogo.' });
    } finally {
      setCargando(false);
    }
  }, [filtroCategoria, verInactivas]);

  const cargarInventario = useCallback(async () => {
    try {
      const res = await fetch('/api/inventario', { cache: 'no-store' });
      const data = await res.json();
      if (data.ok && Array.isArray(data.items)) {
        setItemsInventario(
          data.items.map((i: { id: string; referencia: string; nombre: string; unidad: string }) => ({
            id: i.id,
            referencia: i.referencia,
            nombre: i.nombre,
            unidad: i.unidad,
          }))
        );
      }
    } catch {
      // Sin permiso de inventario: el editor de materiales seguirá
      // funcionando con nombres libres.
    }
  }, []);

  useEffect(() => {
    cargarCatalogo();
  }, [cargarCatalogo]);

  useEffect(() => {
    cargarInventario();
  }, [cargarInventario]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return prestaciones;
    return prestaciones.filter(
      (p) =>
        p.nombre.toLowerCase().includes(texto) ||
        p.codigo.toLowerCase().includes(texto) ||
        (p.descripcion || '').toLowerCase().includes(texto)
    );
  }, [prestaciones, busqueda]);

  const resumen = useMemo(() => {
    const activas = prestaciones.filter((p) => p.activo);
    const precios = activas.map((p) => p.precio);
    const precioMedio =
      precios.length === 0 ? 0 : precios.reduce((a, b) => a + b, 0) / precios.length;
    const categorias = new Set(activas.map((p) => p.categoria));
    return {
      total: prestaciones.length,
      activas: activas.length,
      precioMedio,
      categorias: categorias.size,
    };
  }, [prestaciones]);

  function abrirNueva() {
    setFormulario({ ...FORM_VACIO });
    setAviso(null);
  }

  function abrirEdicion(p: PrestacionUI) {
    setFormulario({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      categoria: p.categoria,
      descripcion: p.descripcion || '',
      precio: String(p.precio),
      costeMateriales: String(p.costeMateriales),
      duracionMinutos: String(p.duracionMinutos),
      sesionesEstimadas: String(p.sesionesEstimadas),
      requiereLab: p.requiereLab,
      notasInternas: p.notasInternas || '',
      materiales: Array.isArray(p.materiales) ? p.materiales : [],
    });
    setAviso(null);
  }

  async function guardarPrestacion(e: React.FormEvent) {
    e.preventDefault();
    if (!formulario) return;
    setGuardando(true);
    setAviso(null);
    try {
      const cuerpo = {
        id: formulario.id || undefined,
        codigo: formulario.codigo.trim() || undefined,
        nombre: formulario.nombre,
        categoria: formulario.categoria,
        descripcion: formulario.descripcion,
        precio: Number(formulario.precio),
        costeMateriales: Number(formulario.costeMateriales) || 0,
        duracionMinutos: Number(formulario.duracionMinutos) || 30,
        sesionesEstimadas: Number(formulario.sesionesEstimadas) || 1,
        requiereLab: formulario.requiereLab,
        notasInternas: formulario.notasInternas,
        materiales: formulario.materiales,
      };
      const res = await fetch('/api/catalogo', {
        method: formulario.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: formulario.id
            ? `Prestación «${formulario.nombre}» actualizada.`
            : `Prestación «${formulario.nombre}» añadida al catálogo (${data.prestacion.codigo}).`,
        });
        setFormulario(null);
        await cargarCatalogo();
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo guardar la prestación.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al guardar.' });
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActiva(p: PrestacionUI) {
    setAviso(null);
    const res = await fetch('/api/catalogo', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, activo: !p.activo }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso({
        tipo: 'ok',
        texto: `${p.codigo} ${p.activo ? 'desactivada' : 'reactivada'}.`,
      });
      await cargarCatalogo();
    } else {
      setAviso({ tipo: 'error', texto: data.error || 'No se pudo cambiar el estado.' });
    }
  }

  // Eliminar de verdad (la X ✕ de la fila pide confirmación primero).
  async function confirmarEliminar() {
    if (!eliminando) return;
    setBorrando(true);
    try {
      const res = await fetch(`/api/catalogo?id=${encodeURIComponent(eliminando.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: `«${eliminando.nombre}» (${eliminando.codigo}) eliminado del catálogo.`,
        });
        setEliminando(null);
        await cargarCatalogo();
      } else {
        setAviso({
          tipo: 'error',
          texto: data.error || 'No se pudo eliminar el tratamiento.',
        });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al eliminar.' });
    } finally {
      setBorrando(false);
    }
  }

  // ---- Editor de materiales ----
  function anadirMaterial() {
    if (!formulario) return;
    setFormulario({
      ...formulario,
      materiales: [
        ...formulario.materiales,
        { itemStockId: null, nombre: '', cantidad: 1, unidad: 'ud' },
      ],
    });
  }

  function editarMaterial(indice: number, cambios: Partial<MaterialUI>) {
    if (!formulario) return;
    const materiales = formulario.materiales.map((m, i) =>
      i === indice ? { ...m, ...cambios } : m
    );
    setFormulario({ ...formulario, materiales });
  }

  function quitarMaterial(indice: number) {
    if (!formulario) return;
    setFormulario({
      ...formulario,
      materiales: formulario.materiales.filter((_, i) => i !== indice),
    });
  }

  const tarjetasResumen = [
    { etiqueta: 'Prestaciones activas', valor: String(resumen.activas), detalle: `${resumen.total} en total` },
    { etiqueta: 'Precio medio', valor: formatearEuros(resumen.precioMedio), detalle: 'prestaciones activas' },
    { etiqueta: 'Categorías en uso', valor: String(resumen.categorias), detalle: `de ${CATEGORIAS.length} posibles` },
    {
      etiqueta: 'Con materiales enlazados',
      valor: String(prestaciones.filter((p) => p.materiales.some((m) => m.itemStockId)).length),
      detalle: 'descuentan stock al realizarse',
    },
  ];

  return (
    <main style={{ padding: '20px', maxWidth: '1280px', margin: '0 auto' }}>
      <header style={{ marginBottom: '16px' }}>
        <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 600, color: '#1f2937' }}>
          Catálogo de tratamientos
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#6b7280', maxWidth: '820px' }}>
          Todo lo que se hace en la clínica, al detalle: precio, coste de materiales, duración y
          sesiones. Los presupuestos, los procesos de tratamiento y la facturación se alimentan de
          aquí; y al realizar una prestación, su inventario de materiales se descuenta solo.
        </p>
      </header>

      {aviso && (
        <div
          style={{
            ...tarjeta,
            borderColor: aviso.tipo === 'ok' ? '#86efac' : '#fca5a5',
            backgroundColor: aviso.tipo === 'ok' ? '#f0fdf4' : '#fef2f2',
            marginBottom: '12px',
            padding: '10px 14px',
            fontSize: '12.5px',
            color: aviso.tipo === 'ok' ? '#166534' : '#991b1b',
            fontWeight: 600,
          }}
        >
          {aviso.texto}
        </div>
      )}

      {/* Resumen */}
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
        <button type="button" style={botonPrimario} onClick={abrirNueva}>
          + Nueva prestación
        </button>
        <select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          style={{ ...inputStyle, width: '180px' }}
          aria-label="Filtrar por categoría"
        >
          <option value="ALL">Todas las categorías</option>
          {CATEGORIAS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Buscar por nombre o código…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          style={{ ...inputStyle, width: '240px' }}
        />
        <label
          style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'flex', gap: '6px', alignItems: 'center' }}
        >
          <input
            type="checkbox"
            checked={verInactivas}
            onChange={(e) => setVerInactivas(e.target.checked)}
          />
          Ver desactivadas
        </label>
      </div>

      {/* Formulario nueva / edición */}
      {formulario && (
        <form
          onSubmit={guardarPrestacion}
          style={{ ...tarjeta, marginBottom: '14px', borderColor: '#0e848d', borderWidth: '2px' }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1f2937' }}>
              {formulario.id ? `Editar ${formulario.codigo}` : 'Nueva prestación del catálogo'}
            </h2>
            <button type="button" style={botonSuave} onClick={() => setFormulario(null)}>
              Cancelar
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
            }}
          >
            <label style={etiquetaCampo}>
              Nombre del tratamiento *
              <input
                style={inputStyle}
                required
                value={formulario.nombre}
                onChange={(e) => setFormulario({ ...formulario, nombre: e.target.value })}
                placeholder="Ej. Empaste composite resina"
              />
            </label>
            <label style={etiquetaCampo}>
              Categoría
              <select
                style={inputStyle}
                value={formulario.categoria}
                onChange={(e) => setFormulario({ ...formulario, categoria: e.target.value })}
              >
                {CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label style={etiquetaCampo}>
              Precio para el paciente (€) *
              <input
                style={inputStyle}
                required
                type="number"
                min="0"
                step="0.01"
                value={formulario.precio}
                onChange={(e) => setFormulario({ ...formulario, precio: e.target.value })}
                placeholder="Ej. 75"
              />
            </label>
            <label style={etiquetaCampo}>
              Coste interno materiales (€)
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="0.01"
                value={formulario.costeMateriales}
                onChange={(e) => setFormulario({ ...formulario, costeMateriales: e.target.value })}
              />
            </label>
            <label style={etiquetaCampo}>
              Duración por sesión (min)
              <input
                style={inputStyle}
                type="number"
                min="5"
                step="5"
                value={formulario.duracionMinutos}
                onChange={(e) => setFormulario({ ...formulario, duracionMinutos: e.target.value })}
              />
            </label>
            <label style={etiquetaCampo}>
              Sesiones estimadas
              <input
                style={inputStyle}
                type="number"
                min="1"
                step="1"
                value={formulario.sesionesEstimadas}
                onChange={(e) => setFormulario({ ...formulario, sesionesEstimadas: e.target.value })}
              />
            </label>
            {!formulario.id && (
              <label style={etiquetaCampo}>
                Código (vacío = automático)
                <input
                  style={inputStyle}
                  value={formulario.codigo}
                  onChange={(e) => setFormulario({ ...formulario, codigo: e.target.value })}
                  placeholder="CAT-0001"
                />
              </label>
            )}
            <label
              style={{
                ...etiquetaCampo,
                justifyContent: 'flex-end',
                flexDirection: 'row',
                alignItems: 'center',
                gap: '8px',
                paddingBottom: '6px',
              }}
            >
              <input
                type="checkbox"
                checked={formulario.requiereLab}
                onChange={(e) => setFormulario({ ...formulario, requiereLab: e.target.checked })}
              />
              Requiere laboratorio
            </label>
          </div>

          <label style={{ ...etiquetaCampo, marginTop: '10px' }}>
            Descripción (lo que se explica al paciente)
            <textarea
              style={{ ...inputStyle, minHeight: '52px' }}
              value={formulario.descripcion}
              onChange={(e) => setFormulario({ ...formulario, descripcion: e.target.value })}
              placeholder="Ej. Reconstrucción de la pieza con resina compuesta fotopolimerizable…"
            />
          </label>

          <label style={{ ...etiquetaCampo, marginTop: '10px' }}>
            Notas internas
            <textarea
              style={{ ...inputStyle, minHeight: '44px' }}
              value={formulario.notasInternas}
              onChange={(e) => setFormulario({ ...formulario, notasInternas: e.target.value })}
              placeholder="Avisos para el equipo (no se muestran al paciente)"
            />
          </label>

          {/* Materiales */}
          <div style={{ marginTop: '14px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                MATERIALES QUE CONSUME (se descuentan del inventario al realizar la prestación)
              </span>
              <button type="button" style={botonSuave} onClick={anadirMaterial}>
                + Añadir material
              </button>
            </div>
            {formulario.materiales.length === 0 && (
              <div style={{ fontSize: '11.5px', color: '#94a3b8', padding: '6px 0' }}>
                Sin materiales enlazados. Añádelos si quieres que el stock baje solo al marcar la
                prestación como realizada en un proceso.
              </div>
            )}
            {formulario.materiales.map((m, indice) => (
              <div
                key={indice}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(200px, 2fr) 90px 110px 40px',
                  gap: '8px',
                  alignItems: 'center',
                  marginBottom: '6px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {itemsInventario.length > 0 && (
                    <select
                      style={inputStyle}
                      value={m.itemStockId || ''}
                      onChange={(e) => {
                        const id = e.target.value || null;
                        const item = itemsInventario.find((i) => i.id === id);
                        editarMaterial(indice, {
                          itemStockId: id,
                          nombre: item ? item.nombre : '',
                          unidad: item ? item.unidad : 'ud',
                        });
                      }}
                    >
                      <option value="">— Material libre (sin inventario) —</option>
                      {itemsInventario.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre} ({i.referencia})
                        </option>
                      ))}
                    </select>
                  )}
                  {!m.itemStockId && (
                    <input
                      style={inputStyle}
                      value={m.nombre}
                      onChange={(e) => editarMaterial(indice, { nombre: e.target.value, itemStockId: null })}
                      placeholder="Nombre del material (p. ej. Guantes de nitrilo)"
                    />
                  )}
                </div>
                <input
                  style={inputStyle}
                  type="number"
                  min="1"
                  step="1"
                  value={m.cantidad}
                  onChange={(e) => editarMaterial(indice, { cantidad: Number(e.target.value) })}
                  title="Cantidad que se consume"
                />
                <input
                  style={inputStyle}
                  value={m.unidad}
                  onChange={(e) => editarMaterial(indice, { unidad: e.target.value })}
                  placeholder="ud / ml / g"
                />
                <button
                  type="button"
                  style={{ ...botonSuave, borderColor: '#fca5a5', color: '#b91c1c', backgroundColor: '#fef2f2' }}
                  onClick={() => quitarMaterial(indice)}
                  title="Quitar material"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '14px' }}>
            <button type="submit" style={botonPrimario} disabled={guardando}>
              {guardando ? 'Guardando…' : formulario.id ? 'Guardar cambios' : 'Añadir al catálogo'}
            </button>
          </div>
        </form>
      )}

      {/* Tabla de prestaciones */}
      <div style={tarjeta}>
        {cargando ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            Cargando catálogo…
          </div>
        ) : filtradas.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            No hay prestaciones {filtroCategoria !== 'ALL' ? 'en esta categoría ' : ''}
            con esos criterios. Crea la primera con «+ Nueva prestación».
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                  {['Código', 'Tratamiento', 'Categoría', 'Precio', 'Coste mat.', 'Duración', 'Sesiones', 'Materiales', 'Estado', ''].map(
                    (h) => (
                      <th
                        key={h}
                        style={{
                          padding: '9px 10px',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          color: '#64748b',
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          borderBottom: '1px solid #d6e3e7',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {filtradas.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #eef2f4' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0e848d', whiteSpace: 'nowrap' }}>
                      {p.codigo}
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <div style={{ fontWeight: 600, color: '#1f2937' }}>
                        {p.nombre}{' '}
                        {p.requiereLab && (
                          <span
                            title="Requiere trabajo de laboratorio"
                            style={{
                              backgroundColor: '#fef3c7',
                              color: '#92400e',
                              border: '1px solid #fde68a',
                              borderRadius: '4px',
                              padding: '1px 5px',
                              fontSize: '10px',
                              fontWeight: 700,
                            }}
                          >
                            LAB
                          </span>
                        )}
                      </div>
                      {p.descripcion && (
                        <div style={{ fontSize: '11px', color: '#94a3b8', maxWidth: '340px' }}>
                          {p.descripcion.slice(0, 110)}
                          {p.descripcion.length > 110 ? '…' : ''}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <span
                        style={{
                          backgroundColor: `${COLOR_CATEGORIA[p.categoria] || '#6b7280'}18`,
                          color: COLOR_CATEGORIA[p.categoria] || '#6b7280',
                          border: `1px solid ${COLOR_CATEGORIA[p.categoria] || '#6b7280'}40`,
                          borderRadius: '999px',
                          padding: '2px 9px',
                          fontSize: '11px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {p.categoria}
                      </span>
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {formatearEuros(p.precio)}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {formatearEuros(p.costeMateriales)}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                      {p.duracionMinutos} min
                    </td>
                    <td style={{ padding: '9px 10px', color: '#475569' }}>{p.sesionesEstimadas}</td>
                    <td style={{ padding: '9px 10px' }}>
                      {p.materiales.length === 0 ? (
                        <span style={{ color: '#cbd5e1' }}>—</span>
                      ) : (
                        <span
                          title={p.materiales.map((m) => `${m.nombre} ×${m.cantidad} ${m.unidad}`).join('\n')}
                          style={{
                            backgroundColor: p.materiales.some((m) => m.itemStockId)
                              ? '#eef7f9'
                              : '#f1f5f9',
                            color: '#09636a',
                            borderRadius: '6px',
                            padding: '2px 8px',
                            fontSize: '11px',
                            fontWeight: 700,
                          }}
                        >
                          {p.materiales.length} mat.
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <span
                        style={{
                          color: p.activo ? '#15803d' : '#b91c1c',
                          fontWeight: 700,
                          fontSize: '11px',
                        }}
                      >
                        {p.activo ? 'ACTIVA' : 'INACTIVA'}
                      </span>
                    </td>
                    <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                      <button type="button" style={botonSuave} onClick={() => abrirEdicion(p)}>
                        Editar
                      </button>{' '}
                      <button
                        type="button"
                        style={{
                          ...botonSuave,
                          borderColor: p.activo ? '#fca5a5' : '#86efac',
                          color: p.activo ? '#b91c1c' : '#166534',
                          backgroundColor: p.activo ? '#fef2f2' : '#f0fdf4',
                        }}
                        onClick={() => alternarActiva(p)}
                      >
                        {p.activo ? 'Desactivar' : 'Reactivar'}
                      </button>{' '}
                      <button
                        type="button"
                        style={{
                          ...botonSuave,
                          borderColor: '#fca5a5',
                          color: '#b91c1c',
                          backgroundColor: '#fef2f2',
                        }}
                        onClick={() => setEliminando(p)}
                        title="Eliminar el tratamiento del catálogo (pide confirmación)"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pregunta de seguridad antes de eliminar un tratamiento */}
      {eliminando && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Eliminar tratamiento ${eliminando.nombre}`}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '24px 12px',
            zIndex: 1200,
            overflowY: 'auto',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !borrando) setEliminando(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '16px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
              borderTop: '4px solid #b91c1c',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#991b1b', letterSpacing: '0.6px' }}>
              ELIMINAR TRATAMIENTO DEL CATÁLOGO
            </div>

            <div style={{ fontSize: '12px', color: '#1f2937', lineHeight: 1.6 }}>
              ¿Seguro que quieres eliminar{' '}
              <strong>«{eliminando.nombre}»</strong> ({eliminando.codigo} · {eliminando.categoria})?
            </div>

            <div style={{ fontSize: '11px', color: '#6b7280', lineHeight: 1.6 }}>
              Esta acción es <strong>definitiva</strong> y no se puede deshacer. Los procesos de
              tratamiento de pacientes que ya lo usan conservan su historial (nombre, código y
              precio quedan guardados en cada item); solo desaparece del catálogo para nuevas
              prescripciones. Si únicamente quieres dejar de usarlo temporalmente, mejor{' '}
              <strong>Desactivar</strong>.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                style={{
                  ...botonSuave,
                  height: '32px',
                  padding: '0 14px',
                  fontSize: '12px',
                  backgroundColor: '#ffffff',
                  borderColor: '#cbd5e1',
                  color: '#334155',
                  fontWeight: 600,
                }}
                onClick={() => setEliminando(null)}
                disabled={borrando}
              >
                Cancelar
              </button>
              <button
                type="button"
                style={{
                  ...botonSuave,
                  height: '32px',
                  padding: '0 14px',
                  fontSize: '12px',
                  color: '#ffffff',
                  backgroundColor: borrando ? '#d4a0a0' : '#b91c1c',
                  borderColor: '#991b1b',
                  fontWeight: 700,
                }}
                onClick={() => void confirmarEliminar()}
                disabled={borrando}
              >
                {borrando ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
