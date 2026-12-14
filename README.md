# Clínica Dental Modular (7 Pilares)

Aplicación web de gestión para clínica dental construida con **Next.js (App Router), TypeScript, Prisma y PostgreSQL**, según la arquitectura de los 7 pilares. Todo el estado clínico (citas, pacientes, historia, presupuestos, cobros, operativa, auditoría) vive en **PostgreSQL**; el navegador ya no guarda datos clínicos en `localStorage`.

## Seguridad (resumen)

- Login con **contraseña verificada en servidor** (hash scrypt por cuenta).
- Sesión en **cookie httpOnly firmada con HMAC-SHA256** (caduca a los 7 días).
- `middleware.ts` protege **todas** las páginas y APIs.
- Cada API valida **rol, sección y clínica** del usuario antes de actuar.
- Auditoría RGPD en la tabla `LogAuditoria` (consultas y cambios sensibles).

## Puesta en marcha en local (desarrollo)

1. Instala dependencias: `npm install`
2. Copia `.env.example` a `.env` y rellena `DATABASE_URL`, `SESSION_SECRET` y `ADMIN_PASSWORD`.
3. Aplica migraciones: `npx prisma migrate deploy`
4. Carga datos iniciales: `npx prisma db seed` (3 clínicas del cliente + cuenta «Gestor General» con la contraseña de `ADMIN_PASSWORD`).
5. Arranca la app: `npm run dev` y abre `http://localhost:3000`
6. Entra con **Gestor General** (o `gestor@clinica.local`) y la contraseña de `ADMIN_PASSWORD`, y crea el resto de cuentas desde **Profesionales**.

## Entorno de pruebas con el cliente (GitHub + Vercel + Neon)

1. Sube el repositorio a GitHub.
2. En **Neon** crea la base de datos y copia su cadena de conexión.
3. En **Vercel** importa el repo y define las variables de entorno:
   - `DATABASE_URL` (cadena de Neon, con `sslmode=require`)
   - `SESSION_SECRET` (`openssl rand -base64 32`)
   - `ADMIN_PASSWORD` (solo la primera vez, para el seed)
4. Aplica las migraciones contra Neon desde tu equipo: `DATABASE_URL="postgresql://...neon..." npx prisma migrate deploy` y después `npx prisma db seed`.
5. Cada push a `main` redespliega automáticamente.

## Servidor propio del cliente (Docker)

```bash
cp .env.example .env     # rellena SESSION_SECRET, POSTGRES_PASSWORD y ADMIN_PASSWORD
docker compose up -d --build
```

Levanta app + PostgreSQL + copias de seguridad diarias (cifrables con `BACKUP_ENC_PASS`). La guía completa está en [DEPLOYMENT.md](./DEPLOYMENT.md).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción (standalone) |
| `npm run start` | Servidor de producción |
| `npm run typecheck` | Tipado TypeScript sin emitir |
| `npm run lint` | ESLint sobre `src/` |
| `npm test` | Tests de humo (vitest) |
| `npm run db:migrate` | Aplica migraciones (`prisma migrate deploy`) |
| `npm run db:seed` | Carga clínicas + gestor inicial |

## Reglas de negocio implementadas

- No se puede agendar en fechas con **CierreEmpresa** (`bloqueaAgenda`) que afecte a la clínica.
- No se puede agendar si el profesional tiene una **AusenciaPersonal APROBADA** en esas fechas.
- Los **solapes** de sillón/gabinete y de profesional se rechazan con el motivo del bloqueo.
- No se crea recordatorio de WhatsApp si el paciente tiene `aceptaWhatsapp=false` o si la fecha cae en un cierre con `pausaWhatsapp=true`. Los recordatorios se generan como enlaces `wa.me` listos para enviar.

## Los 7 pilares

1. **Agenda y WhatsApp:** citas por clínica/sillón/profesional con los 7 estados del modelo (`PROGRAMADA`, `CONFIRMADA_WHATSAPP`, `EN_SALA_ESPERA`, `EN_GABINETE`, `COMPLETADA`, `CANCELADA`, `NO_PRESENTADO`), recordatorios y bloqueos por cierres/ausencias.
2. **Historia clínica y Tetoque:** odontograma por pieza y cara con histórico, notas clínicas firmadas por la cuenta que las escribe y controles Tetoque con cita de revisión automática.
3. **Presupuestos:** por fases y piezas, con estados (`BORRADOR`…`RECHAZADO`) y totales calculados en servidor.
4. **Cobros:** anticipos y pagos parciales con saldo pendiente por presupuesto.
5. **Laboratorio y stock:** trabajos protésicos y stock con alerta de mínimo.
6. **Seguridad y RGPD:** roles (GESTOR/PROFESIONAL con 5 roles internos), permisos por sección y clínica, y auditoría completa en servidor.
7. **RRHH y cierres:** ausencias del personal que bloquean la agenda y cierres de empresa por clínica o globales.
