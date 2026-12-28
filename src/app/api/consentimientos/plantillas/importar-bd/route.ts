import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  MAX_PDF_BYTES,
  comoJson,
  normalizarMapeoHuecos,
  normalizarPalabrasClave,
  recortar,
  type DefinicionCampo,
} from '@/lib/consentimientos';
import { validarBytesPdf } from '@/lib/consentimientosPdf';
import { preprocesarPdfPlantilla } from '@/lib/preprocesadoPlantilla';

/**
 * IMPORTAR PLANTILLA DESDE LA BD DE CONSENTIMIENTOS.
 *
 * Puente entre las dos secciones de consentimientos de la app:
 *
 *   - «Consentimientos» (BD empresa) guarda los documentos ADAPTADOS a la
 *     identidad de la empresa (texto), enlazados a tratamientos del catálogo.
 *   - «Plantillas de firma» (esta sección) guarda los PDF originales que se
 *     rellenan y firman en la tablet.
 *
 * Este endpoint evita tener que re-subir a mano el mismo PDF en las dos
 * secciones: coge la versión VIGENTE de un consentimiento de la BD, la pasa
 * por el MISMO pre-procesado que una subida normal (aplanado de formularios,
 * ristras «____», detección de huecos) y la deja registrada como plantilla
 * lista para lanzarse a la tablet.
 *
 * - GET  (GESTOR) → documentos VIGENTES de la BD importables (PDF) con el
 *        flag `yaImportada` (existe ya una plantilla con ese nombre).
 * - POST (GESTOR) { consentimientoId } → importa y devuelve la plantilla
 *        creada + el análisis de huecos, igual que la subida manual.
 */

/** Palabras vacías que no aportan nada como palabra clave de la agenda. */
const PALABRAS_GENERICAS = new Set([
  'consentimiento',
  'consentimientos',
  'tratamiento',
  'tratamientos',
  'general',
  'generales',
  'informe',
  'informes',
  'documento',
  'documentos',
  'consulta',
  'consultas',
  'valoracion',
  'control',
  'revision',
  'piezas',
  'pieza',
]);

/**
 * Deriva palabras clave razonables para la agenda a partir del nombre del
 * documento y de los tratamientos enlazados en la BD: tokens normalizados,
 * sin genéricos ni duplicados, con el límite que admite la plantilla.
 */
function derivarPalabrasClave(nombre: string, tratamientos: unknown): string[] {
  const textos: string[] = [nombre];
  if (Array.isArray(tratamientos)) {
    for (const t of tratamientos) {
      if (t && typeof t === 'object' && typeof (t as { nombre?: unknown }).nombre === 'string') {
        textos.push((t as { nombre: string }).nombre);
      }
    }
  }
  const vistas = new Set<string>();
  const claves: string[] = [];
  for (const texto of textos) {
    for (const token of texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9ñ]+/)) {
      if (token.length < 4 || token.length > 40) continue;
      if (PALABRAS_GENERICAS.has(token)) continue;
      if (vistas.has(token)) continue;
      vistas.add(token);
      claves.push(token);
      if (claves.length >= 10) return claves; // MAX_PALABRAS_CLAVE
    }
  }
  return claves;
}

