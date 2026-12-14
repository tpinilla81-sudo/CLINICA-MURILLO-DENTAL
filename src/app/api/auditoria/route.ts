import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  CATALOGO_ACCIONES,
  accionesDeCategoria,
  catalogoOrdenado,
  claveDia,
  construirCsvAuditoria,
  esCategoriaAuditable,
  formatearFechaHora,
} from '@/lib/auditoriaVista';

/**
 * SECCIÓN GESTOR · Auditoría de control de acceso (Pilar 06 — RGPD).
 *
 * Escenario: llega un inspector porque se ha filtrado el dato de un paciente
 * y la clínica tiene que demostrar QUIÉN de la organización ha entrado en
 * qué datos y CUÁNDO. Esta API sirve el registro LogAuditoria con:
 *
 *   - Filtros: usuario, paciente, acción, categoría, fechas y texto libre.
 *   - Indicadores del periodo filtrado (accesos a fichas, sesiones,
 *     intentos fallidos, accesos denegados, PDFs descargados...).
 *   - Rastro de acceso de UN paciente (quién, cuántas veces, cuándo).
 *   - Exportación CSV (formato=csv) para entregar al inspector.
 *
 * Meta-auditoría: toda consulta y toda exportación de este registro queda a
 * su vez registrada (AUDITORIA_CONSULTADA / AUDITORIA_EXPORTADA).
 */

const POR_PAGINA = 50;
const MAX_FILAS_CSV = 10000;

interface FiltrosAuditoria {
  usuarioId?: string;
  pacienteId?: string;
  accion?: string;
  categoria?: string;
  q?: string;
  desde?: Date;
  hasta?: Date;
}

function construirWhere(f: FiltrosAuditoria): Prisma.LogAuditoriaWhereInput {
  const where: Prisma.LogAuditoriaWhereInput = {};
  if (f.usuarioId) where.usuarioId = f.usuarioId;
  if (f.pacienteId) {
    where.entidad = 'Paciente';
    where.entidadId = f.pacienteId;
  }
  if (f.accion) where.accion = f.accion;
  else if (f.categoria) where.accion = { in: accionesDeCategoria(f.categoria) };
  if (f.desde || f.hasta) {
    where.createdAt = {
      ...(f.desde ? { gte: f.desde } : {}),
      ...(f.hasta ? { lte: f.hasta } : {}),
    };
  }
  if (f.q) {
    where.OR = [
      { detalle: { contains: f.q, mode: 'insensitive' } },
      { accion: { contains: f.q.toUpperCase() } },
      { entidad: { contains: f.q, mode: 'insensitive' } },
    ];
  }
  return where;
}

function describirFiltros(f: FiltrosAuditoria, pagina: number): string {
  const partes: string[] = [];
  if (f.usuarioId) partes.push('usuario filtrado');
  if (f.pacienteId) partes.push('paciente filtrado');
  if (f.accion) partes.push(`acción ${f.accion}`);
  if (f.categoria) partes.push(`categoría ${f.categoria}`);
  if (f.desde) partes.push(`desde ${f.desde.toISOString().slice(0, 10)}`);
  if (f.hasta) partes.push(`hasta ${f.hasta.toISOString().slice(0, 10)}`);
  if (f.q) partes.push(`texto «${f.q}»`);
  const filtros = partes.length ? partes.join(', ') : 'sin filtros';
  return `Página ${pagina}. Filtros: ${filtros}.`.slice(0, 500);
}

function parsearFecha(valor: string | null, finDeDia: boolean): Date | undefined {
  const bruto = (valor || '').trim();
  if (!bruto) return undefined;
  const soloDia = /^\d{4}-\d{2}-\d{2}$/.test(bruto);
  const fecha = new Date(soloDia ? `${bruto}T00:00:00.000Z` : bruto);
  if (Number.isNaN(fecha.getTime())) return undefined;
  if (finDeDia && soloDia) {
    return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), 23, 59, 59, 999));
  }
  return fecha;
}

