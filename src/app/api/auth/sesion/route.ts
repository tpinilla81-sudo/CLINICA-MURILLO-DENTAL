import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  NOMBRE_COOKIE_SESION,
  SeccionApp,
  crearTokenSesion,
  opcionesCookieSesion,
  seccionesEfectivasDeUsuario,
} from '@/lib/firmaSesion';
import { seccionesPermitidasDe, leerSesionServidor } from '@/lib/autorizacionApi';

/**
 * Devuelve la sesión actual verificada en servidor (o 401).
 * Sustituye a la "sesión" en localStorage que cualquiera podía editar
 * para auto-otorgarse permisos de gestor.
 *
 * Además REFRESCA los permisos contra la BD: el gestor puede habilitar
 * secciones nuevas para un profesional DESPUÉS de que este iniciara sesión,
 * y la cookie (válida 7 días) no debe congelar la lista de secciones hasta
 * el próximo login. Si la lista cambió, se emite un token nuevo (mismos
 * datos de usuario, secciones actualizadas, misma duración) y se reenvía
 * la cookie; si el usuario ya no existe en la BD, la sesión se considera
 * caducada y se borra la cookie (como hace el logout).
 */
export async function GET(req: NextRequest) {
  try {
    const sesion = await leerSesionServidor(req);
    if (!sesion) {
      return NextResponse.json(
        { ok: false, error: 'Sesión no válida o caducada.' },
        { status: 401 }
      );
    }

    const usuarioBd = await prisma.usuario.findUnique({
      where: { id: sesion.usuarioId },
      select: { rol: true, seccionesPermitidas: true },
    });
    if (!usuarioBd) {
      const res = NextResponse.json(
        { ok: false, error: 'Sesión no válida o caducada.' },
        { status: 401 }
      );
      res.cookies.set(NOMBRE_COOKIE_SESION, '', opcionesCookieSesion(0));
      return res;
    }

    const seccionesEfectivas = seccionesEfectivasDeUsuario(usuarioBd);

    if (mismasSecciones(sesion.seccionesPermitidas, seccionesEfectivas)) {
      // Nada que refrescar: respuesta idéntica a la de siempre.
      return NextResponse.json({
        ok: true,
        sesion: {
          usuarioId: sesion.usuarioId,
          nombre: sesion.nombre,
          rol: sesion.rol,
          clinicasPermitidas: sesion.clinicasPermitidas,
          seccionesPermitidas: seccionesPermitidasDe(sesion),
        },
      });
    }

    const { token, maxAgeSegundos } = crearTokenSesion({
      usuarioId: sesion.usuarioId,
      nombre: sesion.nombre,
      rol: sesion.rol,
      clinicasPermitidas: sesion.clinicasPermitidas,
      seccionesPermitidas: seccionesEfectivas,
    });

    const response = NextResponse.json({
      ok: true,
      sesion: {
        usuarioId: sesion.usuarioId,
        nombre: sesion.nombre,
        rol: sesion.rol,
        clinicasPermitidas: sesion.clinicasPermitidas,
        seccionesPermitidas: seccionesEfectivas,
      },
    });
    response.cookies.set(
      NOMBRE_COOKIE_SESION,
      token,
      opcionesCookieSesion(maxAgeSegundos)
    );
    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo verificar la sesión.' },
      { status: 500 }
    );
  }
}

/** Comparación como conjuntos: el orden de las secciones no importa. */
function mismasSecciones(a: SeccionApp[], b: SeccionApp[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  const conjuntoB = new Set<SeccionApp>(b);
  if (conjuntoB.size !== a.length) return false;
  return a.every((seccion) => conjuntoB.has(seccion));
}
