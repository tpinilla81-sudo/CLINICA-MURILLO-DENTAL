import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Migraciones administradas desde la app (solo GESTOR, idempotente).
 *
 * Cuando no hay acceso directo a la base de datos (Neon) desde fuera, este
 * endpoint aplica las migraciones pendientes usando la DATABASE_URL del propio
 * entorno y deja en "_prisma_migrations" el mismo registro que dejaría
 * `prisma migrate deploy` (mismo nombre y checksum), de modo que un deploy
 * manual futuro las reconozca como aplicadas y no intente repetirlas.
 *
 * - GET  → estado por migración: { aplicada, pendiente }.
 * - POST → aplica en orden las que falten; las ya aplicadas se saltan.
 *
 * Cada migración define un INDICADOR (una columna o tabla que crea) para
 * detectar si ya está aplicada aunque falte el registro en "_prisma_migrations"
 * (p. ej. aplicada a mano en la consola de Neon). El SQL del fallback usa
 * IF NOT EXISTS / DO $$ ... $$ para ser re-ejecutable sin romper nada.
 *
 * Lista gestionada (en orden):
 *  1. 20261211090000_paciente_telefono_fijo
 *  2. 20261211160000_consentimientos_informados
 *  3. 20261211170000_consentimientos_visita
 */

interface MigracionFallback {
  nombre: string;
  checksum: string;
  /** Tabla y/o columna cuya existencia implica que la migración ya está aplicada. */
  indicador: { tabla: string; columna?: string };
  sql: string;
}

const MIGRACIONES: MigracionFallback[] = [
  {
    nombre: '20261211090000_paciente_telefono_fijo',
    checksum: '3262d20ff61509944433d441e5c806df78654c3cc479828f6a0b4756db56bc81',
    indicador: { tabla: 'Paciente', columna: 'telefonoFijo' },
    sql: `ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "telefonoFijo" TEXT;`,
  },
  {
    nombre: '20261211160000_consentimientos_informados',
    checksum: 'df2decb3a50f5a5a7b35b1312725d3a39c07b294a406aa04cad958683bfde601',
    indicador: { tabla: 'PlantillaConsentimiento' },
    sql: `
ALTER TABLE "Paciente" ADD COLUMN IF NOT EXISTS "direccion" TEXT, ADD COLUMN IF NOT EXISTS "poblacion" TEXT, ADD COLUMN IF NOT EXISTS "tutorNombre" TEXT, ADD COLUMN IF NOT EXISTS "tutorDni" TEXT;

DO $$ BEGIN
  CREATE TYPE "EstadoSesionConsentimiento" AS ENUM ('PENDIENTE', 'EN_CURSO', 'COMPLETADA', 'ANULADA', 'EXPIRADA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EstadoItemConsentimiento" AS ENUM ('PENDIENTE', 'FIRMADO', 'OMITIDO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "PlantillaConsentimiento" (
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

CREATE TABLE IF NOT EXISTS "SesionConsentimiento" (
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

CREATE TABLE IF NOT EXISTS "ConsentimientoFirmado" (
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

CREATE UNIQUE INDEX IF NOT EXISTS "PlantillaConsentimiento_nombre_key" ON "PlantillaConsentimiento"("nombre");
CREATE INDEX IF NOT EXISTS "PlantillaConsentimiento_activo_idx" ON "PlantillaConsentimiento"("activo");

CREATE UNIQUE INDEX IF NOT EXISTS "SesionConsentimiento_token_key" ON "SesionConsentimiento"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "SesionConsentimiento_codigo_key" ON "SesionConsentimiento"("codigo");
CREATE INDEX IF NOT EXISTS "SesionConsentimiento_pacienteId_createdAt_idx" ON "SesionConsentimiento"("pacienteId", "createdAt");
CREATE INDEX IF NOT EXISTS "SesionConsentimiento_estado_idx" ON "SesionConsentimiento"("estado");

CREATE INDEX IF NOT EXISTS "ConsentimientoFirmado_sesionId_orden_idx" ON "ConsentimientoFirmado"("sesionId", "orden");
CREATE INDEX IF NOT EXISTS "ConsentimientoFirmado_pacienteId_firmadoAt_idx" ON "ConsentimientoFirmado"("pacienteId", "firmadoAt");
CREATE INDEX IF NOT EXISTS "ConsentimientoFirmado_estado_idx" ON "ConsentimientoFirmado"("estado");

DO $$ BEGIN
  ALTER TABLE "PlantillaConsentimiento" ADD CONSTRAINT "PlantillaConsentimiento_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_sesionId_fkey" FOREIGN KEY ("sesionId") REFERENCES "SesionConsentimiento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaConsentimiento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ConsentimientoFirmado" ADD CONSTRAINT "ConsentimientoFirmado_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
`,
  },
  {
    nombre: '20261211170000_consentimientos_visita',
    checksum: '9effd67add7082814b0688130028a678f049797bed194e076cae19d3cd404065',
    indicador: { tabla: 'SesionConsentimiento', columna: 'citaId' },
    sql: `
ALTER TABLE "PlantillaConsentimiento" ADD COLUMN IF NOT EXISTS "palabrasClave" JSONB;
ALTER TABLE "SesionConsentimiento" ADD COLUMN IF NOT EXISTS "citaId" TEXT;
CREATE INDEX IF NOT EXISTS "SesionConsentimiento_citaId_idx" ON "SesionConsentimiento"("citaId");
DO $$ BEGIN
  ALTER TABLE "SesionConsentimiento" ADD CONSTRAINT "SesionConsentimiento_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
`,
  },
];

