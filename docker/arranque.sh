#!/bin/sh
# ============================================================
# Arranque del contenedor de la clínica:
#   1. Espera a que PostgreSQL acepte conexiones.
#   2. Aplica las migraciones pendientes (prisma migrate deploy).
#   3. Si no existe ningún usuario, ejecuta el seed con ADMIN_PASSWORD.
#   4. Levanta el servidor Next.js standalone.
# ============================================================
set -e

if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: falta DATABASE_URL." >&2
  exit 1
fi
if [ -z "$SESSION_SECRET" ]; then
  echo "ERROR: falta SESSION_SECRET. Genera uno con: openssl rand -base64 32" >&2
  exit 1
fi

echo "[arranque] Esperando a PostgreSQL..."
intentos=0
until npx prisma migrate status >/dev/null 2>&1; do
  intentos=$((intentos + 1))
  if [ "$intentos" -ge 30 ]; then
    echo "[arranque] PostgreSQL no responde tras 30 intentos." >&2
    exit 1
  fi
  sleep 2
done

echo "[arranque] Aplicando migraciones..."
npx prisma migrate deploy

usuarios=$(node -e "
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
prisma.usuario.count().then(async (n) => { console.log(n); await prisma.\$disconnect(); }).catch(() => { console.log(-1); process.exit(0); });
")

if [ "$usuarios" = "0" ]; then
  if [ -n "$ADMIN_PASSWORD" ]; then
    echo "[arranque] Base de datos vacía: cargando clínicas y cuenta gestor inicial..."
    npx prisma db seed
    echo "[arranque] Seed completado. Entra como «Gestor General» con la contraseña ADMIN_PASSWORD y cámbiala."
  else
    echo "[arranque] Aviso: la base de datos está vacía y no se definió ADMIN_PASSWORD; no se ejecutó el seed." >&2
  fi
fi

echo "[arranque] Levantando la aplicación en el puerto 3000..."
exec node server.js
