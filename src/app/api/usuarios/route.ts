import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashearPassword } from '@/lib/seguridadPassword';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import { TODAS_LAS_SECCIONES } from '@/lib/firmaSesion';

/**
 * Gestión de cuentas de acceso (solo GESTOR).
 * Sustituye a /api/profesionales, que consultaba por SQL crudo una tabla
 * "usuarios" que no existía en el modelo. Ahora todo va por Prisma contra la
 * tabla "Usuario" con passwordHash scrypt verificado en el login.
 */

type RolApp = 'GESTOR' | 'PROFESIONAL';

interface CuentaUI {
  id: string;
  nombre: string;
  rol: RolApp;
  especialidadOrCargo: string;
  activo: boolean;
  tienePassword: boolean;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
  email: string;
  telefono?: string;
}

function rolAppDeBd(rolBd: string): RolApp {
  return rolBd === 'ADMIN' || rolBd === 'GERENCIA' ? 'GESTOR' : 'PROFESIONAL';
}

function rolBdDeApp(rolApp: string): 'GERENCIA' | 'ODONTOLOGO' {
  return rolApp === 'GESTOR' ? 'GERENCIA' : 'ODONTOLOGO';
}

function aCuentaUI(u: {
  id: string;
  nombre: string;
  apellidos: string;
  email: string;
  telefono: string | null;
  rol: string;
  activo: boolean;
  passwordHash: string | null;
  especialidad: string | null;
  clinicasPermitidas: string[];
  seccionesPermitidas: string[];
}): CuentaUI {
  return {
    id: u.id,
    nombre: `${u.nombre} ${u.apellidos}`.trim(),
    rol: rolAppDeBd(u.rol),
    especialidadOrCargo: u.especialidad || (rolAppDeBd(u.rol) === 'GESTOR' ? 'Gestión' : 'Profesional'),
    activo: u.activo,
    tienePassword: Boolean(u.passwordHash),
    clinicasPermitidas: u.clinicasPermitidas,
    seccionesPermitidas: u.seccionesPermitidas,
    email: u.email,
    telefono: u.telefono || undefined,
  };
}

function normalizarTexto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function generarEmail(nombreLimpio: string): string {
  const slug = nombreLimpio
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  return `${slug || 'usuario'}@clinica.local`;
}