async function estaAplicada(m: MigracionFallback): Promise<boolean> {
  // 1) ¿Registrada por prisma migrate deploy o por un fallback anterior?
  const fila = await prisma.$queryRaw<{ migration_name: string }[]>`
    SELECT "migration_name" FROM "_prisma_migrations"
    WHERE "migration_name" = ${m.nombre} AND "rolled_back_at" IS NULL LIMIT 1`;
  if (fila.length > 0) return true;

  // 2) ¿Está ya el cambio real en la BD (aplicación manual previa)?
  if (m.indicador.columna) {
    const col = await prisma.$queryRaw<{ existe: bigint }[]>`
      SELECT COUNT(*)::bigint AS existe FROM information_schema.columns
      WHERE table_name = ${m.indicador.tabla} AND column_name = ${m.indicador.columna}`;
    return Number(col[0]?.existe ?? 0) > 0;
  }
  const tabla = await prisma.$queryRaw<{ existe: bigint }[]>`
    SELECT COUNT(*)::bigint AS existe FROM information_schema.tables
    WHERE table_name = ${m.indicador.tabla}`;
  return Number(tabla[0]?.existe ?? 0) > 0;
}

export async function GET(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const estado = await Promise.all(
      MIGRACIONES.map(async (m) => ({
        nombre: m.nombre,
        aplicada: await estaAplicada(m),
      }))
    );
    return NextResponse.json({ ok: true, migraciones: estado });
  } catch (error) {
    console.error('GET /api/admin/migraciones error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo consultar el estado de las migraciones.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const aplicadas: string[] = [];
    const saltadas: string[] = [];

    for (const m of MIGRACIONES) {
      if (await estaAplicada(m)) {
        saltadas.push(m.nombre);
        continue;
      }

      // 1) Aplicar el cambio (SQL idempotente: IF NOT EXISTS / DO blocks).
      await prisma.$executeRawUnsafe(m.sql);

      // 2) Registrarla como la dejaría prisma migrate deploy (mismo checksum).
      await prisma.$executeRawUnsafe(
        `INSERT INTO "_prisma_migrations"
           ("id", "checksum", "finished_at", "applied_steps_count", "migration_name", "logs", "started_at", "rolled_back_at")
         VALUES
           (gen_random_uuid()::text, '${m.checksum}', now(), 1, '${m.nombre}', '', now(), NULL);`
      );

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'MIGRACION_APLICADA',
        entidad: m.indicador.tabla,
        entidadId: null,
        detalle: `Migración ${m.nombre} aplicada desde la app (fallback /api/admin/migraciones).`,
      });

      aplicadas.push(m.nombre);
    }

    return NextResponse.json({ ok: true, aplicadas, saltadas });
  } catch (error) {
    console.error('POST /api/admin/migraciones error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo aplicar alguna de las migraciones.' },
      { status: 500 }
    );
  }
}
