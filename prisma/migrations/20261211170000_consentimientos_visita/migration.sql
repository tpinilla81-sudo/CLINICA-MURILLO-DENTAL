-- ============================================================================
-- 20261211170000_consentimientos_visita
-- Consentimientos lanzados desde la AGENDA (consentimientos de la visita):
-- 1. PlantillaConsentimiento.palabrasClave (JSONB, nullable): términos que
--    activan la sugerencia automática de la plantilla al abrir el modal de
--    consentimientos en una cita de la agenda. Se comparan sin acentos ni
--    mayúsculas contra el motivo de la cita y el tratamiento de la visita.
-- 2. SesionConsentimiento.citaId (TEXT, nullable) + FK → Cita (SetNull):
--    traza desde qué visita se lanzó la tanda (null = lanzada desde la ficha
--    del paciente). Con índice para las consultas de la agenda.
-- Ambos cambios son aditivos y no afectan a los datos existentes.
-- ============================================================================

-- AlterTable
ALTER TABLE "PlantillaConsentimiento" ADD COLUMN     "palabrasClave" JSONB;

-- AlterTable
ALTER TABLE "SesionConsentimiento" ADD COLUMN     "citaId" TEXT;

-- CreateIndex
CREATE INDEX "SesionConsentimiento_citaId_idx" ON "SesionConsentimiento"("citaId");

-- AddForeignKey
ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
