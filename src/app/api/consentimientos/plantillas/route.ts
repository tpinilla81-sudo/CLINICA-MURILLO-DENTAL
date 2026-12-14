import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  MAX_PDF_BYTES,
  comoJson,
  normalizarDefinicionCampos,
  normalizarMapeoHuecos,
  normalizarPalabrasClave,
  recortar,
} from '@/lib/consentimientos';
import { validarBytesPdf } from '@/lib/consentimientosPdf';
import { preprocesarPdfPlantilla } from '@/lib/preprocesadoPlantilla';

/**
 * Plantillas de consentimientos informados (PDF base limpio en BYTEA).
 *
 * - GET  ?todas=1 → listado de plantillas (SIN los bytes del PDF, solo
 *        metadatos + nº de firmas históricas). Cualquier usuario con sección
 *        pacientes necesita ver las activas para preparar tandas; ?todas=1
 *        (incluye desactivadas) es solo para GESTOR.
 * - POST (GESTOR) → alta de plantilla: { nombre, descripcion?, version?,
 *        definicionCampos (JSON array o string), palabrasClave? (texto CSV o
 *        lista; activan la sugerencia automática desde la agenda), pdfBase64 }.
 *        El PDF se PRE-PROCESA antes de guardarlo: se aplana su formulario
 *        interactivo si lo trae, se normaliza (garantía de que pdf-lib podrá
 *        rellenarlo) y se ANALIZA su texto para proponer los huecos en el
 *        alta: la plantilla nace con el mapeo ya guardado y el gestor solo lo
 *        revisa. Los campos clínicos opcionales se definen aquí para que
 *        recepción los rellene antes de la tablet.
 */

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const todas = req.nextUrl.searchParams.get('todas') === '1' && auth.sesion.rol === 'GESTOR';

    const plantillas = await prisma.plantillaConsentimiento.findMany({
      where: todas ? {} : { activo: true },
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
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });

    // Nº de consentimientos firmados por plantilla (para avisar al desactivar).
    const firmas = await prisma.sesionConsentimientoItem.groupBy({
      by: ['plantillaId'],
      where: { estado: 'FIRMADO' },
      _count: { plantillaId: true },
    });
    const firmasPorPlantilla = new Map(firmas.map((f) => [f.plantillaId, f._count.plantillaId]));

    return NextResponse.json({
      ok: true,
      plantillas: plantillas.map((p) => ({
        ...p,
        firmasHistoricas: firmasPorPlantilla.get(p.id) || 0,
      })),
    });
  } catch (error) {
    console.error('GET /api/consentimientos/plantillas error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar las plantillas de consentimientos.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nombre = recortar(body.nombre, 120);
    const descripcion = recortar(body.descripcion, 300) || null;
    const version =
      Number.isInteger(Number(body.version)) && Number(body.version) >= 1
        ? Number(body.version)
        : 1;
    const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64 : '';

    if (!nombre) {
      return NextResponse.json(
        { ok: false, error: 'Ponle un nombre a la plantilla (ej. «Anestesia local»).' },
        { status: 400 }
      );
    }
    if (!pdfBase64) {
      return NextResponse.json(
        { ok: false, error: 'Falta el archivo PDF de la plantilla.' },
        { status: 400 }
      );
    }

    let bytesPdf: Uint8Array;
    try {
      bytesPdf = new Uint8Array(Buffer.from(pdfBase64, 'base64'));
    } catch {
      return NextResponse.json(
        { ok: false, error: 'El PDF subido no se pudo decodificar.' },
        { status: 400 }
      );
    }

    const valida = validarBytesPdf(bytesPdf, MAX_PDF_BYTES);
    if (!valida.ok) {
      return NextResponse.json({ ok: false, error: valida.error }, { status: 400 });
    }

    // PRE-PROCESADO en el servidor antes de guardar: aplanado del formulario
    // interactivo, normalización y análisis del texto → huecos propuestos.
    const def = normalizarDefinicionCampos(body.definicionCampos);
    if (!def.ok) {
      return NextResponse.json({ ok: false, error: def.error }, { status: 400 });
    }
    let pre: Awaited<ReturnType<typeof preprocesarPdfPlantilla>>;
    try {
      pre = await preprocesarPdfPlantilla(
        bytesPdf,
        def.campos.map((c) => ({ clave: c.clave, etiqueta: c.etiqueta }))
      );
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error:
            'El archivo no se pudo leer como PDF válido. Exporta de nuevo el consentimiento a PDF limpio.',
        },
        { status: 400 }
      );
    }
    const paginas = pre.paginas;

    // el mapeo auto-propuesto debe pasar la misma validación que el guardado
    // manual (coordenadas, páginas, claves permitidas incl. campos clínicos).
    const mapaAuto = normalizarMapeoHuecos(pre.propuestas, {
      pdfPaginas: paginas,
      clavesClinicas: def.campos.map((c) => c.clave),
    });

    const palabras = normalizarPalabrasClave(body.palabrasClave);
    if (!palabras.ok) {
      return NextResponse.json({ ok: false, error: palabras.error }, { status: 400 });
    }

    const existente = await prisma.plantillaConsentimiento.findUnique({ where: { nombre } });
    if (existente) {
      return NextResponse.json(
        { ok: false, error: `Ya existe una plantilla llamada «${nombre}».` },
        { status: 409 }
      );
    }

    const huecosAuto = mapaAuto.ok ? mapaAuto.huecos : [];
    const informe = {
      ...pre.informe,
      aplanados: pre.aplanados,
      avisos: pre.avisos,
    };

    const creada = await prisma.plantillaConsentimiento.create({
      data: {
        nombre,
        descripcion,
        version,
        definicionCampos: comoJson(def.campos),
        palabrasClave: comoJson(palabras.palabras),
        pdfData: Buffer.from(pre.bytes),
        pdfPaginas: paginas,
        // los huecos auto-propuestos se guardan desde el alta; si el PDF es
        // un escaneo sin texto, el mapeo queda a NULL (se marca a mano)
        ...(huecosAuto.length ? { mapeoHuecos: comoJson(huecosAuto) } : {}),
        informeDeteccion: comoJson(informe),
        creadorId: auth.sesion.usuarioId,
      },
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
      accion: 'CONSENT_PLANTILLA_CREADA',
      entidad: 'PlantillaConsentimiento',
      entidadId: creada.id,
      detalle: `Plantilla «${nombre}» subida y tratada (${paginas} pág., ${def.campos.length} campos clínicos${
        palabras.palabras.length ? `, palabras clave: ${palabras.palabras.join(', ')}` : ''
      }${
        pre.aplanados ? `, ${pre.aplanados} campos de formulario aplanados` : ''
      }; ${huecosAuto.length} huecos detectados${
        pre.informe.verificados
          ? `, ${pre.informe.verificados.ok}/${pre.informe.verificados.total} ristras verificadas`
          : ''
      }).`,
    });

    return NextResponse.json(
      {
        ok: true,
        plantilla: creada,
        analisis: {
          huecos: huecosAuto.length,
          informe: pre.informe,
          aplanados: pre.aplanados,
          avisos: pre.avisos,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/consentimientos/plantillas error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar la plantilla.' },
      { status: 500 }
    );
  }
}
