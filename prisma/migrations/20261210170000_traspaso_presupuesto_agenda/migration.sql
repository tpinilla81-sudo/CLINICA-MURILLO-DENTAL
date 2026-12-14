-- ============================================================================
-- 20261210170000_traspaso_presupuesto_agenda
-- Flujo operativo: [Cliente/Paciente] → [Presupuesto] → [Traspasado/Orden] →
-- [AGENDA PLANIFICADA] → [Facturación].
--
-- Un presupuesto aceptado se "traspasa" a la agenda: cada línea pendiente genera
-- una cita PROGRAMADA vinculada a su línea y a su presupuesto, y la línea queda
-- marcada con "traspasadoAt" (orden emitida). Al completar la cita, la línea se
-- marca como realizada. No destructivo: todas las columnas son nullable y las
-- líneas existentes siguen funcionando igual (traspasadoAt = NULL = pendiente).
-- ============================================================================

-- AlterTable "Cita": vínculo con presupuesto y línea de origen (nullable)
ALTER TABLE "Cita" ADD COLUMN "presupuestoId" TEXT;
ALTER TABLE "Cita" ADD COLUMN "lineaPresupuestoId" TEXT;

-- AlterTable "LineaPresupuesto": marca de traspaso a agenda (orden planificada)
ALTER TABLE "LineaPresupuesto" ADD COLUMN "traspasadoAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Cita_presupuestoId_idx" ON "Cita"("presupuestoId");

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "Presupuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_lineaPresupuestoId_fkey" FOREIGN KEY ("lineaPresupuestoId") REFERENCES "LineaPresupuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
