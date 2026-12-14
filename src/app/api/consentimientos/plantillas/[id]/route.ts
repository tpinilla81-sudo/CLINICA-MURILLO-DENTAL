import { NextRequest, NextResponse } from 'next/server';
import { EstadoSesionConsentimiento } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { comoJson, normalizarDefinicionCampos, normalizarMapeoHuecos, normalizarPalabrasClave, recortar } from '@/lib/consentimientos';
import { validarBytesPdf } from '@/lib/consentimientosPdf';
import { MAX_PDF_BYTES } from '@/lib/consentimientos';
import { preprocesarPdfPlantilla } from '@/lib/preprocesadoPlantilla';

/**
 * Gestión de una plantilla de consentimiento (solo GESTOR).
 *
 * - PATCH  { nombre?, descripcion?, activo?, version?, definicionCampos?,
 *            pdfBase64? } — pdfBase64 reemplaza el PDF: se PRE-PROCESA
 *           (formulario aplanado + normalización + análisis de texto) y se
 *           guardan los huecos auto-propuestos del documento nuevo;
 *           sube la versión para dejar constancia del cambio.
 * - DELETE → 409 si ya se ha usado en consentimientos firmados (trazabilidad
 *            RGPD: los PDF firmados ya emitidos referencian su plantilla);
 *            en su lugar se puede DESACTIVAR (activo=false).
 */

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;

    const plantilla = await prisma.plantillaConsentimiento.findUnique({
      where: { id },
      select: { id: true, nombre: true, version: true, pdfPaginas: true, definicionCampos: true },
    });
    if (!plantilla) {
      return NextResponse.json(
        { ok: false, error: 'La plantilla indicada no existe.' },
        { status: 404 }
      );
    }

    const datos: Record<string, unknown> = {};
    const detalles: string[] = [];

    if ('nombre' in body) {
      const nombre = recortar(body.nombre, 120);
      if (!nombre) {
        return NextResponse.json({ ok: false, error: 'El nombre no puede quedar vacío.' }, { status: 400 });
      }
      const choca = await prisma.plantillaConsentimiento.findFirst({
        where: { nombre, id: { not: id } },
        select: { id: true },
      });
      if (choca) {
        return NextResponse.json(
          { ok: false, error: `Ya existe otra plantilla llamada «${nombre}».` },
          { status: 409 }
        );
      }
      datos.nombre = nombre;
      detalles.push('renombrada');
    }
    if ('descripcion' in body) {
      datos.descripcion = recortar(body.descripcion, 300) || null;
    }
    if (typeof body.activo === 'boolean') {
      datos.activo = body.activo;
      detalles.push(body.activo ? 'activada' : 'desactivada');
    }
    if ('version' in body) {
      const version = Number(body.version);
      if (Number.isInteger(version) && version >= 1) datos.version = version;
    }
    if ('definicionCampos' in body) {
      const def = normalizarDefinicionCampos(body.definicionCampos);
      if (!def.ok) {
        return NextResponse.json({ ok: false, error: def.error }, { status: 400 });
      }
      datos.definicionCampos = def.campos;
      detalles.push(`${def.campos.length} campos clínicos`);
    }
    if ('palabrasClave' in body) {
      const palabras = normalizarPalabrasClave(body.palabrasClave);
      if (!palabras.ok) {
        return NextResponse.json({ ok: false, error: palabras.error }, { status: 400 });
      }
      datos.palabrasClave = comoJson(palabras.palabras);
      detalles.push(
        palabras.palabras.length
          ? `palabras clave: ${palabras.palabras.join(', ')}`
          : 'sin palabras clave'
      );
    }
    if (typeof body.pdfBase64 === 'string' && body.pdfBase64) {
      const bytesPdf = new Uint8Array(Buffer.from(body.pdfBase64, 'base64'));
      const valida = validarBytesPdf(bytesPdf, MAX_PDF_BYTES);
      if (!valida.ok) {
        return NextResponse.json({ ok: false, error: valida.error }, { status: 400 });
      }
      // PRE-PROCESADO del PDF de reemplazo (mismo pipeline que al subirlo):
      // aplanado del formulario interactivo + normalización + análisis del
      // texto con los campos clínicos que apliquen: los NUEVOS si vienen en
      // esta misma petición (se procesan antes en el cuerpo), o los que ya
      // tenía la plantilla.
      const defFuente = datos.definicionCampos ?? plantilla.definicionCampos;
      const defActual = normalizarDefinicionCampos(defFuente);
      const clavesClinicas = (defActual.ok ? defActual.campos : []).map((c) => c.clave);
      let pre: Awaited<ReturnType<typeof preprocesarPdfPlantilla>>;
      try {
        pre = await preprocesarPdfPlantilla(
          bytesPdf,
          (defActual.ok ? defActual.campos : []).map((c) => ({ clave: c.clave, etiqueta: c.etiqueta }))
        );
      } catch {
        return NextResponse.json(
          { ok: false, error: 'El PDF de reemplazo no se pudo leer como PDF válido.' },
          { status: 400 }
        );
      }
      // el mapeo auto-propuesto pasa la MISMA validación que el guardado manual
      const mapaAuto = normalizarMapeoHuecos(pre.propuestas, {
        pdfPaginas: pre.paginas,
        clavesClinicas,
      });
      const huecosAuto = mapaAuto.ok ? mapaAuto.huecos : [];

      datos.pdfData = Buffer.from(pre.bytes);
      datos.pdfPaginas = pre.paginas;
      // Al sustituir el documento se incrementa la versión automáticamente.
      datos.version = plantilla.version + 1;
      // El PDF nuevo tiene otra maquetación: en lugar de dejarlo sin huecos,
      // el pre-procesado propone los suyos propios (el gestor los revisa en
      // «Huecos» como siempre; si el PDF es un escaneo sin texto → sin mapeo).
      datos.mapeoHuecos = huecosAuto.length ? comoJson(huecosAuto) : null;
      datos.informeDeteccion = comoJson({
        ...pre.informe,
        aplanados: pre.aplanados,
        avisos: pre.avisos,
      });
      detalles.push(
        `PDF reemplazado y tratado (${pre.paginas} pág., v${plantilla.version + 1}; ${huecosAuto.length} huecos detectados${
          pre.aplanados ? `, ${pre.aplanados} campos aplanados` : ''
        }${
          pre.informe.verificados
            ? `, ${pre.informe.verificados.ok}/${pre.informe.verificados.total} ristras verificadas`
            : ''
        })`
      );
    }

    if ('mapeoHuecos' in body) {
      if (body.mapeoHuecos === null || body.mapeoHuecos === '' ||
          (Array.isArray(body.mapeoHuecos) && body.mapeoHuecos.length === 0)) {
        datos.mapeoHuecos = null;
        detalles.push('huecos del PDF retirados');
      } else {
        const def = normalizarDefinicionCampos(plantilla.definicionCampos);
        // si el PDF se sustituye en la misma petición, el mapeo se valida
        // contra las páginas del documento NUEVO
        const mapa = normalizarMapeoHuecos(body.mapeoHuecos, {
          pdfPaginas: (datos.pdfPaginas as number) ?? plantilla.pdfPaginas,
          clavesClinicas: (def.ok ? def.campos : []).map((c) => c.clave),
        });
        if (!mapa.ok) {
          return NextResponse.json({ ok: false, error: mapa.error }, { status: 400 });
        }
        datos.mapeoHuecos = comoJson(mapa.huecos);
        detalles.push(`${mapa.huecos.length} huecos marcados en el PDF`);
      }
    }

    if (Object.keys(datos).length === 0) {
      return NextResponse.json({ ok: false, error: 'Nada que actualizar.' }, { status: 400 });
    }

    const actualizada = await prisma.plantillaConsentimiento.update({
      where: { id },
      data: datos,
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        version: true,
        activo: true,
        definicionCampos: true,
        palabrasClave: true,
        mapeoHuecos: true,
        informeDeteccion: true,
        pdfPaginas: true,
        createdAt: true,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_PLANTILLA_ACTUALIZADA',
      entidad: 'PlantillaConsentimiento',
      entidadId: id,
      detalle: `Plantilla «${actualizada.nombre}» actualizada${detalles.length ? `: ${detalles.join(', ')}` : ''}.`,
    });

    return NextResponse.json({ ok: true, plantilla: actualizada });
  } catch (error) {
    console.error('PATCH /api/consentimientos/plantillas/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar la plantilla.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;

    const plantilla = await prisma.plantillaConsentimiento.findUnique({
      where: { id },
      select: { nombre: true },
    });
    if (!plantilla) {
      return NextResponse.json(
        { ok: false, error: 'La plantilla indicada no existe.' },
        { status: 404 }
      );
    }

    // Borrado coherente con la trazabilidad RGPD:
    //  - BLOQUEA si hay consentimientos FIRMADOS con esta plantilla (los PDF
    //    ya emitidos la referencian).
    //  - BLOQUEA si la plantilla está pendiente en alguna tanda VIVA
    //    (PENDIENTE/EN_CURSO) o en una COMPLETADA (registro de la tanda).
    //  - Si solo la usaron tandas ANULADAS/EXPIRADAS sin firmas, sus items se
    //    borran con la plantilla (no son registros probatorios).
    const firmados = await prisma.sesionConsentimientoItem.count({
      where: { plantillaId: id, estado: 'FIRMADO' },
    });
    const enTandasVivas = await prisma.sesionConsentimientoItem.count({
      where: {
        plantillaId: id,
        sesion: {
          estado: {
            in: [EstadoSesionConsentimiento.PENDIENTE, EstadoSesionConsentimiento.EN_CURSO, EstadoSesionConsentimiento.COMPLETADA],
          },
        },
      },
    });
    if (firmados > 0 || enTandasVivas > 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            (firmados > 0
              ? 'No se puede borrar: ya hay consentimientos FIRMADOS con esta plantilla. '
              : 'No se puede borrar: la plantilla está en una tanda de firmas activa o en una tanda ya completada. ') +
            'Desactívala para dejar de ofrecerla sin perder la trazabilidad.',
        },
        { status: 409 }
      );
    }

    await prisma.sesionConsentimientoItem.deleteMany({ where: { plantillaId: id } });
    await prisma.plantillaConsentimiento.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_PLANTILLA_ELIMINADA',
      entidad: 'PlantillaConsentimiento',
      entidadId: id,
      detalle: `Plantilla «${plantilla.nombre}» eliminada (nunca produjo firmas).`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/consentimientos/plantillas/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo eliminar la plantilla.' },
      { status: 500 }
    );
  }
}
