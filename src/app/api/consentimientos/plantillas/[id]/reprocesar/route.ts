import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { comoJson, normalizarDefinicionCampos, normalizarMapeoHuecos } from '@/lib/consentimientos';
import { preprocesarPdfPlantilla } from '@/lib/preprocesadoPlantilla';

/**
 * Re-TRATAMIENTO de una plantilla ya guardada (solo GESTOR): aplica al
 * documento almacenado el MISMO sistema que corre al subir un PDF —
 * aplanado/retirada del formulario interactivo, conversión de campos y líneas
 * de relleno a ristras estándar «____», normalización de puntos/rayas,
 * detección de huecos y verificación de que cada ristra quedó en su sitio.
 *
 * Sirve para incorporar a las plantillas subidas ANTES de que existiera el
 * sistema (o re-tras una mejora del tratamiento) sin volver a subir el
 * archivo. La versión NO sube: es el mismo documento, mejor tratado.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;
    const plantilla = await prisma.plantillaConsentimiento.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        version: true,
        pdfData: true,
        definicionCampos: true,
      },
    });
    if (!plantilla) {
      return NextResponse.json(
        { ok: false, error: 'La plantilla indicada no existe.' },
        { status: 404 }
      );
    }

    const def = normalizarDefinicionCampos(plantilla.definicionCampos);
    const camposClinicos = def.ok ? def.campos : [];

    const pre = await preprocesarPdfPlantilla(
      new Uint8Array(plantilla.pdfData),
      camposClinicos.map((c) => ({ clave: c.clave, etiqueta: c.etiqueta }))
    );

    // el mapeo auto-propuesto pasa la MISMA validación que el guardado manual
    const mapaAuto = normalizarMapeoHuecos(pre.propuestas, {
      pdfPaginas: pre.paginas,
      clavesClinicas: camposClinicos.map((c) => c.clave),
    });
    const huecosAuto = mapaAuto.ok ? mapaAuto.huecos : [];

    const actualizada = await prisma.plantillaConsentimiento.update({
      where: { id },
      data: {
        pdfData: Buffer.from(pre.bytes),
        pdfPaginas: pre.paginas,
        ...(huecosAuto.length ? { mapeoHuecos: comoJson(huecosAuto) } : {}),
        informeDeteccion: comoJson({
          ...pre.informe,
          aplanados: pre.aplanados,
          avisos: pre.avisos,
        }),
      },
      select: {
        id: true,
        nombre: true,
        version: true,
        activo: true,
        mapeoHuecos: true,
        informeDeteccion: true,
        pdfPaginas: true,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_PLANTILLA_REPROCESADA',
      entidad: 'PlantillaConsentimiento',
      entidadId: id,
      detalle:
        `Plantilla «${plantilla.nombre}» re-tratada con el sistema de documentos ` +
        `(${pre.paginas} pág.; ${huecosAuto.length} huecos detectados` +
        `${pre.informe.verificados ? `, ${pre.informe.verificados.ok}/${pre.informe.verificados.total} ristras verificadas` : ''}).`,
    });

    return NextResponse.json({
      ok: true,
      plantilla: actualizada,
      analisis: {
        huecos: huecosAuto.length,
        informe: pre.informe,
        aplanados: pre.aplanados,
        avisos: pre.avisos,
      },
    });
  } catch (error) {
    console.error('POST /api/consentimientos/plantillas/[id]/reprocesar error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo re-tratar la plantilla.' },
      { status: 500 }
    );
  }
}