/** Nombres de los tratamientos enlazados (para pintarlos en la lista). */
function nombresTratamientos(tratamientos: unknown): string[] {
  if (!Array.isArray(tratamientos)) return [];
  return tratamientos
    .filter((t) => t && typeof t === 'object' && typeof (t as { nombre?: unknown }).nombre === 'string')
    .map((t) => (t as { nombre: string }).nombre)
    .slice(0, 6);
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const [documentos, plantillas] = await Promise.all([
      prisma.consentimientoClinico.findMany({
        where: { estado: 'VIGENTE' },
        select: {
          id: true,
          nombre: true,
          descripcion: true,
          version: true,
          archivoTipo: true,
          archivoNombre: true,
          tratamientos: true,
          adaptadoAt: true,
        },
        orderBy: { nombre: 'asc' },
      }),
      prisma.plantillaConsentimiento.findMany({
        select: { nombre: true },
      }),
    ]);
    const nombresPlantillas = new Set(plantillas.map((p) => p.nombre.toLowerCase()));

    return NextResponse.json({
      ok: true,
      importables: documentos.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        descripcion: d.descripcion,
        version: d.version,
        archivoTipo: d.archivoTipo,
        archivoNombre: d.archivoNombre,
        esPdf: d.archivoTipo === 'application/pdf',
        yaImportada: nombresPlantillas.has(d.nombre.toLowerCase()),
        tratamientosNombres: nombresTratamientos(d.tratamientos),
      })),
    });
  } catch (error) {
    console.error('GET /api/consentimientos/plantillas/importar-bd error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar los consentimientos de la BD.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const consentimientoId = recortar(body.consentimientoId, 60);
    if (!consentimientoId) {
      return NextResponse.json(
        { ok: false, error: 'Indica qué consentimiento de la BD quieres importar.' },
        { status: 400 }
      );
    }

    const documento = await prisma.consentimientoClinico.findUnique({
      where: { id: consentimientoId },
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        version: true,
        estado: true,
        archivoTipo: true,
        archivoData: true,
        tratamientos: true,
      },
    });
    if (!documento) {
      return NextResponse.json(
        { ok: false, error: 'Ese consentimiento no existe en la BD.' },
        { status: 404 }
      );
    }
    if (documento.estado !== 'VIGENTE') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Solo se pueden importar versiones VIGENTES de la BD: publica primero el consentimiento.',
        },
        { status: 400 }
      );
    }
    if (documento.archivoTipo !== 'application/pdf') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Ese consentimiento no guarda un PDF (es DOCX o imagen): las plantillas de firma solo admiten PDF. Exporta el documento a PDF y súbelo como plantilla nueva.',
        },
        { status: 400 }
      );
    }

    const bytesPdf = new Uint8Array(documento.archivoData);
    const valida = validarBytesPdf(bytesPdf, MAX_PDF_BYTES);
    if (!valida.ok) {
      return NextResponse.json(
        { ok: false, error: `El PDF de la BD no pasa la validación: ${valida.error}` },
        { status: 400 }
      );
    }

    const existente = await prisma.plantillaConsentimiento.findUnique({
      where: { nombre: documento.nombre },
      select: { id: true },
    });
    if (existente) {
      return NextResponse.json(
        {
          ok: false,
          error: `Ya existe una plantilla llamada «${documento.nombre}». Si quieres traer la versión nueva de la BD, reemplaza el PDF desde «Editar» en la plantilla.`,
        },
        { status: 409 }
      );
    }

    // Mismo pre-procesado que la subida manual: aplanar formularios,
    // normalizar blancos a ristras y proponer los huecos.
    let pre: Awaited<ReturnType<typeof preprocesarPdfPlantilla>>;
    try {
      pre = await preprocesarPdfPlantilla(bytesPdf, []);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error:
            'El PDF guardado en la BD no se pudo tratar (parece dañado o protegido). Exporta de nuevo el consentimiento a PDF limpio y súbelo como plantilla.',
        },
        { status: 400 }
      );
    }
    const paginas = pre.paginas;

    const mapaAuto = normalizarMapeoHuecos(pre.propuestas, {
      pdfPaginas: paginas,
      clavesClinicas: [],
    });
    const huecosAuto = mapaAuto.ok ? mapaAuto.huecos : [];

    // Palabras clave pre-rellenadas a partir de los tratamientos enlazados
    // en la BD: la agenda podrá preseleccionar esta plantilla.
    const palabras = normalizarPalabrasClave(derivarPalabrasClave(documento.nombre, documento.tratamientos));
    if (!palabras.ok) {
      return NextResponse.json({ ok: false, error: palabras.error }, { status: 400 });
    }

    const creada = await prisma.plantillaConsentimiento.create({
      data: {
        nombre: documento.nombre,
        descripcion:
          recortar(
            `${documento.descripcion ? `${documento.descripcion} ` : ''}(importada de la BD de consentimientos v${documento.version})`,
            300
          ) || null,
        version: 1,
        definicionCampos: comoJson([] as DefinicionCampo[]),
        palabrasClave: comoJson(palabras.palabras),
        pdfData: Buffer.from(pre.bytes),
        pdfPaginas: paginas,
        ...(huecosAuto.length ? { mapeoHuecos: comoJson(huecosAuto) } : {}),
        informeDeteccion: comoJson({
          ...pre.informe,
          aplanados: pre.aplanados,
          avisos: pre.avisos,
        }),
        creadorId: auth.sesion.usuarioId,
      },
      select: {
        id: true,
        nombre: true,
        version: true,
        activo: true,
        pdfPaginas: true,
        palabrasClave: true,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_PLANTILLA_IMPORTADA_BD',
      entidad: 'PlantillaConsentimiento',
      entidadId: creada.id,
      detalle: `Plantilla «${documento.nombre}» importada desde la BD de consentimientos (v${documento.version}, ${paginas} pág.; ${huecosAuto.length} huecos detectados${
        palabras.palabras.length ? `; palabras clave: ${palabras.palabras.join(', ')}` : ''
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
        palabrasClave: palabras.palabras,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/consentimientos/plantillas/importar-bd error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo importar la plantilla desde la BD.' },
      { status: 500 }
    );
  }
}
