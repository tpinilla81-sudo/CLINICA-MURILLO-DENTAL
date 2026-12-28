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

// Catálogo de referencia (las etiquetas legibles y categorías de color están
// en src/lib/auditoriaVista.ts, compartido con el panel de auditoría).
const ACCIONES_AUDITABLES = [
  // Control de acceso
  'LOGIN_OK',
  'LOGIN_ERROR',
  'LOGOUT',
  'BLOQUEO_INACTIVIDAD',
  'ACCESO_DENEGADO',
  // Pacientes
  'PACIENTE_CREADO',
  'PACIENTE_EDITADO',
  'PACIENTE_CONTACTO',
  'PACIENTE_ELIMINADO',
  'PACIENTE_CLINICA_PRINCIPAL',
  'FICHA_CONSULTADA',
  'ODONTOGRAMA_REGISTRADO',
  'NOTA_CLINICA',
  'TETOQUE_REGISTRADO',
  'TETOQUE_RESUELTO',
  // Agenda y equipo
  'CITA_CREADA',
  'CITA_ESTADO',
  'AUSENCIA_CREADA',
  'AUSENCIA_ELIMINADA',
  'FESTIVO_CREADO',
  'FESTIVO_ELIMINADO',
  // Económicos y operativa
  'PRESUPUESTO_CREADO',
  'PRESUPUESTO_ESTADO',
  'PRESUPUESTO_TRASPASADO',
  'COBRO_REGISTRADO',
  'CIERRE_CREADO',
  'STOCK_ACTUALIZADO',
  'LAB_REGISTRADO',
  // Catálogo, inventario, facturación y procesos
  'CATALOGO_CREADO',
  'CATALOGO_ACTUALIZADO',
  'CATALOGO_DESACTIVADO',
  'INVENTARIO_CREADO',
  'INVENTARIO_ACTUALIZADO',
  'INVENTARIO_MOVIMIENTO',
  'FACTURA_CREADA',
  'FACTURA_ESTADO',
  'PROCESO_CREADO',
  'PROCESO_ESTADO',
  'PROCESO_ITEM_REALIZADO',
  // Consentimientos
  'CONSENT_PLANTILLA_CREADA',
  'CONSENT_PLANTILLA_ACTUALIZADA',
  'CONSENT_PLANTILLA_ELIMINADA',
  'CONSENT_PLANTILLA_REPROCESADA',
  'CONSENT_SESION_CREADA',
  'CONSENT_SESION_ANULADA',
  'CONSENT_FIRMADO',
  'CONSENT_OMITIDO',
  'CONSENT_PDF_DESCARGADO',
  // Consentimientos — BD por clínica (sección aislada)
  'CONSENT_BD_CREADO',
  'CONSENT_BD_ACTUALIZADO',
  'CONSENT_BD_ELIMINADO',
  'CONSENT_BD_VERSION_CREADA',
  'CONSENT_BD_IDENTIDAD_ACTUALIZADA',
  'CONSENT_BD_VINCULO_PREPARADO',
  'CONSENT_BD_ARCHIVO_DESCARGADO',
  // Administración
  'USUARIO_CREADO',
  'USUARIO_ACTUALIZADO',
  'USUARIO_DESACTIVADO',
  'USUARIO_ELIMINADO',
  'CLINICA_CREADA',
  'CLINICA_ACTUALIZADA',
  'CLINICA_ELIMINADA',
  'MIGRACION_APLICADA',
  // Sistema y meta-auditoría
  'RECORDATORIO_CRON',
  'AUDITORIA_CONSULTADA',
  'AUDITORIA_EXPORTADA',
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