async function emailDisponible(base: string): Promise<string> {
  const [local, dominio] = base.split('@');
  for (let intento = 1; intento < 100; intento += 1) {
    const candidato =
      intento === 1 ? base : `${local}.${intento}@${dominio ?? 'clinica.local'}`;
    const existe = await prisma.usuario.findUnique({
      where: { email: candidato },
      select: { id: true },
    });
    if (!existe) return candidato;
  }
  return `${local}.${Date.now()}@${dominio ?? 'clinica.local'}`;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const usuarios = await prisma.usuario.findMany({
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });
    return NextResponse.json({
      ok: true,
      usuarios: usuarios.map(aCuentaUI),
    });
  } catch (error) {
    console.error('GET /api/usuarios error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar las cuentas.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nombre = normalizarTexto(body.nombre);
    const password = normalizarTexto(body.password);

    if (!nombre) {
      return NextResponse.json(
        { ok: false, error: 'El nombre del profesional es obligatorio.' },
        { status: 400 }
      );
    }
    // La contraseña inicial es OPCIONAL: se puede crear la cuenta ahora y
    // asignarle la contraseña después desde «Editar». Una cuenta sin
    // contraseña existe en el listado del login pero NO puede iniciar sesión.
    if (password && password.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'La contraseña inicial debe tener al menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const rolApp: RolApp = body.rol === 'GESTOR' ? 'GESTOR' : 'PROFESIONAL';
    const secciones =
      Array.isArray(body.seccionesPermitidas) &&
      body.seccionesPermitidas.every((s) => typeof s === 'string')
        ? (body.seccionesPermitidas as string[])
        : rolApp === 'GESTOR'
          ? [...TODAS_LAS_SECCIONES]
          : ['agenda', 'pacientes'];
    const clinicas =
      Array.isArray(body.clinicasPermitidas) &&
      body.clinicasPermitidas.every((c) => typeof c === 'string')
        ? (body.clinicasPermitidas as string[])
        : [];

    const emailBase = normalizarTexto(body.email).toLowerCase() || generarEmail(nombre);
    const email = await emailDisponible(emailBase);

    const creado = await prisma.usuario.create({
      data: {
        nombre,
        apellidos: normalizarTexto(body.apellidos),
        email,
        telefono: normalizarTexto(body.telefono) || null,
        rol: rolBdDeApp(rolApp),
        activo: true,
        passwordHash: password ? hashearPassword(password) : null,
        especialidad: normalizarTexto(body.especialidadOrCargo) || null,
        clinicasPermitidas: clinicas,
        seccionesPermitidas: secciones,
      },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'USUARIO_CREADO',
      entidad: 'Usuario',
      entidadId: creado.id,
      detalle: password
        ? `Cuenta «${nombre}» (${rolApp}) creada con contraseña.`
        : `Cuenta «${nombre}» (${rolApp}) creada SIN contraseña: el gestor debe asignársela desde Editar.`,
    });

    return NextResponse.json(
      { ok: true, usuario: aCuentaUI(creado) },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/usuarios error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al crear la cuenta.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = normalizarTexto(body.id);
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador de la cuenta.' },
        { status: 400 }
      );
    }

    const actual = await prisma.usuario.findUnique({ where: { id } });
    if (!actual) {
      return NextResponse.json(
        { ok: false, error: 'La cuenta indicada no existe.' },
        { status: 404 }
      );
    }

    const datos: Prisma.UsuarioUpdateInput = {};

    if (typeof body.nombre === 'string' && body.nombre.trim()) {
      // El nombre completo vive en `nombre` (misma convención que el seed):
      // es el identificador del login y el texto que muestra el listado.
      // NO se divide en nombre/apellidos — eso rompería el acceso.
      datos.nombre = body.nombre.trim();
      datos.apellidos = '';
    }
    if (typeof body.especialidadOrCargo === 'string') {
      datos.especialidad = body.especialidadOrCargo.trim() || null;
    }
    if ('telefono' in body) {
      datos.telefono = normalizarTexto(body.telefono) || null;
    }
    if ('email' in body) {
      const nuevoEmail = normalizarTexto(body.email).toLowerCase();
      if (!nuevoEmail) {
        return NextResponse.json(
          { ok: false, error: 'El correo de acceso no puede quedar vacío.' },
          { status: 400 }
        );
      }
      if (nuevoEmail !== actual.email) {
        const enUso = await prisma.usuario.findUnique({
          where: { email: nuevoEmail },
          select: { id: true },
        });
        if (enUso && enUso.id !== id) {
          return NextResponse.json(
            { ok: false, error: 'Ese correo ya lo usa otra cuenta.' },
            { status: 409 }
          );
        }
        datos.email = nuevoEmail;
      }
    }
    if (body.rol === 'GESTOR' || body.rol === 'PROFESIONAL') {
      datos.rol = rolBdDeApp(body.rol);
    }
    if (typeof body.activo === 'boolean') {
      datos.activo = body.activo;
    }
    if (Array.isArray(body.clinicasPermitidas)) {
      datos.clinicasPermitidas = body.clinicasPermitidas.map(String);
    }
    if (Array.isArray(body.seccionesPermitidas)) {
      datos.seccionesPermitidas = body.seccionesPermitidas.map(String);
    }
    const nuevaPassword = normalizarTexto(body.password);
    if (nuevaPassword) {
      if (nuevaPassword.length < 6) {
        return NextResponse.json(
          { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' },
          { status: 400 }
        );
      }
      datos.passwordHash = hashearPassword(nuevaPassword);
    }

    const actualizado = await prisma.usuario.update({
      where: { id },
      data: datos,
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'USUARIO_ACTUALIZADO',
      entidad: 'Usuario',
      entidadId: id,
      detalle: nuevaPassword
        ? `Cuenta «${actualizado.nombre}» actualizada (contraseña renovada).`
        : `Cuenta «${actualizado.nombre}» actualizada.`,
    });

    return NextResponse.json({ ok: true, usuario: aCuentaUI(actualizado) });
  } catch (error) {
    console.error('PATCH /api/usuarios error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar la cuenta.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const params = new URL(req.url).searchParams;
    const id = params.get('id')?.trim() || '';
    const modo = params.get('modo')?.trim() || '';
    if (!id) {
      return NextResponse.json(
        { ok: false, error: 'Falta el identificador de la cuenta.' },
        { status: 400 }
      );
    }
    if (id === auth.sesion.usuarioId) {
      return NextResponse.json(
        { ok: false, error: 'No puedes tocar tu propia cuenta en uso.' },
        { status: 400 }
      );
    }

    const actual = await prisma.usuario.findUnique({ where: { id } });
    if (!actual) {
      return NextResponse.json(
        { ok: false, error: 'La cuenta indicada no existe.' },
        { status: 404 }
      );
    }

    // BORRADO DEFINITIVO (?modo=borrar): la cuenta desaparece del listado y
    // del login. Solo se permite si NO arrastra datos de RRHH (contratos,
    // horarios, fichajes o vacaciones) que se borrarían en cascada con ella;
    // esas cuentas se desactivan, no se eliminan. El rastro de auditoría y
    // las notas/plantillas que firmó o creó SOBREVIVEN (claves a NULL).
    if (modo === 'borrar') {
      const [contratos, horarios, fichajes, ausencias] = await Promise.all([
        prisma.contratoLaboral.count({ where: { usuarioId: id } }),
        prisma.horarioTurno.count({ where: { usuarioId: id } }),
        prisma.registroFichaje.count({ where: { usuarioId: id } }),
        prisma.ausenciaPersonal.count({ where: { usuarioId: id } }),
      ]);
      if (contratos + horarios + fichajes + ausencias > 0) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'La cuenta tiene datos asociados (contrato, horarios, fichajes o vacaciones) que se borrarían con ella: desactívala en lugar de eliminarla.',
          },
          { status: 409 }
        );
      }
      if (actual.rol === 'ADMIN' || actual.rol === 'GERENCIA') {
        const gestoresActivos = await prisma.usuario.count({
          where: { rol: { in: ['ADMIN', 'GERENCIA'] }, activo: true },
        });
        if (gestoresActivos <= 1) {
          return NextResponse.json(
            { ok: false, error: 'Debe quedar al menos una cuenta de gestor activa.' },
            { status: 409 }
          );
        }
      }
      await prisma.usuario.delete({ where: { id } });
      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'USUARIO_ELIMINADO',
        entidad: 'Usuario',
        entidadId: id,
        detalle: `Cuenta «${actual.nombre}» (${actual.email}) eliminada definitivamente; su rastro de auditoría se conserva.`,
      });
      return NextResponse.json({ ok: true, eliminada: true });
    }

    // Modo por defecto: DESACTIVAR (comportamiento de siempre).
    const desactivado = await prisma.usuario.update({
      where: { id },
      data: { activo: false },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'USUARIO_DESACTIVADO',
      entidad: 'Usuario',
      entidadId: id,
      detalle: `Cuenta «${desactivado.nombre}» desactivada.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/usuarios error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al procesar la baja de la cuenta.' },
      { status: 500 }
    );
  }
}
