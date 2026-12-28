import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verificarPassword } from '@/lib/seguridadPassword';
import {
  NOMBRE_COOKIE_SESION,
  SeccionApp,
  TODAS_LAS_SECCIONES,
  crearTokenSesion,
  opcionesCookieSesion,
} from '@/lib/firmaSesion';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Login REAL: verifica la contraseña (scrypt) contra Usuario.passwordHash.
 * La versión anterior no pedía contraseña y creaba una sesión de GESTOR para
 * cualquier nombre desconocido.
 *
 * Identificación: SOLO por nombre de usuario (tal como aparece en el listado
 * de cuentas del login), sin distinción de mayúsculas. El email NO se acepta
 * como identificador: es un dato interno que el login no muestra.
 */

function rolAppDe(rolBd: string): 'GESTOR' | 'PROFESIONAL' {
  return rolBd === 'ADMIN' || rolBd === 'GERENCIA' ? 'GESTOR' : 'PROFESIONAL';
}

export async function POST(req: NextRequest) {
  try {
    let body: { usuario?: string; password?: string } = {};
    try {
      body = (await req.json()) as { usuario?: string; password?: string };
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Cuerpo JSON no válido.' },
        { status: 400 }
      );
    }

    const identificador = String(body.usuario ?? '').trim();
    const password = String(body.password ?? '');

    if (!identificador || !password) {
      return NextResponse.json(
        { ok: false, error: 'Introduce tu usuario y tu contraseña.' },
        { status: 400 }
      );
    }

    // El listado de cuentas del login muestra «nombre + apellidos»: se admite
    // AMBAS formas (el nombre corto de la cuenta y el nombre completo que
    // copia el desplegable), sin distinción de mayúsculas. El email NO se
    // acepta como identificador: es un dato interno que el login no muestra.
    const candidatos = await prisma.usuario.findMany({
      where: { activo: true },
      select: {
        id: true,
        nombre: true,
        apellidos: true,
        email: true,
        rol: true,
        passwordHash: true,
        clinicasPermitidas: true,
        seccionesPermitidas: true,
      },
    });
    const identificadorLower = identificador.toLowerCase();
    const usuario = candidatos.find(
      (u) =>
        u.nombre.toLowerCase() === identificadorLower ||
        `${u.nombre} ${u.apellidos || ''}`.trim().toLowerCase() === identificadorLower
    ) || null;

    // Cuenta activa pero todavía sin contraseña: mensaje específico y útil.
    // No filtra nada que el listado público de cuentas ya no muestre.
    // (la consulta ya filtra activo: true, así que todos los candidatos lo son)
    if (usuario && !usuario.passwordHash) {
      await registrarEventoAuditoria(prisma, {
        accion: 'LOGIN_ERROR',
        entidad: 'Usuario',
        detalle: `Intento de acceso con «${identificador}»: la cuenta aún no tiene contraseña asignada.`,
      });
      return NextResponse.json(
        {
          ok: false,
          error:
            'Esta cuenta aún no tiene contraseña. Pide al gestor que la asigne desde Profesionales.',
        },
        { status: 401 }
      );
    }

    const credencialesValidas =
      usuario !== null &&
      Boolean(usuario.passwordHash) &&
      verificarPassword(password, usuario.passwordHash as string);

    if (!credencialesValidas) {
      await registrarEventoAuditoria(prisma, {
        accion: 'LOGIN_ERROR',
        entidad: 'Usuario',
        detalle: `Intento de acceso con el identificador «${identificador}».`,
      });
      // Mensaje genérico: no revelamos si el usuario existe.
      return NextResponse.json(
        { ok: false, error: 'Usuario o contraseña incorrectos.' },
        { status: 401 }
      );
    }

    const usuarioActivo = usuario as NonNullable<typeof usuario>;
    const rolApp = rolAppDe(usuarioActivo.rol);

    const seccionesPermitidas: SeccionApp[] = usuarioActivo.seccionesPermitidas.filter(
      (s): s is SeccionApp => TODAS_LAS_SECCIONES.includes(s as SeccionApp)
    );

    const { token, maxAgeSegundos } = crearTokenSesion({
      usuarioId: usuarioActivo.id,
      nombre: `${usuarioActivo.nombre} ${usuarioActivo.apellidos}`.trim(),
      rol: rolApp,
      clinicasPermitidas: usuarioActivo.clinicasPermitidas,
      seccionesPermitidas,
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: usuarioActivo.id,
      accion: 'LOGIN_OK',
      entidad: 'Usuario',
      entidadId: usuarioActivo.id,
      detalle: `Sesión iniciada (${rolApp}).`,
    });

    const response = NextResponse.json({
      ok: true,
      usuario: {
        id: usuarioActivo.id,
        nombre: usuarioActivo.nombre,
        rol: rolApp,
        clinicasPermitidas: usuarioActivo.clinicasPermitidas,
        seccionesPermitidas: usuarioActivo.seccionesPermitidas,
      },
    });

    response.cookies.set(
      NOMBRE_COOKIE_SESION,
      token,
      opcionesCookieSesion(maxAgeSegundos)
    );

    return response;
  } catch (error) {
    if (error instanceof Error && error.message.includes('SESSION_SECRET')) {
      console.error('Configuración incompleta en login:', error.message);
      return NextResponse.json(
        { ok: false, error: 'El servidor no tiene SESSION_SECRET configurado.' },
        { status: 500 }
      );
    }
    console.error('Error en login:', error);
    return NextResponse.json(
      { ok: false, error: 'Error interno al iniciar sesión.' },
      { status: 500 }
    );
  }
}
