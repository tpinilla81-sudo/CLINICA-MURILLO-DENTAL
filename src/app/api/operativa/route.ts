import { NextRequest, NextResponse } from 'next/server';
import { EstadoSolicitud, TipoAusencia } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Operativa (Pilares 05, 06 y 07): cierres de empresa, stock, laboratorio y
 * auditoría. La versión anterior solo sabía crear "staff" del modelo inglés:
 * la página enviaba tipoAccion CIERRE_EMPRESA y STOCK y la API respondía
 * "Acción operativa no reconocida" — los cierres y el stock no se guardaban
 * en ninguna parte. Ahora todo se persiste de verdad.
 */

function recortar(valor: unknown, max = 240): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

function fechaDe(valor: unknown, finDelDia = false): Date | null {
  const bruto = recortar(valor, 30);
  if (!bruto) return null;
  const d = new Date(bruto.length <= 10 ? `${bruto}T${finDelDia ? '23:59:59' : '00:00:00'}` : bruto);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'operativa' });
  if (!auth.ok) return auth.respuesta;

  try {
    const [cierres, ausencias, stock, trabajosLab, logs] = await Promise.all([
      prisma.cierreEmpresa.findMany({
        orderBy: { fechaInicio: 'desc' },
        take: 100,
        include: { clinica: { select: { id: true, nombre: true } } },
      }),
      prisma.ausenciaPersonal.findMany({
        orderBy: { fechaInicio: 'desc' },
        take: 100,
        include: { usuario: { select: { id: true, nombre: true, apellidos: true } } },
      }),
      prisma.itemStock.findMany({
        orderBy: [{ categoria: 'asc' }, { nombre: 'asc' }],
        take: 200,
      }),
      prisma.trabajoLaboratorio.findMany({
        orderBy: { fechaEnvio: 'desc' },
        take: 200,
      }),
      prisma.logAuditoria.findMany({
        orderBy: { createdAt: 'desc' },
        take: 200,
        include: { usuario: { select: { nombre: true, apellidos: true } } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      cierres: cierres.map((c) => ({
        id: c.id,
        titulo: c.titulo,
        fechaInicio: c.fechaInicio.toISOString(),
        fechaFin: c.fechaFin.toISOString(),
        bloqueaAgenda: c.bloqueaAgenda,
        pausaWhatsapp: c.pausaWhatsapp,
        clinica: c.clinica ? { id: c.clinica.id, nombre: c.clinica.nombre } : null,
      })),
      ausencias: ausencias.map((a) => ({
        id: a.id,
        usuario: a.usuario ? `${a.usuario.nombre} ${a.usuario.apellidos}`.trim() : '—',
        tipo: a.tipo,
        fechaInicio: a.fechaInicio.toISOString(),
        fechaFin: a.fechaFin.toISOString(),
        estado: a.estado,
        motivo: a.motivo,
      })),
      stock: stock.map((s) => ({
        id: s.id,
        referencia: s.referencia,
        nombre: s.nombre,
        categoria: s.categoria,
        cantidadActual: s.cantidadActual,
        stockMinimo: s.stockMinimo,
        loteActual: s.loteActual,
        fechaCaducidad: s.fechaCaducidad ? s.fechaCaducidad.toISOString() : null,
        clinicaId: s.clinicaId,
      })),
      trabajosLab: trabajosLab.map((t) => ({
        id: t.id,
        laboratorioNombre: t.laboratorioNombre,
        tipoTrabajo: t.tipoTrabajo,
        piezaOArcada: t.piezaOArcada,
        estado: t.estado,
        fechaEnvio: t.fechaEnvio.toISOString(),
        fechaPrevista: t.fechaPrevista ? t.fechaPrevista.toISOString() : null,
        costeEstimado: t.costeEstimado ? Number(t.costeEstimado) : null,
      })),
      logs: logs.map((l) => ({
        id: l.id,
        accion: l.accion,
        entidad: l.entidad,
        entidadId: l.entidadId,
        detalle: l.detalle,
        usuario: l.usuario ? `${l.usuario.nombre} ${l.usuario.apellidos}`.trim() : null,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/operativa error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar el estado operativo.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'operativa' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const accion = recortar(body.tipoAccion ?? body.action, 40).toUpperCase();

    if (accion === 'CIERRE_EMPRESA' || accion === 'CIERRE') {
      const titulo = recortar(body.titulo, 120);
      const fechaInicio = fechaDe(body.fechaInicio);
      const fechaFin = fechaDe(body.fechaFin, true);

      if (!titulo || !fechaInicio || !fechaFin) {
        return NextResponse.json(
          { ok: false, error: 'Indica título y fechas de inicio y fin del cierre.' },
          { status: 400 }
        );
      }
      if (fechaFin < fechaInicio) {
        return NextResponse.json(
          { ok: false, error: 'La fecha de fin no puede ser anterior a la de inicio.' },
          { status: 400 }
        );
      }

      const creado = await prisma.cierreEmpresa.create({
        data: {
          titulo,
          fechaInicio,
          fechaFin,
          bloqueaAgenda: body.bloqueaAgenda !== false,
          pausaWhatsapp: body.pausaWhatsapp !== false,
          notas: recortar(body.notas) || null,
          clinicaId: recortar(body.clinicaId, 60) || null,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'CIERRE_CREADO',
        entidad: 'CierreEmpresa',
        entidadId: creado.id,
        detalle: `«${titulo}» del ${fechaInicio.toLocaleDateString('es-ES')} al ${fechaFin.toLocaleDateString('es-ES')}.`,
      });

      return NextResponse.json({ ok: true, cierre: { id: creado.id } }, { status: 201 });
    }

    if (accion === 'STOCK') {
      const referencia = recortar(body.referencia, 40).toUpperCase();
      const nombre = recortar(body.nombre, 120);
      const categoria = recortar(body.categoria, 60) || 'General';
      const cantidadActual = Math.max(0, Math.floor(Number(body.cantidadActual) || 0));
      const stockMinimo = Math.max(0, Math.floor(Number(body.stockMinimo) || 0));
      const fechaCaducidad = fechaDe(body.fechaCaducidad);

      if (!referencia || !nombre) {
        return NextResponse.json(
          { ok: false, error: 'Indica la referencia y el nombre del artículo.' },
          { status: 400 }
        );
      }

      const guardado = await prisma.itemStock.upsert({
        where: { referencia },
        update: {
          nombre,
          categoria,
          cantidadActual,
          stockMinimo,
          loteActual: recortar(body.loteActual, 40) || undefined,
          fechaCaducidad,
        },
        create: {
          referencia,
          nombre,
          categoria,
          cantidadActual,
          stockMinimo,
          loteActual: recortar(body.loteActual, 40) || null,
          fechaCaducidad,
          clinicaId: recortar(body.clinicaId, 60) || null,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'STOCK_ACTUALIZADO',
        entidad: 'ItemStock',
        entidadId: guardado.id,
        detalle: `${referencia} · ${nombre}: ${cantidadActual} uds. (mín. ${stockMinimo}).`,
      });

      return NextResponse.json({ ok: true, item: { id: guardado.id } }, { status: 201 });
    }

    if (accion === 'LABORATORIO' || accion === 'LAB') {
      const laboratorioNombre = recortar(body.laboratorioNombre, 120);
      const tipoTrabajo = recortar(body.tipoTrabajo, 120);
      if (!laboratorioNombre || !tipoTrabajo) {
        return NextResponse.json(
          { ok: false, error: 'Indica el laboratorio y el tipo de trabajo.' },
          { status: 400 }
        );
      }

      const creado = await prisma.trabajoLaboratorio.create({
        data: {
          laboratorioNombre,
          tipoTrabajo,
          piezaOArcada: recortar(body.piezaOArcada, 60) || null,
          fechaPrevista: fechaDe(body.fechaPrevista),
          estado: recortar(body.estado, 30) || 'ENVIADO',
          costeEstimado:
            Number.isFinite(Number(body.costeEstimado)) && Number(body.costeEstimado) >= 0
              ? Number(body.costeEstimado)
              : null,
          clinicaId: recortar(body.clinicaId, 60) || null,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'LAB_REGISTRADO',
        entidad: 'TrabajoLaboratorio',
        entidadId: creado.id,
        detalle: `${laboratorioNombre} · ${tipoTrabajo}.`,
      });

      return NextResponse.json({ ok: true, trabajo: { id: creado.id } }, { status: 201 });
    }

    if (accion === 'AUSENCIA') {
      const usuarioId = recortar(body.usuarioId, 60);
      const tipoRaw = recortar(body.tipo, 30).toUpperCase();
      const tipo = Object.values(TipoAusencia).includes(tipoRaw as TipoAusencia)
        ? (tipoRaw as TipoAusencia)
        : TipoAusencia.VACACIONES;
      const fechaInicio = fechaDe(body.fechaInicio);
      const fechaFin = fechaDe(body.fechaFin, true);

      if (!usuarioId || !fechaInicio || !fechaFin || fechaFin < fechaInicio) {
        return NextResponse.json(
          { ok: false, error: 'Indica el profesional y el rango de fechas de la ausencia.' },
          { status: 400 }
        );
      }

      const usuario = await prisma.usuario.findUnique({
        where: { id: usuarioId },
        select: { id: true, nombre: true },
      });
      if (!usuario) {
        return NextResponse.json(
          { ok: false, error: 'El profesional indicado no existe.' },
          { status: 404 }
        );
      }

      const estadoRaw = recortar(body.estado, 20).toUpperCase();
      const creado = await prisma.ausenciaPersonal.create({
        data: {
          usuarioId,
          tipo,
          fechaInicio,
          fechaFin,
          estado: Object.values(EstadoSolicitud).includes(estadoRaw as EstadoSolicitud)
            ? (estadoRaw as EstadoSolicitud)
            : EstadoSolicitud.PENDIENTE,
          motivo: recortar(body.motivo, 200) || null,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'AUSENCIA_CREADA',
        entidad: 'AusenciaPersonal',
        entidadId: creado.id,
        detalle: `Ausencia de ${usuario.nombre} (${tipo}).`,
      });

      return NextResponse.json({ ok: true, ausencia: { id: creado.id } }, { status: 201 });
    }

    if (accion === 'AUSENCIA_ESTADO') {
      const id = recortar(body.id, 60);
      const estadoRaw = recortar(body.estado, 20).toUpperCase();
      if (!id || !Object.values(EstadoSolicitud).includes(estadoRaw as EstadoSolicitud)) {
        return NextResponse.json(
          { ok: false, error: 'Indica la ausencia y un estado válido (PENDIENTE/APROBADA/RECHAZADA).' },
          { status: 400 }
        );
      }
      const actualizada = await prisma.ausenciaPersonal.update({
        where: { id },
        data: { estado: estadoRaw as EstadoSolicitud },
      });
      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'AUSENCIA_CREADA',
        entidad: 'AusenciaPersonal',
        entidadId: id,
        detalle: `Estado de la ausencia → ${actualizada.estado}.`,
      });
      return NextResponse.json({ ok: true, ausencia: { id: actualizada.id } });
    }

    return NextResponse.json(
      { ok: false, error: 'Acción operativa no reconocida.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('POST /api/operativa error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al procesar la acción operativa.' },
      { status: 500 }
    );
  }
}
