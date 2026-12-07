import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { hashearPassword } from '@/lib/seguridadPassword';
import { leerSesionDesdeRequest } from '@/lib/sesion';

function normalizarId(nombre: string): string {
  return (
    'prof-' +
    nombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  );
}

export async function GET(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const profesionales = await sql`
      SELECT
        id,
        nombre,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo,
        (password_hash LIKE '%:%') AS tiene_password,
        creado_en
      FROM usuarios
      WHERE rol = 'PROFESIONAL' AND activo = TRUE
      ORDER BY nombre ASC
    `;

    return NextResponse.json({ ok: true, profesionales });
  } catch (error) {
    console.error('Error GET /api/profesionales:', error);
    return NextResponse.json({ error: 'Error al cargar profesionales.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const body = await req.json();
    const nombre = String(body.nombre || '').trim();
    const password = String(body.password || '').trim();
    const clinicas = Array.isArray(body.clinicas_permitidas) ? body.clinicas_permitidas : [];
    const secciones = Array.isArray(body.secciones_permitidas) ? body.secciones_permitidas : [];

    if (!nombre) {
      return NextResponse.json({ error: 'El nombre es obligatorio.' }, { status: 400 });
    }

    const id = body.id ? String(body.id).trim() : normalizarId(nombre);
    const passwordHash = password.length >= 4 ? hashearPassword(password) : 'PENDIENTE_ASIGNAR_GESTOR';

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
        TRUE
      )
      ON CONFLICT (id) DO UPDATE SET
        nombre = EXCLUDED.nombre,
        clinicas_permitidas = EXCLUDED.clinicas_permitidas,
        secciones_permitidas = EXCLUDED.secciones_permitidas,
        activo = TRUE
      RETURNING
        id,
        nombre,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo,
        (password_hash LIKE '%:%') AS tiene_password
    `;

    return NextResponse.json({ ok: true, profesional: rows[0] }, { status: 201 });
  } catch (error) {
    console.error('Error POST /api/profesionales:', error);
    return NextResponse.json({ error: 'Error al dar de alta el profesional.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Falta el id del profesional.' }, { status: 400 });
    }

    if (typeof body.password === 'string' && body.password.trim().length > 0) {
      const nuevoHash = hashearPassword(body.password.trim());
      await sql`
        UPDATE usuarios
        SET password_hash = ${nuevoHash}
        WHERE id = ${id}
      `;
    }

    if (Array.isArray(body.clinicas_permitidas)) {
      await sql`
        UPDATE usuarios
        SET clinicas_permitidas = ${JSON.stringify(body.clinicas_permitidas)}::jsonb
        WHERE id = ${id}
      `;
    }

    if (Array.isArray(body.secciones_permitidas)) {
      await sql`
        UPDATE usuarios
        SET secciones_permitidas = ${JSON.stringify(body.secciones_permitidas)}::jsonb
        WHERE id = ${id}
      `;
    }

    const updated = await sql`
      SELECT
        id,
        nombre,
        rol,
        clinicas_permitidas,
        secciones_permitidas,
        activo,
        (password_hash LIKE '%:%') AS tiene_password
      FROM usuarios
      WHERE id = ${id}
    `;

    return NextResponse.json({ ok: true, profesional: updated[0] });
  } catch (error) {
    console.error('Error PATCH /api/profesionales:', error);
    return NextResponse.json({ error: 'Error al actualizar profesional.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sesion = leerSesionDesdeRequest(req);
    if (!sesion || sesion.rol !== 'GESTOR') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Falta el id del profesional.' }, { status: 400 });
    }

    await sql`
      UPDATE usuarios
      SET activo = FALSE
      WHERE id = ${id}
    `;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error DELETE /api/profesionales:', error);
    return NextResponse.json({ error: 'Error al quitar cuenta.' }, { status: 500 });
  }
}
