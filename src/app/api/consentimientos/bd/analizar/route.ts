import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { leerIdentidadEmpresa } from '@/lib/consentimientosBdServidor';
import {
  MAX_ARCHIVO_CONSENTIMIENTO_BYTES,
  detectarIdentidad,
  recortar,
  type PropuestaReemplazo,
} from '@/lib/consentimientosBd';
import { ETIQUETA_TIPO, detectarTipoArchivo, extraerTextoArchivo } from '@/lib/consentimientosBdArchivo';

/**
 * CONVERSOR DE CONSENTIMIENTOS — paso 1: ANÁLISIS (sin persistencia).
 *
 * Recibe el archivo de origen (PDF, imagen o DOCX en base64), extrae el
 * texto y DETECTA la identidad de la clínica de ORIGEN (nombre, razón
 * social, CIF, dirección, teléfonos, emails, webs) para proponer los
 * reemplazos con los datos de la EMPRESA (identidad única: todas las
 * clínicas son de la misma empresa). La UI muestra el diff y la vista
 * previa editable; el guardado se hace en POST /api/consentimientos/bd
 * (que vuelve a recibir archivo y textos).
 */
export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'consentimientos' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    const identidad = await leerIdentidadEmpresa(prisma);

    const archivoBase64 = typeof body.archivoBase64 === 'string' ? body.archivoBase64 : '';
    const archivoNombre = recortar(body.archivoNombre, 160) || 'documento';
    if (!archivoBase64) {
      return NextResponse.json(
        { ok: false, error: 'Sube el archivo del consentimiento (PDF, imagen o DOCX).' },
        { status: 400 }
      );
    }
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(Buffer.from(archivoBase64, 'base64'));
    } catch {
      return NextResponse.json(
        { ok: false, error: 'El archivo subido no se pudo decodificar.' },
        { status: 400 }
      );
    }
    if (bytes.length === 0) {
      return NextResponse.json({ ok: false, error: 'El archivo subido está vacío.' }, { status: 400 });
    }
    if (bytes.length > MAX_ARCHIVO_CONSENTIMIENTO_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'El archivo supera los 5 MB permitidos.' },
        { status: 400 }
      );
    }

    const tipo = detectarTipoArchivo(bytes, archivoNombre);
    if (!tipo.ok) {
      return NextResponse.json({ ok: false, error: tipo.error }, { status: 400 });
    }

    let extraccion;
    try {
      extraccion = await extraerTextoArchivo(bytes, tipo.archivo);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : '';
      return NextResponse.json(
        {
          ok: false,
          error: `No se pudo leer el archivo (${ETIQUETA_TIPO[tipo.archivo.tipo]}).${
            mensaje ? ` ${mensaje}` : ''
          }`,
        },
        { status: 400 }
      );
    }

    const deteccion = detectarIdentidad(extraccion.texto, identidad);

    return NextResponse.json({
      ok: true,
      archivo: {
        nombre: archivoNombre,
        tipo: tipo.archivo.tipo,
        mime: tipo.archivo.mime,
        etiqueta: ETIQUETA_TIPO[tipo.archivo.tipo],
        bytes: bytes.length,
        paginas: extraccion.paginas ?? null,
      },
      textoOriginal: extraccion.texto,
      propuestas: deteccion.propuestas as PropuestaReemplazo[],
      avisos: [...extraccion.avisos, ...deteccion.avisos],
      identidad,
    });
  } catch (error) {
    console.error('POST /api/consentimientos/bd/analizar error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo analizar el archivo del consentimiento.' },
      { status: 500 }
    );
  }
}
