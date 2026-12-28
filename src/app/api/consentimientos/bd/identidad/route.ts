import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { guardarIdentidadEmpresa, leerIdentidadEmpresa } from '@/lib/consentimientosBdServidor';
import { recortar, type IdentidadEmpresa } from '@/lib/consentimientosBd';

/**
 * Autoriza la petición si el perfil tiene la sección «clinicas» o la
 * «consentimientos»: la identidad se EDITA desde la sección Clínicas
 * (panel del gestor) y la CONSUME el conversor de consentimientos.
 * Los GESTORES pasan siempre (todas las secciones).
 */
async function autorizarIdentidad(req: NextRequest, soloGestor: boolean) {
  const auth = await autorizarPeticionApi(req, soloGestor ? { rolRequerido: 'GESTOR' } : {});
  if (!auth.ok) return auth;
  if (auth.sesion.rol !== 'GESTOR') {
    const permitidas = auth.sesion.seccionesPermitidas || [];
    if (!permitidas.includes('clinicas') && !permitidas.includes('consentimientos')) {
      return {
        ok: false as const,
        respuesta: NextResponse.json(
          { ok: false, error: 'No tienes habilitada la sección «Clínicas».' },
          { status: 403 }
        ),
      };
    }
  }
  return auth;
}

/**
 * IDENTIDAD DE LA EMPRESA para el conversor de consentimientos.
 *
 * Es ÚNICA para toda la empresa (todas las clínicas son de la misma): la
 * usa el conversor para reemplazar la identidad del documento de origen.
 * Se EDITA desde la sección Clínicas.
 *
 * - GET → identidad completa (nombre comercial, razón social, CIF,
 *   dirección, ciudad, teléfono, email y logo).
 * - PATCH (solo GESTOR) → actualiza los campos indicados (los que no
 *   vengan se conservan). Cada clínica sigue editando su nombre,
 *   dirección y teléfono en la sección Clínicas; aquí vive la identidad
 *   COMÚN que se imprime en los consentimientos.
 */

export async function GET(req: NextRequest) {
  const auth = await autorizarIdentidad(req, false);
  if (!auth.ok) return auth.respuesta;

  try {
    const identidad = await leerIdentidadEmpresa(prisma);
    return NextResponse.json({ ok: true, identidad });
  } catch (error) {
    console.error('GET /api/consentimientos/bd/identidad error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar la identidad de la empresa.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarIdentidad(req, true);
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    const campos: [keyof IdentidadEmpresa, number][] = [
      ['nombre', 120],
      ['razonSocial', 120],
      ['cif', 20],
      ['direccion', 160],
      ['ciudad', 80],
      ['telefono', 40],
      ['email', 120],
      ['logoUrl', 300],
    ];
    const cambios: Partial<IdentidadEmpresa> = {};
    for (const [campo, max] of campos) {
      if (campo in body) {
        cambios[campo] = recortar(body[campo], max);
      }
    }
    if (Object.keys(cambios).length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Nada que actualizar (nombre, razón social, CIF, dirección, ciudad, teléfono, email o logo).',
        },
        { status: 400 }
      );
    }

    // Los campos que no vengan se conservan (merge sobre lo actual).
    const actual = await leerIdentidadEmpresa(prisma);
    const identidad = await guardarIdentidadEmpresa(prisma, { ...actual, ...cambios });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'CONSENT_BD_IDENTIDAD_ACTUALIZADA',
      entidad: 'IdentidadEmpresa',
      entidadId: 'empresa',
      detalle: `Identidad de la empresa actualizada para el conversor: ${Object.entries(cambios)
        .map(([k, v]) => `${k}=${v ? 'definido' : 'vacío'}`)
        .join(', ')}.`,
    });

    return NextResponse.json({ ok: true, identidad });
  } catch (error) {
    console.error('PATCH /api/consentimientos/bd/identidad error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar la identidad de la empresa.' },
      { status: 500 }
    );
  }
}
