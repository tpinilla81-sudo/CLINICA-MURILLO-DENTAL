import type { PrismaClient } from '@prisma/client';
import type { IdentidadEmpresa } from '@/lib/consentimientosBd';

/**
 * Ayudas de SERVIDOR para la BD de consentimientos de la EMPRESA
 * (/api/consentimientos/bd). La identidad del conversor es ÚNICA (todas las
 * clínicas pertenecen a la misma empresa): vive en la fila 'empresa' de
 * IdentidadEmpresa. La lógica pura (detección de identidad, reemplazos,
 * diff) vive en @/lib/consentimientosBd para compartirla con la UI.
 */

/** Id fijo de la fila única de identidad de la empresa. */
export const ID_IDENTIDAD_EMPRESA = 'empresa';

const IDENTIDAD_VACIA: IdentidadEmpresa = {
  nombre: '',
  razonSocial: '',
  cif: '',
  direccion: '',
  ciudad: '',
  telefono: '',
  email: '',
  logoUrl: '',
};

/**
 * Lee la identidad de la empresa (fila única). Si aún no existe devuelve la
 * identidad vacía (sin crear nada: la fila se crea al guardar por primera
 * vez).
 */
export async function leerIdentidadEmpresa(
  prisma: PrismaClient
): Promise<IdentidadEmpresa> {
  const fila = await prisma.identidadEmpresa.findUnique({
    where: { id: ID_IDENTIDAD_EMPRESA },
  });
  if (!fila) return { ...IDENTIDAD_VACIA };
  return {
    nombre: fila.nombre || '',
    razonSocial: fila.razonSocial || '',
    cif: fila.cif || '',
    direccion: fila.direccion || '',
    ciudad: fila.ciudad || '',
    telefono: fila.telefono || '',
    email: fila.email || '',
    logoUrl: fila.logoUrl || '',
  };
}

/** Guarda (creando si es la primera vez) la identidad de la empresa. */
export async function guardarIdentidadEmpresa(
  prisma: PrismaClient,
  datos: Partial<IdentidadEmpresa>
): Promise<IdentidadEmpresa> {
  const valores: IdentidadEmpresa = { ...IDENTIDAD_VACIA, ...datos };
  await prisma.identidadEmpresa.upsert({
    where: { id: ID_IDENTIDAD_EMPRESA },
    create: { id: ID_IDENTIDAD_EMPRESA, ...valores },
    update: valores,
  });
  return valores;
}
