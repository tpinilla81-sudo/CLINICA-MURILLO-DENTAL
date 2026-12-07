import { NextRequest, NextResponse } from 'next/server';
import { hashearPassword } from '@/lib/seguridadPassword';

export type RolUsuario = 'GESTOR' | 'PROFESIONAL';

export interface NuevoProfesionalPayload {
  id: string;
  nombre: string;
  password: string; // Contraseña asignada por el gestor desde su página
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  activo?: boolean;
}

// Sustituye esta función por tu INSERT real en la base de datos de producción
async function insertarProfesionalEnDb(usuario: {
  id: string;
  nombre: string;
  passwordHash: string;
  rol: RolUsuario;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  activo: boolean;
}) {
  // Ejemplo con SQL (ajusta nombres de tabla y columnas si difieren):
  // await db.query(
  //   `INSERT INTO usuarios (id, nombre, password_hash, rol, clinicas_permitidas, secciones_permitidas, activo)
  //    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  //   [
  //     usuario.id,
  //     usuario.nombre,
  //     usuario.passwordHash,
  //     usuario.rol,
  //     usuario.clinicasPermitidas,
  //     usuario.seccionesPermitidas,
  //     usuario.activo,
  //   ]
  // );
  return usuario;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Verifica que quien llama está autenticado y tiene rol GESTOR
    const rolSesion = req.headers.get('x-user-role'); // Conecta aquí tu sesión verificada con SESSION_SECRET
    if (rolSesion !== 'GESTOR') {
      return NextResponse.json(
        { error: 'Solo un usuario con rol GESTOR puede dar de alta profesionales.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as NuevoProfesionalPayload;

    if (!body.id?.trim() || !body.nombre?.trim() || !body.password || body.password.length < 6) {
      return NextResponse.json(
        { error: 'Faltan datos obligatorios o la contraseña es demasiado corta.' },
        { status: 400 }
      );
    }

    // 2. Hashea la contraseña en el servidor antes de guardar en BD (nunca texto plano)
    const passwordHash = hashearPassword(body.password);

    const nuevoProfesional = await insertarProfesionalEnDb({
      id: body.id.trim(),
      nombre: body.nombre.trim(),
      passwordHash,
      rol: 'PROFESIONAL',
      clinicasPermitidas: Array.isArray(body.clinicasPermitidas) ? body.clinicasPermitidas : [],
      seccionesPermitidas: Array.isArray(body.seccionesPermitidas)
        ? body.seccionesPermitidas
        : ['agenda', 'pacientes'],
      activo: body.activo ?? true,
    });

    // 3. Devuelve los datos sin exponer jamás passwordHash ni password
    return NextResponse.json(
      {
        ok: true,
        profesional: {
          id: nuevoProfesional.id,
          nombre: nuevoProfesional.nombre,
          rol: nuevoProfesional.rol,
          clinicasPermitidas: nuevoProfesional.clinicasPermitidas,
          seccionesPermitidas: nuevoProfesional.seccionesPermitidas,
          activo: nuevoProfesional.activo,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creando profesional:', error);
    return NextResponse.json(
      { error: 'No se pudo crear el profesional en la base de datos.' },
      { status: 500 }
    );
  }
}
