import type { PrismaClient } from '@prisma/client';
import type { SesionServidor } from '@/lib/firmaSesion';

/**
 * Regla multiclínica de acceso a un paciente (la misma que aplican
 * /api/pacientes/[id] y su ficha clínica):
 *   - GESTOR → siempre.
 *   - PROFESIONAL → si el paciente tiene su clínica principal en una de sus
 *     clínicas permitidas O ha sido atendido (cita) en alguna de ellas.
 * Un PROFESIONAL sin ninguna clínica asignada no ve a nadie.
 */
export async function puedeAccederAPaciente(
  prisma: PrismaClient,
  sesion: SesionServidor,
  pacienteId: string
): Promise<boolean> {
  if (sesion.rol === 'GESTOR') return true;
  if (sesion.clinicasPermitidas.length === 0) return false;

  const paciente = await prisma.paciente.findUnique({
    where: { id: pacienteId },
    select: { clinicaId: true },
  });
  if (!paciente) return false;

  if (paciente.clinicaId && sesion.clinicasPermitidas.includes(paciente.clinicaId)) {
    return true;
  }

  const atendido = await prisma.cita.findFirst({
    where: {
      pacienteId,
      clinicaId: { in: sesion.clinicasPermitidas },
    },
    select: { id: true },
  });
  return Boolean(atendido);
}
