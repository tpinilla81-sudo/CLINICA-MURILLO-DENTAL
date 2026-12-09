import { NextRequest, NextResponse } from 'next/server';
import { NOMBRE_COOKIE_SESION, opcionesCookieSesion } from '@/lib/firmaSesion';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { prisma } from '@/lib/prisma';
import { leerSesionServidor } from '@/lib/autorizacionApi';

/** Cierra la sesión: borra la cookie (la versión anterior dejaba viva una segunda cookie). */
export async function POST(req: NextRequest) {
  try {
    const sesion = await leerSesionServidor(req);
    if (sesion) {
      await registrarEventoAuditoria(prisma, {
        usuarioId: sesion.usuarioId,
        accion: 'LOGOUT',
        entidad: 'Usuario',
        entidadId: sesion.usuarioId,
        detalle: 'Cierre de sesión.',
      });
    }
  } catch (error) {
    console.error('Error registrando logout:', error);
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(NOMBRE_COOKIE_SESION, '', opcionesCookieSesion(0));
  return res;
}
