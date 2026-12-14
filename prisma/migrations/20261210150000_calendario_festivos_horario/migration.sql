-- ============================================================================
-- 20261210150000_calendario_festivos_horario
-- 1. Festivos: tabla "Festivo" con tipo NACIONAL/LOCAL y clínica opcional
--    (null = nacional, aplica a todas). La agenda la consulta para marcar días.
-- 2. Horario por clínica: "Clinica"."horarioSemanal" (JSONB) con la estructura
--    [{ dia: 0-6, tramos: [{ desde: "HH:MM", hasta: "HH:MM" }] }] — seguido
--    (1 tramo) o partido (2 tramos), en pasos de 15 minutos. Los campos
--    horaInicio/horaFin se mantienen como rango resumido para compatibilidad.
-- ============================================================================

-- CreateEnum
CREATE TYPE "TipoFestivo" AS ENUM ('NACIONAL', 'LOCAL');

-- CreateTable
CREATE TABLE "Festivo" (
    "id" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "tipo" "TipoFestivo" NOT NULL DEFAULT 'NACIONAL',
    "clinicaId" TEXT,
    "nombre" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Festivo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Festivo_fecha_idx" ON "Festivo"("fecha");
CREATE INDEX "Festivo_clinicaId_fecha_idx" ON "Festivo"("clinicaId", "fecha");

-- AddForeignKey
ALTER TABLE "Festivo" ADD CONSTRAINT "Festivo_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Clinica" ADD COLUMN "horarioSemanal" JSONB;
