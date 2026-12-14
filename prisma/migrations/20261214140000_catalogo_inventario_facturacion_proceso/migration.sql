-- ============================================================
-- CATÁLOGO + INVENTARIO + FACTURACIÓN + PROCESO (2026-12-14)
-- Nuevos módulos alimentados por el catálogo de prestaciones.
-- ============================================================

-- CATÁLOGO DE PRESTACIONES ------------------------------------
CREATE TABLE "PrestacionCatalogo" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "descripcion" TEXT,
    "precio" DECIMAL(10,2) NOT NULL,
    "costeMateriales" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "duracionMinutos" INTEGER NOT NULL DEFAULT 30,
    "sesionesEstimadas" INTEGER NOT NULL DEFAULT 1,
    "requiereLab" BOOLEAN NOT NULL DEFAULT false,
    "materiales" JSONB,
    "notasInternas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrestacionCatalogo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PrestacionCatalogo_codigo_key" ON "PrestacionCatalogo"("codigo");
CREATE INDEX "PrestacionCatalogo_categoria_idx" ON "PrestacionCatalogo"("categoria");
CREATE INDEX "PrestacionCatalogo_activo_idx" ON "PrestacionCatalogo"("activo");

-- INVENTARIO: nuevas columnas + movimientos -------------------
ALTER TABLE "ItemStock" ADD COLUMN "unidad" TEXT NOT NULL DEFAULT 'ud';
ALTER TABLE "ItemStock" ADD COLUMN "precioUnitario" DECIMAL(10,2);
ALTER TABLE "ItemStock" ADD COLUMN "proveedor" TEXT;

CREATE TABLE "MovimientoStock" (
    "id" TEXT NOT NULL,
    "itemStockId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT,
    "usuarioId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoStock_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MovimientoStock_itemStockId_createdAt_idx" ON "MovimientoStock"("itemStockId", "createdAt");

ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_itemStockId_fkey" FOREIGN KEY ("itemStockId") REFERENCES "ItemStock"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- FACTURACIÓN --------------------------------------------------
CREATE TABLE "Factura" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "presupuestoId" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "baseImponible" DECIMAL(10,2) NOT NULL,
    "ivaPorcentaje" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL,
    "fechaEmision" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaCobro" TIMESTAMP(3),
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Factura_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Factura_numero_key" ON "Factura"("numero");
CREATE INDEX "Factura_pacienteId_fechaEmision_idx" ON "Factura"("pacienteId", "fechaEmision");
CREATE INDEX "Factura_estado_idx" ON "Factura"("estado");

CREATE TABLE "LineaFactura" (
    "id" TEXT NOT NULL,
    "facturaId" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "prestacionCodigo" TEXT,

    CONSTRAINT "LineaFactura_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LineaFactura_facturaId_idx" ON "LineaFactura"("facturaId");

ALTER TABLE "Factura" ADD CONSTRAINT "Factura_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "Presupuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LineaFactura" ADD CONSTRAINT "LineaFactura_facturaId_fkey" FOREIGN KEY ("facturaId") REFERENCES "Factura"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PROCESO DE TRATAMIENTO ----------------------------------------
CREATE TABLE "ProcesoTratamiento" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "presupuestoId" TEXT,
    "titulo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "profesionalId" TEXT,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcesoTratamiento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcesoTratamiento_codigo_key" ON "ProcesoTratamiento"("codigo");
CREATE INDEX "ProcesoTratamiento_pacienteId_estado_idx" ON "ProcesoTratamiento"("pacienteId", "estado");

CREATE TABLE "ItemProceso" (
    "id" TEXT NOT NULL,
    "procesoId" TEXT NOT NULL,
    "prestacionCatalogoId" TEXT,
    "prestacionNombre" TEXT NOT NULL,
    "prestacionCodigo" TEXT,
    "piezaDental" INTEGER,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 1,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "fechaRealizacion" TIMESTAMP(3),
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemProceso_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ItemProceso_procesoId_orden_idx" ON "ItemProceso"("procesoId", "orden");

ALTER TABLE "ProcesoTratamiento" ADD CONSTRAINT "ProcesoTratamiento_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProcesoTratamiento" ADD CONSTRAINT "ProcesoTratamiento_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "Presupuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProcesoTratamiento" ADD CONSTRAINT "ProcesoTratamiento_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ItemProceso" ADD CONSTRAINT "ItemProceso_procesoId_fkey" FOREIGN KEY ("procesoId") REFERENCES "ProcesoTratamiento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ItemProceso" ADD CONSTRAINT "ItemProceso_prestacionCatalogoId_fkey" FOREIGN KEY ("prestacionCatalogoId") REFERENCES "PrestacionCatalogo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
