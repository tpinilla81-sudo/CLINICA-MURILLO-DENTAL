import { NextRequest, NextResponse } from 'next/server';
import { seccionesPermitidasDe, leerSesionServidor } from '@/lib/autorizacionApi';

/**
 * Devuelve la sesión actual verificada en servidor (o 401).
 * Sustituye a la "sesión" en localStorage que cualquiera podía editar
 * para auto-otorgarse permisos de gestor.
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
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo verificar la sesión.' },
      { status: 500 }
    );
  }
}
