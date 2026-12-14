-- ============================================================================
-- 20261211160000_consentimientos_informados
-- Módulo de Consentimientos Informados con firma en tablet.
--
--   * PlantillaConsentimiento : plantillas PDF base ya limpias + definición
--     (JSONB) de los campos clínicos opcionales que rellena recepción antes
--     de pasar la tablet (piezas dentales, motivo, condiciones...).
--   * SesionConsentimiento    : la tanda enviada desde la ficha del paciente
--     al mostrador: token aleatorio + código corto para la tablet, snapshot
--     JSONB de los datos del paciente y estado de la cola.
--   * ConsentimientoFirmado   : la cola ordenada de la sesión Y el documento
--     firmado: PDF consolidado final en BYTEA + hash SHA-256 + datos del
--     paciente y campos clínicos aplicados en JSONB.
--   * "Paciente"              : + direccion, poblacion, tutorNombre y
--     tutorDni (todos nullable) para poder imprimirlos en el PDF consolidado.
--
-- Adaptado al proyecto: identificadores citados en el mismo estilo que las
-- 24 tablas existentes (tablas PascalCase, columnas camelCase, id TEXT=cuid
-- generado por el cliente Prisma, FK CASCADE sobre "Paciente" como el resto
-- de relaciones del paciente).
--
-- CÓMO SE APLICA (recomendado): NO ejecutar a mano en la consola de Neon.
-- El build de producción de Vercel ya aplica las migraciones pendientes con
-- `prisma migrate deploy` (scripts/vercel-build.sh, conexión directa de
-- Neon derivada de DATABASE_URL) y las registra en "_prisma_migrations".
-- Como alternativa controlada existe /api/admin/migraciones (solo GESTOR),
-- que aplica y registra con el mismo checksum. Si se aplicara a mano en la
-- consola de Neon, habría que insertar después la fila en
-- "_prisma_migrations" (nombre + checksum SHA-256 de este fichero) para que
-- un deploy posterior no intente repetirla.
--
-- Migración SOLO ADITIVA: todas las columnas nuevas de "Paciente" son
-- nullable y las tablas nuevas están vacías. Nada cambia para los datos
-- existentes.
-- ============================================================================

-- AlterTable: dirección/población/tutor del paciente para los consentimientos
ALTER TABLE "Paciente" ADD COLUMN "direccion" TEXT, ADD COLUMN "poblacion" TEXT, ADD COLUMN "tutorNombre" TEXT, ADD COLUMN "tutorDni" TEXT;

-- CreateEnum
CREATE TYPE "EstadoSesionConsentimiento" AS ENUM ('PENDIENTE', 'EN_CURSO', 'COMPLETADA', 'ANULADA', 'EXPIRADA');

-- CreateEnum
CREATE TYPE "EstadoItemConsentimiento" AS ENUM ('PENDIENTE', 'FIRMADO', 'OMITIDO');

-- CreateTable
CREATE TABLE "PlantillaConsentimiento" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "definicionCampos" JSONB NOT NULL,
    "pdfData" BYTEA NOT NULL,
    "pdfPaginas" INTEGER NOT NULL DEFAULT 1,
    "creadorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantillaConsentimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SesionConsentimiento" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "clinicaId" TEXT,
    "estado" "EstadoSesionConsentimiento" NOT NULL DEFAULT 'PENDIENTE',
    "patientData" JSONB NOT NULL,
    "creadorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completadaAt" TIMESTAMP(3),

    CONSTRAINT "SesionConsentimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentimientoFirmado" (
    "id" TEXT NOT NULL,
    "sesionId" TEXT NOT NULL,
    "plantillaId" TEXT NOT NULL,
    "plantillaNombre" TEXT NOT NULL,
    "plantillaVersion" INTEGER NOT NULL DEFAULT 1,
    "pacienteId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoItemConsentimiento" NOT NULL DEFAULT 'PENDIENTE',
    "camposClinicos" JSONB NOT NULL,
    "patientData" JSONB NOT NULL,
    "firmanteRol" TEXT,
    "firmanteNombre" TEXT,
    "firmaPng" BYTEA,
    "pdfData" BYTEA,
    "pdfHash" TEXT,
    "pdfNombre" TEXT,
    "firmadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsentimientoFirmado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlantillaConsentimiento_nombre_key" ON "PlantillaConsentimiento"("nombre");
CREATE INDEX "PlantillaConsentimiento_activo_idx" ON "PlantillaConsentimiento"("activo");

-- CreateIndex
CREATE UNIQUE INDEX "SesionConsentimiento_token_key" ON "SesionConsentimiento"("token");
CREATE UNIQUE INDEX "SesionConsentimiento_codigo_key" ON "SesionConsentimiento"("codigo");
CREATE INDEX "SesionConsentimiento_pacienteId_createdAt_idx" ON "SesionConsentimiento"("pacienteId", "createdAt");
CREATE INDEX "SesionConsentimiento_estado_idx" ON "SesionConsentimiento"("estado");

-- CreateIndex
CREATE INDEX "ConsentimientoFirmado_sesionId_orden_idx" ON "ConsentimientoFirmado"("sesionId", "orden");
CREATE INDEX "ConsentimientoFirmado_pacienteId_firmadoAt_idx" ON "ConsentimientoFirmado"("pacienteId", "firmadoAt");
CREATE INDEX "ConsentimientoFirmado_estado_idx" ON "ConsentimientoFirmado"("estado");

-- AddForeignKey
ALTER TABLE "PlantillaConsentimiento" ADD CONSTRAINT "PlantillaConsentimiento_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_sesionId_fkey" FOREIGN KEY ("sesionId") REFERENCES "SesionConsentimiento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaConsentimiento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
