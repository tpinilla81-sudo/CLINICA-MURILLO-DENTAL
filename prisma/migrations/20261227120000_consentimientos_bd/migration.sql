-- ============================================================================
-- 20261227120000_consentimientos_bd
-- Sección aislada «Consentimientos» (BD de consentimientos por clínica).
--
--   * "Clinica"               : + razonSocial, cif, email y logoUrl (todos
--     nullable). Identidad fiscal/de contacto que el CONVERSOR usa para
--     sustituir en los documentos la identidad de la clínica de origen por
--     la de la clínica activa.
--   * ConsentimientoClinico   : una fila por VERSIÓN de documento adaptado.
--     Terna única (clinicaId, nombre, version); estado BORRADOR/VIGENTE/
--     ARCHIVADO; archivo original en BYTEA; texto original extraído y texto
--     adaptado; JSONB de cambios de identidad (trazabilidad), de tratamientos
--     enlazados (selector por tratamiento) y del vínculo preparado para
--     adjuntar el snapshot al paciente/cita; quién lo adaptó y cuándo.
--
-- Migración SOLO ADITIVA: columnas nuevas nullable y tabla nueva vacía.
-- Nada cambia para los datos existentes. Se aplica con `prisma migrate
-- deploy` (build de Vercel) o /api/admin/migraciones (solo GESTOR).
-- ============================================================================

-- AlterTable: identidad fiscal y de contacto de la clínica
ALTER TABLE "Clinica" ADD COLUMN "razonSocial" TEXT;
ALTER TABLE "Clinica" ADD COLUMN "cif" TEXT;
ALTER TABLE "Clinica" ADD COLUMN "email" TEXT;
ALTER TABLE "Clinica" ADD COLUMN "logoUrl" TEXT;

-- CreateEnum
CREATE TYPE "EstadoConsentimientoClinico" AS ENUM ('BORRADOR', 'VIGENTE', 'ARCHIVADO');

-- CreateTable
CREATE TABLE "ConsentimientoClinico" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoConsentimientoClinico" NOT NULL DEFAULT 'BORRADOR',
    "archivoNombre" TEXT NOT NULL,
    "archivoTipo" TEXT NOT NULL,
    "archivoData" BYTEA NOT NULL,
    "textoOriginal" TEXT,
    "textoAdaptado" TEXT,
    "cambiosIdentidad" JSONB,
    "tratamientos" JSONB,
    "adaptadoPorId" TEXT,
    "adaptadoAt" TIMESTAMP(3),
    "vinculoPreparado" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsentimientoClinico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsentimientoClinico_clinicaId_estado_idx" ON "ConsentimientoClinico"("clinicaId", "estado");

-- CreateIndex
CREATE INDEX "ConsentimientoClinico_clinicaId_nombre_version_idx" ON "ConsentimientoClinico"("clinicaId", "nombre", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ConsentimientoClinico_clinicaId_nombre_version_key" ON "ConsentimientoClinico"("clinicaId", "nombre", "version");

-- AddForeignKey
ALTER TABLE "ConsentimientoClinico" ADD CONSTRAINT "ConsentimientoClinico_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentimientoClinico" ADD CONSTRAINT "ConsentimientoClinico_adaptadoPorId_fkey" FOREIGN KEY ("adaptadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
