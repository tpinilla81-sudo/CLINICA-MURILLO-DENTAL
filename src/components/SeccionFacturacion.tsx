'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * SECCIÓN FACTURACIÓN (versión sencilla) — facturas con líneas e IVA.
 * Puede crearse desde un presupuesto presentado/aceptado o suelta con
 * líneas del catálogo. Flujo: BORRADOR → EMITIDA → PAGADA (o ANULADA).
 */

interface LineaFacturaUI {
  id?: string;
  concepto: string;
  cantidad: number;
  precioUnitario: number;
  subtotal?: number;
  prestacionCodigo?: string | null;
}

interface FacturaUI {
  id: string;
  numero: string;
  estado: string;
  paciente: { id: string; nombre: string; apellidos: string; numHistoria?: string | null };
  presupuesto: { id: string; codigo: string } | null;
  baseImponible: number;
  ivaPorcentaje: number;
  total: number;
  fechaEmision: string;
  fechaCobro: string | null;
  notas: string | null;
  lineas: LineaFacturaUI[];
}

interface ResumenFacturacion {
  totalFacturas: number;
  totalFacturado: number;
  totalCobrado: number;
  pendienteCobro: number;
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
  activo: boolean;
}

const ESTADOS = ['BORRADOR', 'EMITIDA', 'PAGADA', 'ANULADA'];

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

const COLOR_ESTADO: Record<string, { fondo: string; texto: string; borde: string }> = {
  BORRADOR: { fondo: '#f1f5f9', texto: '#475569', borde: '#cbd5e1' },
  EMITIDA: { fondo: '#eff6ff', texto: '#1e40af', borde: '#bfdbfe' },
  PAGADA: { fondo: '#f0fdf4', texto: '#166534', borde: '#bbf7d0' },
  ANULADA: { fondo: '#fef2f2', texto: '#991b1b', borde: '#fecaca' },
};

