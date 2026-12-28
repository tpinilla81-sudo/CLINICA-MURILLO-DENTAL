-- Ficha del paciente al nivel del software anterior de la clínica:
-- dirección completa (provincia y código postal), seguro médico,
-- observaciones administrativas y reclamaciones (notas de salud).

ALTER TABLE "Paciente" ADD COLUMN "provincia" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "codigoPostal" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "seguroMedico" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "observaciones" TEXT;
ALTER TABLE "Paciente" ADD COLUMN "reclamaciones" TEXT;
