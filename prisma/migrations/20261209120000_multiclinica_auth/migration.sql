-- ============================================================================
-- 20261209120000_multiclinica_auth
-- Extensión NO destructiva del modelo "7 pilares" para cubrir lo que la app
-- ya hacía en el navegador pero no tenía soporte en base de datos:
--   1. Tabla "Clinica" (la app es multiclínica: Zaragoza-Madrid, Cortes-Navarra, Zaragoza-Cadena).
--   2. Credenciales y permisos en "Usuario" (contraseña scrypt, clínicas y secciones permitidas).
--   3. Vínculo de entidades operativas a clínica (Sillon, Cita, Paciente, CierreEmpresa, ItemStock, TrabajoLaboratorio).
--   4. Tipo de Tetoque SIN_MOLESTIAS (estado del formulario del Pilar 02).
--   5. Índices de soporte para agenda, historia clínica y auditoría.
-- La migración original 20261126184410_init_clinica queda intacta.
-- ============================================================================

-- AlterEnum (colocado primero: en PG >= 12 un valor nuevo no puede usarse en la misma transacción)
ALTER TYPE "TipoTetoque" ADD VALUE 'SIN_MOLESTIAS';

-- CreateTable
CREATE TABLE "Clinica" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL DEFAULT 'CLN',
    "nombre" TEXT NOT NULL,
    "ciudad" TEXT NOT NULL DEFAULT '',
    "direccion" TEXT NOT NULL DEFAULT '',
    "telefono" TEXT NOT NULL DEFAULT '',
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "horaInicio" INTEGER NOT NULL DEFAULT 9,
    "horaFin" INTEGER NOT NULL DEFAULT 20,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Clinica_pkey" PRIMARY KEY ("id")
);

-- AlterTable Usuario: credenciales y permisos (se añaden compatibles y luego se endurecen)
ALTER TABLE "Usuario" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "Usuario" ADD COLUMN "especialidad" TEXT;
ALTER TABLE "Usuario" ADD COLUMN "colorAgenda" TEXT;
ALTER TABLE "Usuario" ADD COLUMN "clinicasPermitidas" TEXT[];
UPDATE "Usuario" SET "clinicasPermitidas" = ARRAY[]::TEXT[];
ALTER TABLE "Usuario" ALTER COLUMN "clinicasPermitidas" SET NOT NULL;
ALTER TABLE "Usuario" ADD COLUMN "seccionesPermitidas" TEXT[];
UPDATE "Usuario" SET "seccionesPermitidas" = ARRAY[]::TEXT[];
ALTER TABLE "Usuario" ALTER COLUMN "seccionesPermitidas" SET NOT NULL;

-- AlterTable: vínculo clínica (nullable para no romper datos existentes)
ALTER TABLE "Sillon" ADD COLUMN "tipo" TEXT;
ALTER TABLE "Sillon" ADD COLUMN "clinicaId" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "medicacion" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "clinicaId" TEXT;
ALTER TABLE "Cita" ADD COLUMN "clinicaId" TEXT;
ALTER TABLE "CierreEmpresa" ADD COLUMN "clinicaId" TEXT;
ALTER TABLE "ItemStock" ADD COLUMN "clinicaId" TEXT;
ALTER TABLE "TrabajoLaboratorio" ADD COLUMN "clinicaId" TEXT;

-- CreateIndex
CREATE INDEX "AusenciaPersonal_usuarioId_fechaInicio_idx" ON "AusenciaPersonal"("usuarioId", "fechaInicio");
CREATE INDEX "CierreEmpresa_fechaInicio_fechaFin_idx" ON "CierreEmpresa"("fechaInicio", "fechaFin");
CREATE INDEX "Paciente_apellidos_nombre_idx" ON "Paciente"("apellidos", "nombre");
CREATE INDEX "Paciente_telefonoMovil_idx" ON "Paciente"("telefonoMovil");
CREATE INDEX "Paciente_clinicaId_idx" ON "Paciente"("clinicaId");
CREATE INDEX "Cita_fechaHoraInicio_idx" ON "Cita"("fechaHoraInicio");
CREATE INDEX "Cita_clinicaId_fechaHoraInicio_idx" ON "Cita"("clinicaId", "fechaHoraInicio");
CREATE INDEX "Cita_doctorId_fechaHoraInicio_idx" ON "Cita"("doctorId", "fechaHoraInicio");
CREATE INDEX "Cita_sillonId_fechaHoraInicio_idx" ON "Cita"("sillonId", "fechaHoraInicio");
CREATE INDEX "RecordatorioWhatsApp_estado_programadoPara_idx" ON "RecordatorioWhatsApp"("estado", "programadoPara");
CREATE INDEX "RegistroOdontograma_pacienteId_piezaDental_idx" ON "RegistroOdontograma"("pacienteId", "piezaDental");
CREATE INDEX "NotaClinica_pacienteId_fechaRegistro_idx" ON "NotaClinica"("pacienteId", "fechaRegistro");
CREATE INDEX "ConsentimientoFirma_pacienteId_idx" ON "ConsentimientoFirma"("pacienteId");
CREATE INDEX "PruebaClinica_pacienteId_idx" ON "PruebaClinica"("pacienteId");
CREATE INDEX "RevisionTetoque_pacienteId_fechaRegistro_idx" ON "RevisionTetoque"("pacienteId", "fechaRegistro");
CREATE INDEX "Presupuesto_pacienteId_fechaEmision_idx" ON "Presupuesto"("pacienteId", "fechaEmision");
CREATE INDEX "Cobro_pacienteId_fechaCobro_idx" ON "Cobro"("pacienteId", "fechaCobro");
CREATE INDEX "TrabajoLaboratorio_estado_fechaPrevista_idx" ON "TrabajoLaboratorio"("estado", "fechaPrevista");
CREATE INDEX "ItemStock_clinicaId_idx" ON "ItemStock"("clinicaId");
CREATE INDEX "LogAuditoria_createdAt_idx" ON "LogAuditoria"("createdAt");

-- AddForeignKey
ALTER TABLE "Sillon" ADD CONSTRAINT "Sillon_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Paciente" ADD CONSTRAINT "Paciente_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CierreEmpresa" ADD CONSTRAINT "CierreEmpresa_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ItemStock" ADD CONSTRAINT "ItemStock_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TrabajoLaboratorio" ADD CONSTRAINT "TrabajoLaboratorio_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
