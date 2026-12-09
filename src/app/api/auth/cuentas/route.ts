import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Listado de cuentas ACTIVAS para la pantalla de login.
 * Público (lo añade el middleware a APIS_PUBLICAS): el login original de la
 * clínica mostraba la lista de cuentas para que cada miembro del equipo pulsara
 * la suya. Se mantiene esa UX, ahora alimentada por la base de datos en lugar
 * de localStorage.
 *
 * Filtrado deliberado: solo nombre visible y si la cuenta tiene contraseña
 * asignada. No se expone email, rol, clínicas ni identificadores internos.
 * Las cuentas sin contraseña NO pueden iniciar sesión (el login la exige), así
 * que indicarlo no da ninguna ventaja a un atacante y sí orienta al equipo.
 */

export async function GET() {
  try {
    const usuarios = await prisma.usuario.findMany({
      where: { activo: true },
      select: { nombre: true, apellidos: true, passwordHash: true },
      orderBy: [{ nombre: 'asc' }],
    });

    const cuentas = usuarios.map((u) => ({
      nombre: `${u.nombre} ${u.apellidos}`.trim(),
      sinPassword: !u.passwordHash,
    }));

    return NextResponse.json({ ok: true, cuentas });
  } catch (error) {
    console.error('GET /api/auth/cuentas error:', error);
    // Si falla, el login sigue siendo usable escribiendo el usuario a mano.
    return NextResponse.json({ ok: true, cuentas: [] });
  }
}
