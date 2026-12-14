'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * SECCIÓN INVENTARIO — stock de la clínica con trazabilidad completa.
 * Cada cambio de cantidad es un movimiento (entrada / salida / ajuste)
 * con su motivo y su autor. Las salidas automáticas las generan los
 * procesos de tratamiento al realizar prestaciones del catálogo.
 */

interface ItemInventario {
  id: string;
  referencia: string;
  nombre: string;
  categoria: string;
  cantidadActual: number;
  stockMinimo: number;
  unidad: string;
  precioUnitario: number | null;
  proveedor: string | null;
  loteActual: string | null;
  fechaCaducidad: string | null;
  clinicaId: string | null;
  bajoMinimo: boolean;
  valorStock: number;
}

interface ResumenInventario {
  totalArticulos: number;
  bajoMinimo: number;
  valorTotal: number;
}

interface MovimientoUI {
  id: string;
  tipo: string;
  cantidad: number;
  motivo: string | null;
  usuario: string | null;
  createdAt: string;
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

const UNIDADES = ['ud', 'caja', 'ml', 'g', 'frasco', 'unidad'];

const COLOR_MOVIMIENTO: Record<string, { fondo: string; texto: string }> = {
  ENTRADA: { fondo: '#f0fdf4', texto: '#166534' },
  SALIDA: { fondo: '#fef2f2', texto: '#991b1b' },
  AJUSTE: { fondo: '#eff6ff', texto: '#1e40af' },
};

function formatearEuros(valor: number): string {
  return `${valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface FormularioItem {
  id: string | null;
  referencia: string;
  nombre: string;
  categoria: string;
  cantidadActual: string;
  stockMinimo: string;
  unidad: string;
  precioUnitario: string;
  proveedor: string;
  loteActual: string;
  fechaCaducidad: string;
}

const FORM_ITEM_VACIO: FormularioItem = {
  id: null,
  referencia: '',
  nombre: '',
  categoria: 'Material clínico',
  cantidadActual: '0',
  stockMinimo: '5',
  unidad: 'ud',
  precioUnitario: '',
  proveedor: '',
  loteActual: '',
  fechaCaducidad: '',
};

export default function SeccionInventario() {
  const [items, setItems] = useState<ItemInventario[]>([]);
  const [resumen, setResumen] = useState<ResumenInventario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [soloBajoMinimo, setSoloBajoMinimo] = useState(false);

  const [formItem, setFormItem] = useState<FormularioItem | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Movimiento rápido
  const [movItem, setMovItem] = useState('');
  const [movTipo, setMovTipo] = useState('ENTRADA');
  const [movCantidad, setMovCantidad] = useState('1');
  const [movMotivo, setMovMotivo] = useState('');

  // Historial del artículo seleccionado
  const [itemDetalle, setItemDetalle] = useState<ItemInventario | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoUI[]>([]);

  const cargarInventario = useCallback(async () => {
    try {
      const res = await fetch('/api/inventario', { cache: 'no-store' });
      const data = await res.json();
      if (data.ok) {
        setItems(data.items);
        setResumen(data.resumen);
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo cargar el inventario.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al cargar el inventario.' });
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarInventario();
  }, [cargarInventario]);

  const cargarMovimientos = useCallback(async (itemStockId: string) => {
    try {
      const res = await fetch(`/api/inventario?itemStockId=${encodeURIComponent(itemStockId)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.ok) setMovimientos(data.movimientos);
    } catch {
      setMovimientos([]);
    }
  }, []);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return items.filter((i) => {
      if (soloBajoMinimo && !i.bajoMinimo) return false;
      if (!texto) return true;
      return (
        i.nombre.toLowerCase().includes(texto) ||
        i.referencia.toLowerCase().includes(texto) ||
        i.categoria.toLowerCase().includes(texto) ||
        (i.proveedor || '').toLowerCase().includes(texto)
      );
    });
  }, [items, busqueda, soloBajoMinimo]);

  async function guardarItem(e: React.FormEvent) {
    e.preventDefault();
    if (!formItem) return;
    setGuardando(true);
    setAviso(null);
    try {
      const cuerpo = formItem.id
        ? {
            id: formItem.id,
            nombre: formItem.nombre,
            categoria: formItem.categoria,
            stockMinimo: Number(formItem.stockMinimo),
            unidad: formItem.unidad,
            precioUnitario: formItem.precioUnitario === '' ? null : Number(formItem.precioUnitario),
            proveedor: formItem.proveedor,
            loteActual: formItem.loteActual,
            fechaCaducidad: formItem.fechaCaducidad || null,
          }
        : {
            referencia: formItem.referencia.trim() || undefined,
            nombre: formItem.nombre,
            categoria: formItem.categoria,
            cantidadActual: Number(formItem.cantidadActual) || 0,
            stockMinimo: Number(formItem.stockMinimo) || 0,
            unidad: formItem.unidad,
            precioUnitario: formItem.precioUnitario === '' ? null : Number(formItem.precioUnitario),
            proveedor: formItem.proveedor,
            loteActual: formItem.loteActual,
            fechaCaducidad: formItem.fechaCaducidad || null,
          };
      const res = await fetch('/api/inventario', {
        method: formItem.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: formItem.id
            ? `Artículo «${formItem.nombre}» actualizado.`
            : `Artículo «${formItem.nombre}» creado con ${formItem.cantidadActual} ${formItem.unidad}(s) de stock inicial.`,
        });
        setFormItem(null);
        await cargarInventario();
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo guardar el artículo.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al guardar.' });
    } finally {
      setGuardando(false);
    }
  }

  async function registrarMovimiento(e: React.FormEvent) {
    e.preventDefault();
    if (!movItem) {
      setAviso({ tipo: 'error', texto: 'Elige el artículo del movimiento.' });
      return;
    }
    setAviso(null);
    try {
      const res = await fetch('/api/inventario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: movTipo,
          itemStockId: movItem,
          cantidad: Number(movCantidad),
          motivo: movMotivo,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: `${movTipo === 'AJUSTE' ? 'Ajuste' : movTipo === 'ENTRADA' ? 'Entrada' : 'Salida'} registrada en «${data.item.nombre}»: quedan ${data.item.cantidadActual} ${data.item.unidad}(s).`,
        });
        setMovCantidad('1');
        setMovMotivo('');
        await cargarInventario();
        if (itemDetalle && itemDetalle.id === data.item.id) {
          setItemDetalle({ ...itemDetalle, ...data.item, precioUnitario: data.item.precioUnitario === null ? null : Number(data.item.precioUnitario) });
          await cargarMovimientos(data.item.id);
        }
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo registrar el movimiento.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al registrar el movimiento.' });
    }
  }

  function verDetalle(item: ItemInventario) {
    setItemDetalle(item);
    setMovItem(item.id);
    cargarMovimientos(item.id);
  }

  const tarjetasResumen = [
    { etiqueta: 'Artículos en stock', valor: String(resumen?.totalArticulos ?? '—'), detalle: 'referencias distintas' },
    {
      etiqueta: 'Bajo mínimo',
      valor: String(resumen?.bajoMinimo ?? '—'),
      detalle: 'hay que pedir al proveedor',
      alerta: (resumen?.bajoMinimo ?? 0) > 0,
    },
    { etiqueta: 'Valor del stock', valor: resumen ? formatearEuros(resumen.valorTotal) : '—', detalle: 'a coste de compra' },
  ];

  return (
    <main style={{ padding: '20px', maxWidth: '1280px', margin: '0 auto' }}>
      <header style={{ marginBottom: '16px' }}>
        <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 600, color: '#1f2937' }}>
          Inventario
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#6b7280', maxWidth: '820px' }}>
          Stock de materiales con trazabilidad completa: cada entrada, salida y ajuste queda
          registrado con su motivo y su autor. Los procesos de tratamiento descuentan el stock de
          las prestaciones del catálogo de forma automática.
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
            <div
              style={{
                fontSize: '21px',
                fontWeight: 600,
                marginTop: '4px',
                color: t.alerta ? '#b91c1c' : '#0e848d',
              }}
            >
              {t.valor}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>{t.detalle}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '14px' }}>
        {/* Registrar movimiento */}
        <form
          onSubmit={registrarMovimiento}
          style={{ ...tarjeta, display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' }}
        >
          <div style={{ fontWeight: 700, fontSize: '13px', color: '#1f2937', width: '100%' }}>
            Registrar movimiento de stock
          </div>
          <label style={{ ...etiquetaCampo, flex: '2 1 220px' }}>
            Artículo
            <select value={movItem} onChange={(e) => setMovItem(e.target.value)} style={inputStyle}>
              <option value="">— Elegir artículo —</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre} ({i.referencia}) — {i.cantidadActual} {i.unidad}
                </option>
              ))}
            </select>
          </label>
          <label style={{ ...etiquetaCampo, flex: '1 1 110px' }}>
            Tipo
            <select value={movTipo} onChange={(e) => setMovTipo(e.target.value)} style={inputStyle}>
              <option value="ENTRADA">Entrada (compra)</option>
              <option value="SALIDA">Salida (consumo)</option>
              <option value="AJUSTE">Ajuste (recuento)</option>
            </select>
          </label>
          <label style={{ ...etiquetaCampo, flex: '1 1 90px' }}>
            {movTipo === 'AJUSTE' ? 'Diferencia (±)' : 'Cantidad'}
            <input
              style={inputStyle}
              type="number"
              value={movCantidad}
              onChange={(e) => setMovCantidad(e.target.value)}
              required
            />
          </label>
          <label style={{ ...etiquetaCampo, flex: '2 1 200px' }}>
            Motivo
            <input
              style={inputStyle}
              value={movMotivo}
              onChange={(e) => setMovMotivo(e.target.value)}
              placeholder={movTipo === 'ENTRADA' ? 'Pedido a proveedor…' : 'Consumo en gabinete…'}
            />
          </label>
          <button type="submit" style={{ ...botonPrimario, height: '32px' }}>
            Registrar
          </button>
        </form>

        {/* Formulario nuevo artículo */}
        {formItem && (
          <form
            onSubmit={guardarItem}
            style={{ ...tarjeta, borderColor: '#0e848d', borderWidth: '2px' }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>
                {formItem.id ? `Editar ${formItem.referencia}` : 'Nuevo artículo de inventario'}
              </h2>
              <button type="button" style={botonSuave} onClick={() => setFormItem(null)}>
                Cancelar
              </button>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '10px',
              }}
            >
              <label style={etiquetaCampo}>
                Nombre *
                <input
                  style={inputStyle}
                  required
                  value={formItem.nombre}
                  onChange={(e) => setFormItem({ ...formItem, nombre: e.target.value })}
                  placeholder="Ej. Guantes nitrilo talla M"
                />
              </label>
              <label style={etiquetaCampo}>
                Categoría
                <input
                  style={inputStyle}
                  value={formItem.categoria}
                  onChange={(e) => setFormItem({ ...formItem, categoria: e.target.value })}
                  placeholder="Ej. Material clínico"
                />
              </label>
              {!formItem.id && (
                <>
                  <label style={etiquetaCampo}>
                    Referencia (vacío = auto)
                    <input
                      style={inputStyle}
                      value={formItem.referencia}
                      onChange={(e) => setFormItem({ ...formItem, referencia: e.target.value })}
                      placeholder="STK-0001"
                    />
                  </label>
                  <label style={etiquetaCampo}>
                    Stock inicial
                    <input
                      style={inputStyle}
                      type="number"
                      min="0"
                      value={formItem.cantidadActual}
                      onChange={(e) => setFormItem({ ...formItem, cantidadActual: e.target.value })}
                    />
                  </label>
                </>
              )}
              <label style={etiquetaCampo}>
                Stock mínimo
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={formItem.stockMinimo}
                  onChange={(e) => setFormItem({ ...formItem, stockMinimo: e.target.value })}
                />
              </label>
              <label style={etiquetaCampo}>
                Unidad
                <select
                  style={inputStyle}
                  value={formItem.unidad}
                  onChange={(e) => setFormItem({ ...formItem, unidad: e.target.value })}
                >
                  {UNIDADES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <label style={etiquetaCampo}>
                Coste por unidad (€)
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={formItem.precioUnitario}
                  onChange={(e) => setFormItem({ ...formItem, precioUnitario: e.target.value })}
                  placeholder="Ej. 4.50"
                />
              </label>
              <label style={etiquetaCampo}>
                Proveedor
                <input
                  style={inputStyle}
                  value={formItem.proveedor}
                  onChange={(e) => setFormItem({ ...formItem, proveedor: e.target.value })}
                />
              </label>
              <label style={etiquetaCampo}>
                Lote actual
                <input
                  style={inputStyle}
                  value={formItem.loteActual}
                  onChange={(e) => setFormItem({ ...formItem, loteActual: e.target.value })}
                />
              </label>
              <label style={etiquetaCampo}>
                Caducidad
                <input
                  style={inputStyle}
                  type="date"
                  value={formItem.fechaCaducidad}
                  onChange={(e) => setFormItem({ ...formItem, fechaCaducidad: e.target.value })}
                />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
              <button type="submit" style={botonPrimario} disabled={guardando}>
                {guardando ? 'Guardando…' : formItem.id ? 'Guardar cambios' : 'Crear artículo'}
              </button>
            </div>
          </form>
        )}

        {/* Barra de acciones */}
        <div
          style={{
            ...tarjeta,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            padding: '12px 16px',
          }}
        >
          <button
            type="button"
            style={botonPrimario}
            onClick={() => {
              setFormItem({ ...FORM_ITEM_VACIO });
              setAviso(null);
            }}
          >
            + Nuevo artículo
          </button>
          <input
            type="search"
            placeholder="Buscar artículo, referencia, proveedor…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ ...inputStyle, width: '260px' }}
          />
          <label
            style={{
              fontSize: '12px',
              color: '#475569',
              fontWeight: 600,
              display: 'flex',
              gap: '6px',
              alignItems: 'center',
            }}
          >
            <input
              type="checkbox"
              checked={soloBajoMinimo}
              onChange={(e) => setSoloBajoMinimo(e.target.checked)}
            />
            Solo bajo mínimo
          </label>
        </div>

        {/* Tabla de stock */}
        <div style={tarjeta}>
          {cargando ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
              Cargando inventario…
            </div>
          ) : filtrados.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
              No hay artículos con esos criterios. Crea el primero con «+ Nuevo artículo».
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                    {['Ref.', 'Artículo', 'Categoría', 'Stock', 'Mínimo', 'Coste ud.', 'Valor', 'Proveedor', 'Caducidad', ''].map(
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
                  {filtrados.map((i) => (
                    <tr
                      key={i.id}
                      style={{
                        borderBottom: '1px solid #eef2f4',
                        backgroundColor: itemDetalle?.id === i.id ? '#eef7f9' : undefined,
                      }}
                    >
                      <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0e848d', whiteSpace: 'nowrap' }}>
                        {i.referencia}
                      </td>
                      <td style={{ padding: '9px 10px', fontWeight: 600, color: '#1f2937' }}>
                        {i.nombre}
                        {i.loteActual && (
                          <span style={{ fontSize: '10.5px', color: '#94a3b8' }}> · lote {i.loteActual}</span>
                        )}
                      </td>
                      <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>{i.categoria}</td>
                      <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontWeight: 700,
                            color: i.bajoMinimo ? '#b91c1c' : '#15803d',
                            backgroundColor: i.bajoMinimo ? '#fef2f2' : '#f0fdf4',
                            borderRadius: '6px',
                            padding: '2px 8px',
                            border: `1px solid ${i.bajoMinimo ? '#fca5a5' : '#bbf7d0'}`,
                          }}
                        >
                          {i.cantidadActual} {i.unidad}
                        </span>
                      </td>
                      <td style={{ padding: '9px 10px', color: '#6b7280' }}>{i.stockMinimo}</td>
                      <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                        {i.precioUnitario === null ? '—' : formatearEuros(i.precioUnitario)}
                      </td>
                      <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                        {i.precioUnitario === null ? '—' : formatearEuros(i.valorStock)}
                      </td>
                      <td style={{ padding: '9px 10px', color: '#475569', fontSize: '11.5px', maxWidth: '140px' }}>
                        {i.proveedor || '—'}
                      </td>
                      <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                        {i.fechaCaducidad ? new Date(i.fechaCaducidad).toLocaleDateString('es-ES') : '—'}
                      </td>
                      <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                        <button type="button" style={botonSuave} onClick={() => verDetalle(i)}>
                          Movimientos
                        </button>{' '}
                        <button
                          type="button"
                          style={botonSuave}
                          onClick={() => {
                            setFormItem({
                              id: i.id,
                              referencia: i.referencia,
                              nombre: i.nombre,
                              categoria: i.categoria,
                              cantidadActual: String(i.cantidadActual),
                              stockMinimo: String(i.stockMinimo),
                              unidad: i.unidad,
                              precioUnitario: i.precioUnitario === null ? '' : String(i.precioUnitario),
                              proveedor: i.proveedor || '',
                              loteActual: i.loteActual || '',
                              fechaCaducidad: i.fechaCaducidad
                                ? new Date(i.fechaCaducidad).toISOString().slice(0, 10)
                                : '',
                            });
                            setAviso(null);
                          }}
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Historial de movimientos del artículo seleccionado */}
        {itemDetalle && (
          <div style={tarjeta}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '10px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
                Historial de «{itemDetalle.nombre}» ({itemDetalle.referencia}) —{' '}
                {itemDetalle.cantidadActual} {itemDetalle.unidad} actuales
              </h2>
              <button
                type="button"
                style={botonSuave}
                onClick={() => {
                  setItemDetalle(null);
                  setMovimientos([]);
                }}
              >
                Cerrar
              </button>
            </div>
            {movimientos.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: '#6b7280', padding: '10px 0' }}>
                Sin movimientos registrados todavía para este artículo.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                      {['Fecha', 'Tipo', 'Cantidad', 'Motivo', 'Registrado por'].map((h) => (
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
                    {movimientos.map((m) => (
                      <tr key={m.id} style={{ borderBottom: '1px solid #eef2f4' }}>
                        <td style={{ padding: '8px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                          {formatearFecha(m.createdAt)}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <span
                            style={{
                              backgroundColor: COLOR_MOVIMIENTO[m.tipo]?.fondo || '#f1f5f9',
                              color: COLOR_MOVIMIENTO[m.tipo]?.texto || '#475569',
                              borderRadius: '6px',
                              padding: '2px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                            }}
                          >
                            {m.tipo}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            fontWeight: 700,
                            color: m.cantidad >= 0 ? '#15803d' : '#b91c1c',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad} {itemDetalle.unidad}
                        </td>
                        <td style={{ padding: '8px 10px', color: '#475569' }}>{m.motivo || '—'}</td>
                        <td style={{ padding: '8px 10px', color: '#475569' }}>{m.usuario || 'Sistema'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
