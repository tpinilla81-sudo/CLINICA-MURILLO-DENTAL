-- ============================================================================
-- 20261227130000_consentimientos_global
-- La BD de consentimientos pasa a ser COMÚN a toda la EMPRESA (todas las
-- clínicas pertenecen a la misma empresa): un documento se adapta UNA sola
-- vez con la IDENTIDAD DE LA EMPRESA y luego se marca con un TICK por
-- clínica en cuáles sirve.
--
--   * IdentidadEmpresa (nueva, fila única id='empresa'): nombre comercial,
--     razón social, CIF, dirección, ciudad, teléfono, email y logo que usa
--     el CONVERSOR para reemplazar la identidad del documento de origen.
--     Se inicializa con los datos de la primera clínica y con la identidad
--     fiscal que pudiera haberse guardado antes en Clinica.
--   * ConsentimientoClinico: + "clinicas" JSONB (snapshot de ticks
--     [{ id, codigo, nombre }] — en qué clínicas sirve esta versión). Las
--     filas existentes heredan el tick de su clínica original. La unicidad
--     pasa a ser (nombre, version) — la BD es global — y desaparece
--     clinicaId (el permiso de acceso a la sección lo controla todo).
--   * Clinica: se retiran razonSocial/cif/email/logoUrl (copiados antes a
--     IdentidadEmpresa): la identidad del conversor ya no es por clínica.
--
-- La migración conserva todos los datos: los documentos existentes siguen
-- sirviendo exactamente en la clínica en la que estaban.
-- ============================================================================

-- CreateTable: identidad de la EMPRESA (fila única)
CREATE TABLE "IdentidadEmpresa" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL DEFAULT '',
    "razonSocial" TEXT NOT NULL DEFAULT '',
    "cif" TEXT NOT NULL DEFAULT '',
    "direccion" TEXT NOT NULL DEFAULT '',
    "ciudad" TEXT NOT NULL DEFAULT '',
    "telefono" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentidadEmpresa_pkey" PRIMARY KEY ("id")
);

-- Fila única 'empresa': base = primera clínica; identidad fiscal = primera
-- clínica que la tuviera definida (de la migración anterior, si se usó).
INSERT INTO "IdentidadEmpresa"
    ("id", "nombre", "razonSocial", "cif", "direccion", "ciudad", "telefono", "email", "logoUrl", "updatedAt")
SELECT
    'empresa',
    COALESCE((SELECT c."nombre" FROM "Clinica" c ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."razonSocial" FROM "Clinica" c WHERE c."razonSocial" IS NOT NULL AND c."razonSocial" <> '' ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."cif" FROM "Clinica" c WHERE c."cif" IS NOT NULL AND c."cif" <> '' ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."direccion" FROM "Clinica" c ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."ciudad" FROM "Clinica" c ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."telefono" FROM "Clinica" c ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."email" FROM "Clinica" c WHERE c."email" IS NOT NULL AND c."email" <> '' ORDER BY c."id" LIMIT 1), ''),
    COALESCE((SELECT c."logoUrl" FROM "Clinica" c WHERE c."logoUrl" IS NOT NULL AND c."logoUrl" <> '' ORDER BY c."id" LIMIT 1), ''),
    now()
WHERE NOT EXISTS (SELECT 1 FROM "IdentidadEmpresa" WHERE "id" = 'empresa');

-- AlterTable: ticks de clínicas en cada versión (snapshot [{id,codigo,nombre}])
ALTER TABLE "ConsentimientoClinico" ADD COLUMN "clinicas" JSONB;

-- Las versiones existentes sirven exactamente en su clínica original.
UPDATE "ConsentimientoClinico" d
SET "clinicas" = COALESCE(
    (SELECT jsonb_build_array(
        jsonb_build_object('id', c."id", 'codigo', c."codigo", 'nombre', c."nombre")
    )
    FROM "Clinica" c WHERE c."id" = d."clinicaId"),
    '[]'::jsonb
);

-- Unicidad GLOBAL de la cadena de versiones (la BD es de toda la empresa).
DROP INDEX "ConsentimientoClinico_clinicaId_nombre_version_key";
DROP INDEX "ConsentimientoClinico_clinicaId_nombre_version_idx";
DROP INDEX "ConsentimientoClinico_clinicaId_estado_idx";
CREATE UNIQUE INDEX "ConsentimientoClinico_nombre_version_key" ON "ConsentimientoClinico"("nombre", "version");
CREATE INDEX "ConsentimientoClinico_estado_idx" ON "ConsentimientoClinico"("estado");

-- La clínica ya no forma parte del documento: en su lugar, los ticks.
ALTER TABLE "ConsentimientoClinico" DROP CONSTRAINT "ConsentimientoClinico_clinicaId_fkey";
ALTER TABLE "ConsentimientoClinico" DROP COLUMN "clinicaId";

-- La identidad del conversor vive (una sola vez) en IdentidadEmpresa.
ALTER TABLE "Clinica" DROP COLUMN "razonSocial";
ALTER TABLE "Clinica" DROP COLUMN "cif";
ALTER TABLE "Clinica" DROP COLUMN "email";
ALTER TABLE "Clinica" DROP COLUMN "logoUrl";
