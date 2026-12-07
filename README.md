# Clínica Dental Modular (7 Pilares)

Aplicación web modular para clínica dental construida con **Next.js (App Router), TypeScript, Prisma y PostgreSQL**, preparada para operar en entorno local y migrar progresivamente desde el sistema local anterior (`legacyId`).

## Puesta en marcha en local
1. Instala dependencias: `npm install`
2. Configura `DATABASE_URL` en `.env` apuntando a tu PostgreSQL local.
3. Aplica migraciones: `npx prisma migrate dev --name init_clinica_7_pilares`
4. Carga datos ficticios: `npx prisma db seed`
5. Arranca la app: `npm run dev` y abre `/agenda`.
