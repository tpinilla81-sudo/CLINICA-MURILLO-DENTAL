import { NextRequest, NextResponse } from 'next/server';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';

export async function GET(req: NextRequest) {
  const clinicaQuery = req.nextUrl.searchParams.get('clinicaId');

  const auth = await autorizarPeticionApi(req, {
    seccionRequerida: 'agenda',
    clinicaIdSolicitada: clinicaQuery,
  });

  if (!auth.ok) {
    return auth.respuesta;
  }

  // Usa siempre auth.clinicaIdEfectiva en tu consulta a base de datos
  return NextResponse.json({
    ok: true,
    clinicaId: auth.clinicaIdEfectiva,
    usuarioId: auth.sesion.usuarioId,
    citas: [],
  });
}
