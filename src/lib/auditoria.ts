import type { PrismaClient } from '@prisma/client';

/**
 * Auditoría en servidor (Pilar 06 — trazabilidad RGPD).
 * La versión anterior registraba la "auditoría" en localStorage del navegador,
 * donde cualquiera podía editarla o borrarla. Ahora cada acción sensible de la
 * API deja constancia en la tabla LogAuditoria de PostgreSQL.
 */

export interface EventoAuditoria {
  usuarioId?: string | null;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  detalle?: string | null;
}

const ACCIONES_AUDITABLES = [
  'LOGIN_OK',
  'LOGIN_ERROR',
  'LOGOUT',
  'BLOQUEO_INACTIVIDAD',
  'CITA_CREADA',
  'CITA_ESTADO',
  'PACIENTE_CREADO',
  'FICHA_CONSULTADA',
  'ODONTOGRAMA_REGISTRADO',
  'NOTA_CLINICA',
  'TETOQUE_REGISTRADO',
  'TETOQUE_RESUELTO',
  'PRESUPUESTO_CREADO',
  'PRESUPUESTO_ESTADO',
  'COBRO_REGISTRADO',
  'CIERRE_CREADO',
  'AUSENCIA_CREADA',
  'STOCK_ACTUALIZADO',
  'LAB_REGISTRADO',
  'USUARIO_CREADO',
  'USUARIO_ACTUALIZADO',
  'USUARIO_DESACTIVADO',
  'CLINICA_CREADA',
  'CLINICA_ACTUALIZADA',
  'CLINICA_ELIMINADA',
] as const;

export type AccionAuditable = (typeof ACCIONES_AUDITABLES)[number];

export function esAccionAuditable(accion: string): boolean {
  return (ACCIONES_AUDITABLES as readonly string[]).includes(accion);
}

export async function registrarEventoAuditoria(
  prisma: PrismaClient,
  evento: EventoAuditoria
): Promise<void> {
  try {
    await prisma.logAuditoria.create({
      data: {
        usuarioId: evento.usuarioId ?? null,
        accion: evento.accion,
        entidad: evento.entidad,
        entidadId: evento.entidadId ?? null,
        detalle: evento.detalle ? evento.detalle.slice(0, 500) : null,
      },
    });
  } catch (error) {
    // La auditoría nunca debe tumbar la operación clínica; se registra el fallo.
    console.error('No se pudo registrar el evento de auditoría:', error);
  }
}
