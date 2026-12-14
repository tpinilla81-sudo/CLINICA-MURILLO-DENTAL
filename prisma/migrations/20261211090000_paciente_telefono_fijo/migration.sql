-- ============================================================================
-- 20261211090000_paciente_telefono_fijo
-- Contacto del paciente: además del móvil (que es el canal de WhatsApp de los
-- recordatorios automáticos de cita), se puede registrar un TELÉFONO FIJO.
-- Columna nullable: los pacientes existentes no cambian en nada.
-- ============================================================================

-- AlterTable "Paciente": teléfono fijo de contacto (no WhatsApp)
ALTER TABLE "Paciente" ADD COLUMN "telefonoFijo" TEXT;
