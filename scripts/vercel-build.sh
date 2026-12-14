#!/bin/sh
# ============================================================
# Build de Vercel — Clínica Murillo Dental
#
# 1. prisma generate (cliente TypeScript).
# 2. SOLO en despliegues de producción (VERCEL_ENV=production):
#    aplica las migraciones pendientes con `prisma migrate deploy`.
#    Neon recomienda migrar por la conexión DIRECTA: se deriva de la
#    DATABASE_URL (pooled) quitando «-pooler» del host; si la conexión
#    directa no funcionara, reintenta con la URL pooled tal cual.
#    Las migraciones son aditivas e idempotentes (tabla _prisma_migrations).
#    En preview NO se migra: la BD de preview es la misma de producción.
# 3. next build.
# ============================================================
set -e

echo "[build] prisma generate..."
prisma generate

if [ "$VERCEL_ENV" = "production" ]; then
  DIRECTA="$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\./\./')"
  echo "[build] Aplicando migraciones (conexión directa de Neon)..."
  if DATABASE_URL="$DIRECTA" prisma migrate deploy; then
    echo "[build] Migraciones aplicadas vía conexión directa."
  else
    echo "[build] Conexión directa falló; reintentando con la URL pooled..."
    prisma migrate deploy
    echo "[build] Migraciones aplicadas vía pooler."
  fi
else
  echo "[build] VERCEL_ENV=$VERCEL_ENV: se saltan las migraciones (solo producción)."
fi

echo "[build] next build..."
next build
