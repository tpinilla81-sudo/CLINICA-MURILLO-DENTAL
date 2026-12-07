import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { hashearPassword } from '@/lib/seguridadPassword';
import { leerSesionDesdeRequest } from '@/lib/sesion';

export async function GET(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere sesión con rol GESTOR.' },
        { status: 403 }
      );
    }

    const profesionales = await sql`
      SELECT
        id,
        nombre,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo,
        creado_en
      FROM usuarios
      WHERE rol = 'PROFESIONAL'
      ORDER BY nombre ASC
    `;

    return NextResponse.json({ ok: true, profesionales });
  } catch (error) {
    console.error('Error en GET /api/profesionales:', error);
    return NextResponse.json(
      { error: 'Error al consultar los profesionales.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere sesión con rol GESTOR.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    const nombre = String(body.nombre || '').trim();
    const password = String(body.password || '');

    if (!id || !nombre || password.length < 6) {
      return NextResponse.json(
        { error: 'Faltan datos válidos (id, nombre o contraseña de al menos 6 caracteres).' },
        { status: 400 }
      );
    }

    const passwordHash = hashearPassword(password);
    const clinicas = Array.isArray(body.clinicasPermitidas) ? body.clinicasPermitidas : [];
    const secciones = Array.isArray(body.seccionesPermitidas)
      ? body.seccionesPermitidas
      : ['agenda', 'pacientes'];
    const activo = body.activo ?? true;

    const rows = await sql`
      INSERT INTO usuarios (
        id,
        nombre,
        password_hash,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo
      )
      VALUES (
        ${id},
        ${nombre},
        ${passwordHash},
        'PROFESIONAL',
        ${JSON.stringify(clinicas)}::jsonb,
        ${JSON.stringify(secciones)}::jsonb,
        ${activo}
      )
      RETURNING
        id,
        nombre,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo,
        creado_en
    `;

    return NextResponse.json({ ok: true, profesional: rows[0] }, { status: 201 });
  } catch (error) {
    console.error('Error en POST /api/profesionales:', error);
    return NextResponse.json(
      { error: 'No se pudo guardar el profesional.' },
      { status: 500 }
    );
  }
}