function nombreUsuario(u: { nombre: string; apellidos?: string | null } | null): string {
  if (!u) return '(sin usuario / sistema)';
  return `${u.nombre} ${u.apellidos || ''}`.trim();
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const params = req.nextUrl.searchParams;
    const esCsv = params.get('formato') === 'csv';

    // --- Validación de filtros ---
    const usuarioId = params.get('usuarioId')?.trim() || undefined;
    const pacienteId = params.get('pacienteId')?.trim() || undefined;
    const accion = params.get('accion')?.trim() || undefined;
    if (accion && !CATALOGO_ACCIONES[accion]) {
      return NextResponse.json(
        { ok: false, error: `La acción «${accion}» no existe en el catálogo.` },
        { status: 400 }
      );
    }
    const categoria = params.get('categoria')?.trim() || undefined;
    if (categoria && !esCategoriaAuditable(categoria)) {
      return NextResponse.json(
        { ok: false, error: `La categoría «${categoria}» no existe.` },
        { status: 400 }
      );
    }
    const q = params.get('q')?.trim().slice(0, 120) || undefined;
    const desde = parsearFecha(params.get('desde'), false);
    const hasta = parsearFecha(params.get('hasta'), true);
    const paginaBruta = Number.parseInt(params.get('pagina') || '1', 10);

    const filtros: FiltrosAuditoria = { usuarioId, pacienteId, accion, categoria, q, desde, hasta };
    const where = construirWhere(filtros);

    const total = await prisma.logAuditoria.count({ where });

    // ================== EXPORTACIÓN CSV ==================
    if (esCsv) {
      const registros = await prisma.logAuditoria.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: MAX_FILAS_CSV,
        include: { usuario: { select: { nombre: true, apellidos: true } } },
      });
      const idsPacientes = [
        ...new Set(registros.filter((r) => r.entidad === 'Paciente' && r.entidadId).map((r) => r.entidadId as string)),
      ];
      const pacientes = idsPacientes.length
        ? await prisma.paciente.findMany({
            where: { id: { in: idsPacientes } },
            select: { id: true, nombre: true, apellidos: true, numHistoria: true },
          })
        : [];
      const nombrePaciente = new Map(pacientes.map((p) => [p.id, `${p.nombre} ${p.apellidos}`.trim()]));

      const csv = construirCsvAuditoria(
        registros.map((r) => ({
          fecha: formatearFechaHora(r.createdAt.toISOString()),
          usuario: nombreUsuario(r.usuario),
          accion: CATALOGO_ACCIONES[r.accion]?.etiqueta || r.accion,
          entidad: r.entidad,
          sujeto: r.entidad === 'Paciente'
            ? nombrePaciente.get(r.entidadId || '') || '(paciente eliminado)'
            : r.entidadId || '',
          detalle: r.detalle || '',
        }))
      );

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'AUDITORIA_EXPORTADA',
        entidad: 'Auditoria',
        detalle: `Exportación CSV de ${registros.length} eventos${total > registros.length ? ` (limitado a ${MAX_FILAS_CSV} de ${total})` : ''}. ${describirFiltros(filtros, 1)}`,
      });

      const sello = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      return new NextResponse(`\ufeff${csv}`, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="auditoria-clinica-${sello}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // ================== LISTADO + INDICADORES ==================
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const pagina = Math.min(Math.max(1, Number.isNaN(paginaBruta) ? 1 : paginaBruta), paginas);

    const [registros, porAccion, porUsuario, fichasPorUsuario, porPacienteUsuario, usuariosCuentas] =
      await Promise.all([
        prisma.logAuditoria.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (pagina - 1) * POR_PAGINA,
          take: POR_PAGINA,
          include: { usuario: { select: { nombre: true, apellidos: true } } },
        }),
        prisma.logAuditoria.groupBy({ by: ['accion'], where, _count: { _all: true } }),
        prisma.logAuditoria.groupBy({
          by: ['usuarioId'],
          where,
          _count: { _all: true },
          orderBy: { _count: { usuarioId: 'desc' } },
          take: 8,
        }),
        prisma.logAuditoria.groupBy({
          by: ['usuarioId'],
          where: { ...where, accion: 'FICHA_CONSULTADA' },
          _count: { _all: true },
        }),
        prisma.logAuditoria.groupBy({
          by: ['entidadId', 'usuarioId'],
          where: { ...where, entidad: 'Paciente' },
          _count: { _all: true },
          _max: { createdAt: true },
        }),
        prisma.usuario.findMany({
          select: { id: true, nombre: true, apellidos: true, activo: true },
          orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
        }),
      ]);

    // Tira de actividad: últimos 14 días dentro del rango filtrado.
    const ahora = Date.now();
    const limite14 = new Date(ahora - 14 * 24 * 60 * 60 * 1000);
    const ventanaDesde = !desde || desde < limite14 ? limite14 : desde;
    const ventanaHasta = !hasta || hasta.getTime() > ahora ? new Date(ahora) : hasta;
    const dias: { fecha: string; total: number; fichas: number }[] = [];
    if (ventanaDesde <= ventanaHasta) {
      const recientes = await prisma.logAuditoria.findMany({
        where: { ...where, createdAt: { gte: ventanaDesde, lte: ventanaHasta } },
        select: { createdAt: true, accion: true },
      });
      const mapa = new Map<string, { total: number; fichas: number }>();
      for (const r of recientes) {
        const clave = claveDia(r.createdAt.toISOString());
        const dia = mapa.get(clave) || { total: 0, fichas: 0 };
        dia.total += 1;
        if (r.accion === 'FICHA_CONSULTADA') dia.fichas += 1;
        mapa.set(clave, dia);
      }
      for (let i = 13; i >= 0; i -= 1) {
        const d = new Date(ventanaHasta.getTime() - i * 24 * 60 * 60 * 1000);
        const clave = d.toISOString().slice(0, 10);
        const info = mapa.get(clave);
        if (info || i === 0) {
          dias.push({ fecha: clave, total: info?.total || 0, fichas: info?.fichas || 0 });
        }
      }
    }

    // Nombres de pacientes de la página (y de los tops).
    const idsPacientes = [
      ...new Set([
        ...registros.filter((r) => r.entidad === 'Paciente' && r.entidadId).map((r) => r.entidadId as string),
        ...porPacienteUsuario.map((g) => g.entidadId).filter((x): x is string => Boolean(x)),
        ...(pacienteId ? [pacienteId] : []),
      ]),
    ];
    const pacientes = idsPacientes.length
      ? await prisma.paciente.findMany({
          where: { id: { in: idsPacientes } },
          select: { id: true, nombre: true, apellidos: true, numHistoria: true },
        })
      : [];
    const nombrePaciente = new Map(
      pacientes.map((p) => [p.id, { nombre: `${p.nombre} ${p.apellidos}`.trim(), numHistoria: p.numHistoria }])
    );

    // Nombres de usuarios para los tops y el rastro.
    const idsUsuarios = [
      ...new Set([
        ...porUsuario.map((g) => g.usuarioId).filter((x): x is string => Boolean(x)),
        ...porPacienteUsuario.map((g) => g.usuarioId).filter((x): x is string => Boolean(x)),
      ]),
    ];
    const usuariosTop = idsUsuarios.length
      ? await prisma.usuario.findMany({
          where: { id: { in: idsUsuarios } },
          select: { id: true, nombre: true, apellidos: true },
        })
      : [];
    const nombreUsuarioPorId = new Map(usuariosTop.map((u) => [u.id, `${u.nombre} ${u.apellidos || ''}`.trim()]));
    const fichasPorUsuarioMap = new Map(
      fichasPorUsuario.map((g) => [g.usuarioId || '', g._count._all])
    );

    // Indicadores (respetan los filtros activos).
    const contar = (codigo: string) =>
      porAccion.find((g) => g.accion === codigo)?._count._all || 0;
    const usuariosGrupo = await prisma.logAuditoria.groupBy({
      by: ['usuarioId'],
      where,
      _count: { _all: true },
    });
    const indicadores = {
      total,
      fichasConsultadas: contar('FICHA_CONSULTADA'),
      loginsOk: contar('LOGIN_OK'),
      loginsError: contar('LOGIN_ERROR'),
      accesosDenegados: contar('ACCESO_DENEGADO'),
      pdfsDescargados: contar('CONSENT_PDF_DESCARGADO'),
      bloqueosInactividad: contar('BLOQUEO_INACTIVIDAD'),
      usuariosDistintos: new Set(
        usuariosGrupo.map((g) => g.usuarioId).filter((x): x is string => Boolean(x))
      ).size,
    };

    const topUsuarios = porUsuario.map((g) => ({
      usuarioId: g.usuarioId || '',
      nombre: g.usuarioId ? nombreUsuarioPorId.get(g.usuarioId) || '(usuario eliminado)' : '(sin usuario / sistema)',
      total: g._count._all,
      fichas: fichasPorUsuarioMap.get(g.usuarioId || '') || 0,
    }));

    // Top pacientes: nº de eventos, usuarios distintos y último acceso.
    const pacientesAcum = new Map<
      string,
      { total: number; usuarios: Set<string>; ultimo: Date | null }
    >();
    for (const g of porPacienteUsuario) {
      if (!g.entidadId) continue;
      const item =
        pacientesAcum.get(g.entidadId) || { total: 0, usuarios: new Set<string>(), ultimo: null };
      item.total += g._count._all;
      if (g.usuarioId) item.usuarios.add(g.usuarioId);
      const fecha = g._max.createdAt;
      if (fecha && (!item.ultimo || fecha > item.ultimo)) item.ultimo = fecha;
      pacientesAcum.set(g.entidadId, item);
    }
    const topPacientes = [...pacientesAcum.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 8)
      .map(([id, info]) => ({
        pacienteId: id,
        nombre: nombrePaciente.get(id)?.nombre || '(paciente eliminado)',
        numHistoria: nombrePaciente.get(id)?.numHistoria || null,
        total: info.total,
        usuariosDistintos: info.usuarios.size,
        ultimoAcceso: info.ultimo ? info.ultimo.toISOString() : null,
        usuariosIds: [...info.usuarios],
      }));

    // Rastro de acceso de UN paciente (el escenario del inspector).
    let rastroPaciente: {
      nombre: string;
      numHistoria: string | null;
      total: number;
      usuariosDistintos: number;
      ultimo: { usuario: string; fecha: string } | null;
      usuarios: { usuario: string; total: number; ultimaFecha: string }[];
    } | null = null;
    if (pacienteId) {
      const acumulado = pacientesAcum.get(pacienteId);
      const parejas = porPacienteUsuario.filter((g) => g.entidadId === pacienteId);
      const usuariosRastro = parejas
        .filter((g) => g.usuarioId)
        .map((g) => ({
          usuario: nombreUsuarioPorId.get(g.usuarioId as string) || '(usuario eliminado)',
          total: g._count._all,
          ultimaFecha: (g._max.createdAt as Date).toISOString(),
        }))
        .sort((a, b) => b.total - a.total);
      const ultimo = usuariosRastro.length
        ? usuariosRastro.reduce((a, b) => (b.ultimaFecha > a.ultimaFecha ? b : a))
        : null;
      rastroPaciente = {
        nombre: nombrePaciente.get(pacienteId)?.nombre || '(paciente eliminado)',
        numHistoria: nombrePaciente.get(pacienteId)?.numHistoria || null,
        total: acumulado?.total || 0,
        usuariosDistintos: acumulado?.usuarios.size || 0,
        ultimo: ultimo ? { usuario: ultimo.usuario, fecha: ultimo.ultimaFecha } : null,
        usuarios: usuariosRastro,
      };
    }

    // Meta-auditoría: la consulta del propio registro queda registrada.
    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'AUDITORIA_CONSULTADA',
      entidad: 'Auditoria',
      detalle: describirFiltros(filtros, pagina),
    });

    return NextResponse.json({
      ok: true,
      total,
      pagina,
      paginas,
      porPagina: POR_PAGINA,
      eventos: registros.map((r) => ({
        id: r.id,
        fecha: r.createdAt.toISOString(),
        usuarioId: r.usuarioId,
        usuario: nombreUsuario(r.usuario),
        accion: r.accion,
        categoria: CATALOGO_ACCIONES[r.accion]?.categoria || 'sistema',
        entidad: r.entidad,
        entidadId: r.entidadId,
        sujeto: r.entidad === 'Paciente'
          ? nombrePaciente.get(r.entidadId || '')?.nombre || '(paciente eliminado)'
          : r.entidadId || '',
        detalle: r.detalle || '',
      })),
      indicadores,
      topUsuarios,
      topPacientes,
      porDia: dias,
      rastroPaciente,
      catalogo: catalogoOrdenado().map((a) => ({
        codigo: a.codigo,
        etiqueta: a.def.etiqueta,
        categoria: a.def.categoria,
      })),
      usuariosFiltro: usuariosCuentas.map((u) => ({
        id: u.id,
        nombre: `${u.nombre} ${u.apellidos || ''}`.trim(),
        activo: u.activo,
      })),
      rango: { desde: desde?.toISOString() || null, hasta: hasta?.toISOString() || null },
    });
  } catch (error) {
    console.error('GET /api/auditoria error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al consultar el registro de auditoría.' },
      { status: 500 }
    );
  }
}
