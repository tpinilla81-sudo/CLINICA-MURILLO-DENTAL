-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ADMIN', 'RECEPCION', 'ODONTOLOGO', 'AUXILIAR', 'GERENCIA');

-- CreateEnum
CREATE TYPE "EstadoCita" AS ENUM ('PROGRAMADA', 'CONFIRMADA_WHATSAPP', 'EN_SALA_ESPERA', 'EN_GABINETE', 'COMPLETADA', 'CANCELADA', 'NO_PRESENTADO');

-- CreateEnum
CREATE TYPE "EstadoRecordatorio" AS ENUM ('PENDIENTE', 'ENVIADO', 'CONFIRMADO', 'SIN_RESPUESTA', 'ERROR');

-- CreateEnum
CREATE TYPE "TipoTetoque" AS ENUM ('AJUSTE_OCLUSION', 'SENSIBILIDAD_POST', 'MOLESTIA_LEVE', 'CONTROL_PROTESIS', 'REVISION_CIRUGIA');

-- CreateEnum
CREATE TYPE "EstadoPresupuesto" AS ENUM ('BORRADOR', 'PRESENTADO', 'ACEPTADO', 'EN_CURSO', 'COMPLETADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "MedioPago" AS ENUM ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'FINANCIACION', 'BIZUM');

-- CreateEnum
CREATE TYPE "TipoAusencia" AS ENUM ('VACACIONES', 'BAJA_MEDICA', 'ASUNTO_PROPIO', 'FORMACION');

-- CreateEnum
CREATE TYPE "EstadoSolicitud" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "legacyId" TEXT,
    "nombre" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT,
    "rol" "RolUsuario" NOT NULL DEFAULT 'RECEPCION',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "comisionPorcentaje" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoLaboral" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipoContrato" TEXT NOT NULL,
    "horasSemanales" DECIMAL(5,2) NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "observaciones" TEXT,

    CONSTRAINT "ContratoLaboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HorarioTurno" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "diaSemana" INTEGER NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFin" TEXT NOT NULL,
    "sillonAsignado" TEXT,

    CONSTRAINT "HorarioTurno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistroFichaje" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "entradaAt" TIMESTAMP(3) NOT NULL,
    "salidaAt" TIMESTAMP(3),
    "pausaMinutos" INTEGER NOT NULL DEFAULT 0,
    "notas" TEXT,

    CONSTRAINT "RegistroFichaje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AusenciaPersonal" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" "TipoAusencia" NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "motivo" TEXT,

    CONSTRAINT "AusenciaPersonal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CierreEmpresa" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3) NOT NULL,
    "bloqueaAgenda" BOOLEAN NOT NULL DEFAULT true,
    "pausaWhatsapp" BOOLEAN NOT NULL DEFAULT true,
    "notas" TEXT,

    CONSTRAINT "CierreEmpresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paciente" (
    "id" TEXT NOT NULL,
    "legacyId" TEXT,
    "numHistoria" TEXT,
    "nombre" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "dniNie" TEXT,
    "telefonoMovil" TEXT NOT NULL,
    "aceptaWhatsapp" BOOLEAN NOT NULL DEFAULT true,
    "email" TEXT,
    "fechaNacimiento" TIMESTAMP(3),
    "alergias" TEXT,
    "antecedentesMed" TEXT,
    "historialLegado" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Paciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sillon" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Sillon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cita" (
    "id" TEXT NOT NULL,
    "legacyId" TEXT,
    "pacienteId" TEXT NOT NULL,
    "doctorId" TEXT,
    "sillonId" TEXT,
    "fechaHoraInicio" TIMESTAMP(3) NOT NULL,
    "duracionMinutos" INTEGER NOT NULL DEFAULT 30,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoCita" NOT NULL DEFAULT 'PROGRAMADA',
    "esRevisionTetoque" BOOLEAN NOT NULL DEFAULT false,
    "notasRecepcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cita_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecordatorioWhatsApp" (
    "id" TEXT NOT NULL,
    "citaId" TEXT NOT NULL,
    "tipoEnvio" TEXT NOT NULL,
    "mensajeEnviado" TEXT NOT NULL,
    "programadoPara" TIMESTAMP(3) NOT NULL,
    "enviadoAt" TIMESTAMP(3),
    "respondidoAt" TIMESTAMP(3),
    "estado" "EstadoRecordatorio" NOT NULL DEFAULT 'PENDIENTE',

    CONSTRAINT "RecordatorioWhatsApp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistroOdontograma" (
    "id" TEXT NOT NULL,
    "piezaDental" INTEGER NOT NULL,
    "caraDental" TEXT NOT NULL,
    "estadoHallazgo" TEXT NOT NULL,
    "notas" TEXT,
    "registradoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pacienteId" TEXT NOT NULL,

    CONSTRAINT "RegistroOdontograma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotaClinica" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "autorId" TEXT,
    "titulo" TEXT NOT NULL,
    "evolucion" TEXT NOT NULL,
    "fechaRegistro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotaClinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentimientoFirma" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "documentoNombre" TEXT NOT NULL,
    "firmado" BOOLEAN NOT NULL DEFAULT false,
    "firmadoAt" TIMESTAMP(3),
    "rutaArchivo" TEXT,

    CONSTRAINT "ConsentimientoFirma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PruebaClinica" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "tipoPrueba" TEXT NOT NULL,
    "descripcion" TEXT,
    "rutaArchivo" TEXT NOT NULL,
    "fechaPrueba" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PruebaClinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionTetoque" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "doctorId" TEXT,
    "citaOrigenId" TEXT,
    "citaControlId" TEXT,
    "tipo" "TipoTetoque" NOT NULL,
    "piezaDental" INTEGER,
    "descripcionSintoma" TEXT NOT NULL,
    "ajusteRealizado" TEXT,
    "requiereSeguimientoWa" BOOLEAN NOT NULL DEFAULT true,
    "resuelto" BOOLEAN NOT NULL DEFAULT false,
    "fechaRegistro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevisionTetoque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Presupuesto" (
    "id" TEXT NOT NULL,
    "legacyId" TEXT,
    "codigo" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "creadorId" TEXT,
    "estado" "EstadoPresupuesto" NOT NULL DEFAULT 'BORRADOR',
    "totalBruto" DECIMAL(10,2) NOT NULL,
    "descuentoImporte" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "totalFinal" DECIMAL(10,2) NOT NULL,
    "fechaEmision" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaAceptacion" TIMESTAMP(3),

    CONSTRAINT "Presupuesto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineaPresupuesto" (
    "id" TEXT NOT NULL,
    "presupuestoId" TEXT NOT NULL,
    "fase" INTEGER NOT NULL DEFAULT 1,
    "concepto" TEXT NOT NULL,
    "piezaDental" INTEGER,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "realizado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "LineaPresupuesto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cobro" (
    "id" TEXT NOT NULL,
    "legacyId" TEXT,
    "pacienteId" TEXT NOT NULL,
    "presupuestoId" TEXT,
    "registradoPorId" TEXT,
    "importe" DECIMAL(10,2) NOT NULL,
    "medioPago" "MedioPago" NOT NULL,
    "esAnticipo" BOOLEAN NOT NULL DEFAULT false,
    "fechaCobro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notas" TEXT,

    CONSTRAINT "Cobro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrabajoLaboratorio" (
    "id" TEXT NOT NULL,
    "laboratorioNombre" TEXT NOT NULL,
    "tipoTrabajo" TEXT NOT NULL,
    "piezaOArcada" TEXT,
    "fechaEnvio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaPrevista" TIMESTAMP(3),
    "fechaRecepcion" TIMESTAMP(3),
    "estado" TEXT NOT NULL DEFAULT 'ENVIADO',
    "costeEstimado" DECIMAL(10,2),

    CONSTRAINT "TrabajoLaboratorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemStock" (
    "id" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "cantidadActual" INTEGER NOT NULL DEFAULT 0,
    "stockMinimo" INTEGER NOT NULL DEFAULT 5,
    "loteActual" TEXT,
    "fechaCaducidad" TIMESTAMP(3),

    CONSTRAINT "ItemStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAuditoria" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_legacyId_key" ON "Usuario"("legacyId");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Paciente_legacyId_key" ON "Paciente"("legacyId");

-- CreateIndex
CREATE UNIQUE INDEX "Paciente_numHistoria_key" ON "Paciente"("numHistoria");

-- CreateIndex
CREATE UNIQUE INDEX "Cita_legacyId_key" ON "Cita"("legacyId");

-- CreateIndex
CREATE UNIQUE INDEX "Presupuesto_legacyId_key" ON "Presupuesto"("legacyId");

-- CreateIndex
CREATE UNIQUE INDEX "Presupuesto_codigo_key" ON "Presupuesto"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "Cobro_legacyId_key" ON "Cobro"("legacyId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemStock_referencia_key" ON "ItemStock"("referencia");

-- AddForeignKey
ALTER TABLE "ContratoLaboral" ADD CONSTRAINT "ContratoLaboral_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HorarioTurno" ADD CONSTRAINT "HorarioTurno_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistroFichaje" ADD CONSTRAINT "RegistroFichaje_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusenciaPersonal" ADD CONSTRAINT "AusenciaPersonal_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_sillonId_fkey" FOREIGN KEY ("sillonId") REFERENCES "Sillon"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordatorioWhatsApp" ADD CONSTRAINT "RecordatorioWhatsApp_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistroOdontograma" ADD CONSTRAINT "RegistroOdontograma_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotaClinica" ADD CONSTRAINT "NotaClinica_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotaClinica" ADD CONSTRAINT "NotaClinica_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentimientoFirma" ADD CONSTRAINT "ConsentimientoFirma_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PruebaClinica" ADD CONSTRAINT "PruebaClinica_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionTetoque" ADD CONSTRAINT "RevisionTetoque_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionTetoque" ADD CONSTRAINT "RevisionTetoque_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionTetoque" ADD CONSTRAINT "RevisionTetoque_citaOrigenId_fkey" FOREIGN KEY ("citaOrigenId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionTetoque" ADD CONSTRAINT "RevisionTetoque_citaControlId_fkey" FOREIGN KEY ("citaControlId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Presupuesto" ADD CONSTRAINT "Presupuesto_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Presupuesto" ADD CONSTRAINT "Presupuesto_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineaPresupuesto" ADD CONSTRAINT "LineaPresupuesto_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "Presupuesto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "Presupuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobro" ADD CONSTRAINT "Cobro_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAuditoria" ADD CONSTRAINT "LogAuditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