function formatearEuros(valor: number): string {
  return `${valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export default function SeccionFacturacion() {
  const [facturas, setFacturas] = useState<FacturaUI[]>([]);
  const [resumen, setResumen] = useState<ResumenFacturacion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [filtroEstado, setFiltroEstado] = useState('ALL');

  const [facturaDetalle, setFacturaDetalle] = useState<FacturaUI | null>(null);

  // Formulario nueva factura
  const [pacientes, setPacientes] = useState<PacienteOpcion[]>([]);
  const [catalogo, setCatalogo] = useState<PrestacionOpcion[]>([]);
  const [pacienteId, setPacienteId] = useState('');
  const [ivaPorcentaje, setIvaPorcentaje] = useState('0');
  const [notas, setNotas] = useState('');
  const [lineas, setLineas] = useState<LineaFacturaUI[]>([]);
  const [prestacionElegida, setPrestacionElegida] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargarFacturas = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filtroEstado !== 'ALL') params.set('estado', filtroEstado);
      const res = await fetch(`/api/facturacion?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.ok) {
        setFacturas(data.facturas);
        setResumen(data.resumen);
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo cargar la facturación.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al cargar la facturación.' });
    } finally {
      setCargando(false);
    }
  }, [filtroEstado]);

  useEffect(() => {
    cargarFacturas();
  }, [cargarFacturas]);

  useEffect(() => {
    (async () => {
      try {
        const resP = await fetch('/api/pacientes', { cache: 'no-store' });
        const dataP = await resP.json();
        if (dataP.ok && Array.isArray(dataP.pacientes)) {
          setPacientes(dataP.pacientes);
          if (dataP.pacientes.length > 0) setPacienteId((prev) => prev || dataP.pacientes[0].id);
        }
      } catch {
        /* sin pacientes aún */
      }
      try {
        const resC = await fetch('/api/catalogo?activos=1', { cache: 'no-store' });
        const dataC = await resC.json();
        if (dataC.ok && Array.isArray(dataC.prestaciones)) {
          setCatalogo(dataC.prestaciones);
        }
      } catch {
        /* sin catálogo aún */
      }
    })();
  }, []);

  const totals = useMemo(() => {
    const base = redondear2(
      lineas.reduce((acc, l) => acc + l.cantidad * l.precioUnitario, 0)
    );
    const iva = Number(ivaPorcentaje) || 0;
    return { base, total: redondear2(base * (1 + iva / 100)) };
  }, [lineas, ivaPorcentaje]);

  function anadirLineaCatalogo() {
    const prestacion = catalogo.find((p) => p.id === prestacionElegida);
    if (!prestacion) return;
    setLineas((prev) => [
      ...prev,
      {
        concepto: prestacion.nombre,
        cantidad: 1,
        precioUnitario: prestacion.precio,
        prestacionCodigo: prestacion.codigo,
      },
    ]);
    setPrestacionElegida('');
  }

  function anadirLineaLibre() {
    setLineas((prev) => [...prev, { concepto: '', cantidad: 1, precioUnitario: 0 }]);
  }

  function editarLinea(indice: number, cambios: Partial<LineaFacturaUI>) {
    setLineas((prev) => prev.map((l, i) => (i === indice ? { ...l, ...cambios } : l)));
  }

  async function crearFactura(e: React.FormEvent) {
    e.preventDefault();
    if (lineas.length === 0) {
      setAviso({ tipo: 'error', texto: 'Añade al menos una línea a la factura.' });
      return;
    }
    if (lineas.some((l) => !l.concepto.trim())) {
      setAviso({ tipo: 'error', texto: 'Todas las líneas necesitan concepto.' });
      return;
    }
    setGuardando(true);
    setAviso(null);
    try {
      const res = await fetch('/api/facturacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pacienteId,
          ivaPorcentaje: Number(ivaPorcentaje) || 0,
          notas,
          lineas,
          estado: 'BORRADOR',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAviso({
          tipo: 'ok',
          texto: `Factura ${data.factura.numero} creada en BORRADOR. Revísala y emítela cuando esté lista.`,
        });
        setLineas([]);
        setNotas('');
        await cargarFacturas();
      } else {
        setAviso({ tipo: 'error', texto: data.error || 'No se pudo crear la factura.' });
      }
    } catch {
      setAviso({ tipo: 'error', texto: 'Error de conexión al crear la factura.' });
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(factura: FacturaUI, estado: string) {
    setAviso(null);
    const res = await fetch('/api/facturacion', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: factura.id, estado }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAviso({
        tipo: 'ok',
        texto: `Factura ${factura.numero} → ${estado}.`,
      });
      await cargarFacturas();
      if (facturaDetalle?.id === factura.id) {
        setFacturaDetalle({ ...facturaDetalle, estado });
      }
    } else {
      setAviso({ tipo: 'error', texto: data.error || 'No se pudo cambiar el estado.' });
    }
  }

  const tarjetasResumen = [
    { etiqueta: 'Facturas', valor: String(resumen?.totalFacturas ?? '—'), detalle: 'todas las emitidas y borradores' },
    { etiqueta: 'Total facturado', valor: resumen ? formatearEuros(resumen.totalFacturado) : '—', detalle: 'incluye anuladas por importe' },
    { etiqueta: 'Cobrado', valor: resumen ? formatearEuros(resumen.totalCobrado) : '—', detalle: 'facturas PAGADAS' },
    { etiqueta: 'Pendiente de cobro', valor: resumen ? formatearEuros(resumen.pendienteCobro) : '—', detalle: 'facturas EMITIDAS' },
  ];

  return (
    <main style={{ padding: '20px', maxWidth: '1280px', margin: '0 auto' }}>
      <header style={{ marginBottom: '16px' }}>
        <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 600, color: '#1f2937' }}>
          Facturación
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#6b7280', maxWidth: '820px' }}>
          Facturas con líneas del catálogo y control de IVA. Flujo: BORRADOR → EMITIDA → PAGADA (o
          ANULADA). Los servicios odontológicos están exentos de IVA por defecto; las prótesis y
          materiales pueden llevarlo.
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
            <div style={{ fontSize: '21px', fontWeight: 600, color: '#0e848d', marginTop: '4px' }}>
              {t.valor}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>{t.detalle}</div>
          </div>
        ))}
      </div>

      {/* Nueva factura */}
      <form onSubmit={crearFactura} style={{ ...tarjeta, marginBottom: '14px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 600 }}>Nueva factura</h2>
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
            IVA (%)
            <input
              style={inputStyle}
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={ivaPorcentaje}
              onChange={(e) => setIvaPorcentaje(e.target.value)}
            />
          </label>
          <label style={{ ...etiquetaCampo, flex: '2 1 220px' }}>
            Notas
            <input
              style={inputStyle}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Primera fase del tratamiento"
            />
          </label>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
            marginBottom: '8px',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>LÍNEAS</span>
          <select
            value={prestacionElegida}
            onChange={(e) => setPrestacionElegida(e.target.value)}
            style={{ ...inputStyle, width: '280px' }}
          >
            <option value="">Añadir prestación del catálogo…</option>
            {catalogo.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo} · {p.nombre} — {formatearEuros(p.precio)}
              </option>
            ))}
          </select>
          <button
            type="button"
            style={botonSuave}
            onClick={anadirLineaCatalogo}
            disabled={!prestacionElegida}
          >
            + Añadir del catálogo
          </button>
          <button type="button" style={botonSuave} onClick={anadirLineaLibre}>
            + Línea libre
          </button>
        </div>

        {lineas.length === 0 && (
          <div style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 0 8px' }}>
            Añade líneas desde el catálogo (concepto y precio automáticos) o escríbelas a mano.
          </div>
        )}
        {lineas.map((l, indice) => (
          <div
            key={indice}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(200px, 3fr) 80px 120px 100px 40px',
              gap: '8px',
              alignItems: 'center',
              marginBottom: '6px',
            }}
          >
            <input
              style={inputStyle}
              value={l.concepto}
              onChange={(e) => editarLinea(indice, { concepto: e.target.value })}
              placeholder="Concepto"
            />
            <input
              style={inputStyle}
              type="number"
              min="1"
              value={l.cantidad}
              onChange={(e) => editarLinea(indice, { cantidad: Number(e.target.value) || 1 })}
            />
            <input
              style={inputStyle}
              type="number"
              min="0"
              step="0.01"
              value={l.precioUnitario}
              onChange={(e) => editarLinea(indice, { precioUnitario: Number(e.target.value) || 0 })}
              placeholder="€/ud"
            />
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#0e848d', whiteSpace: 'nowrap' }}>
              {formatearEuros(redondear2(l.cantidad * l.precioUnitario))}
            </span>
            <button
              type="button"
              style={{ ...botonSuave, borderColor: '#fca5a5', color: '#b91c1c', backgroundColor: '#fef2f2' }}
              onClick={() => setLineas((prev) => prev.filter((_, i) => i !== indice))}
              title="Quitar línea"
            >
              ✕
            </button>
          </div>
        ))}

        {lineas.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: '18px',
              justifyContent: 'flex-end',
              fontSize: '12.5px',
              fontWeight: 700,
              color: '#1f2937',
              borderTop: '1px solid #eef2f4',
              paddingTop: '8px',
            }}
          >
            <span>Base: {formatearEuros(totals.base)}</span>
            <span style={{ color: '#0e848d' }}>Total: {formatearEuros(totals.total)}</span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button type="submit" style={botonPrimario} disabled={guardando || !pacienteId}>
            {guardando ? 'Creando…' : 'Crear factura (borrador)'}
          </button>
        </div>
      </form>

      {/* Filtro */}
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
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>LISTADO</span>
        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          style={{ ...inputStyle, width: '180px' }}
          aria-label="Filtrar por estado"
        >
          <option value="ALL">Todos los estados</option>
          {ESTADOS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      </div>

      {/* Tabla */}
      <div style={tarjeta}>
        {cargando ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            Cargando facturas…
          </div>
        ) : facturas.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#6b7280', fontSize: '13px' }}>
            No hay facturas {filtroEstado !== 'ALL' ? 'en este estado' : 'todavía'}. Crea la primera
            arriba.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                  {['Número', 'Fecha', 'Paciente', 'Base', 'IVA', 'Total', 'Estado', 'Acciones'].map((h) => (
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
                  ))}
                </tr>
              </thead>
              <tbody>
                {facturas.map((f) => (
                  <tr key={f.id} style={{ borderBottom: '1px solid #eef2f4' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0e848d', whiteSpace: 'nowrap' }}>
                      {f.numero}
                      {f.presupuesto && (
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>de {f.presupuesto.codigo}</div>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                      {formatearFecha(f.fechaEmision)}
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 600 }}>
                      {f.paciente.nombre} {f.paciente.apellidos}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap' }}>
                      {formatearEuros(f.baseImponible)}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#475569' }}>{f.ivaPorcentaje}%</td>
                    <td style={{ padding: '9px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {formatearEuros(f.total)}
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      <span
                        style={{
                          backgroundColor: COLOR_ESTADO[f.estado]?.fondo,
                          color: COLOR_ESTADO[f.estado]?.texto,
                          border: `1px solid ${COLOR_ESTADO[f.estado]?.borde}`,
                          borderRadius: '999px',
                          padding: '2px 9px',
                          fontSize: '11px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {f.estado}
                      </span>
                      {f.estado === 'PAGADA' && f.fechaCobro && (
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          cobrada {formatearFecha(f.fechaCobro)}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                      <button type="button" style={botonSuave} onClick={() => setFacturaDetalle(f)}>
                        Ver
                      </button>{' '}
                      {f.estado === 'BORRADOR' && (
                        <>
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#bfdbfe', color: '#1e40af', backgroundColor: '#eff6ff' }}
                            onClick={() => cambiarEstado(f, 'EMITIDA')}
                          >
                            Emitir
                          </button>{' '}
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#fecaca', color: '#991b1b', backgroundColor: '#fef2f2' }}
                            onClick={() => cambiarEstado(f, 'ANULADA')}
                          >
                            Anular
                          </button>
                        </>
                      )}
                      {f.estado === 'EMITIDA' && (
                        <>
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#bbf7d0', color: '#166534', backgroundColor: '#f0fdf4' }}
                            onClick={() => cambiarEstado(f, 'PAGADA')}
                          >
                            Cobrada
                          </button>{' '}
                          <button
                            type="button"
                            style={{ ...botonSuave, borderColor: '#fecaca', color: '#991b1b', backgroundColor: '#fef2f2' }}
                            onClick={() => cambiarEstado(f, 'ANULADA')}
                          >
                            Anular
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detalle de factura */}
      {facturaDetalle && (
        <div style={{ ...tarjeta, marginTop: '14px', borderColor: '#0e848d', borderWidth: '2px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>
              Factura {facturaDetalle.numero} — {facturaDetalle.paciente.nombre}{' '}
              {facturaDetalle.paciente.apellidos}
            </h2>
            <button type="button" style={botonSuave} onClick={() => setFacturaDetalle(null)}>
              Cerrar
            </button>
          </div>
          {facturaDetalle.notas && (
            <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>
              {facturaDetalle.notas}
            </div>
          )}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafb', textAlign: 'left' }}>
                {['Concepto', 'Catálogo', 'Cant.', '€/ud', 'Subtotal'].map((h) => (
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
              {facturaDetalle.lineas.map((l) => (
                <tr key={l.id} style={{ borderBottom: '1px solid #eef2f4' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{l.concepto}</td>
                  <td style={{ padding: '8px 10px', color: '#0e848d', fontSize: '11.5px' }}>
                    {l.prestacionCodigo || '—'}
                  </td>
                  <td style={{ padding: '8px 10px' }}>{l.cantidad}</td>
                  <td style={{ padding: '8px 10px' }}>{formatearEuros(l.precioUnitario)}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>
                    {formatearEuros(l.subtotal ?? l.cantidad * l.precioUnitario)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div
            style={{
              display: 'flex',
              gap: '18px',
              justifyContent: 'flex-end',
              marginTop: '10px',
              fontSize: '12.5px',
              fontWeight: 700,
            }}
          >
            <span>Base: {formatearEuros(facturaDetalle.baseImponible)}</span>
            <span>IVA {facturaDetalle.ivaPorcentaje}%</span>
            <span style={{ color: '#0e848d' }}>Total: {formatearEuros(facturaDetalle.total)}</span>
          </div>
        </div>
      )}
    </main>
  );
}
