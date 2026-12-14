# Guía de despliegue — Clínica Murillo Dental

Esta app está diseñada para funcionar **sin ataduras a Vercel**: todo va por variables de entorno. La misma base de código sirve para las dos fases del proyecto.

---

## Fase 1 · Entorno de pruebas con el cliente (GitHub + Vercel + Neon)

Es el entorno para ir configurando, construyendo y probando con el cliente mientras se afina la app.

### 1. Base de datos (Neon)

1. Crea un proyecto en Neon (región `eu-central-1`, Frankfurt, recomendada para España).
2. Copia la cadena de conexión del tipo:
   `postgresql://usuario:password@ep-xxx.eu-central-1.aws.neon.tech/clinica?sslmode=require`

### 2. Aplicación (Vercel)

1. Importa el repositorio de GitHub en Vercel (framework **Next.js**, se detecta solo).
2. Variables de entorno en Vercel (Production y Preview):

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | Cadena de Neon (con `sslmode=require`) |
| `SESSION_SECRET` | Un secreto largo aleatorio: `openssl rand -base64 32` |
| `ADMIN_PASSWORD` | Contraseña inicial del gestor (solo necesaria la primera vez para el seed) |
| `TZ` | `Europe/Madrid` |
| `CRON_SECRET` | Secreto aleatorio (`openssl rand -base64 32`). Vercel lo inyecta automáticamente en la cabecera `Authorization: Bearer …` cuando ejecuta el cron diario de recordatorios (`vercel.json` → `/api/cron/recordatorios`). También se acepta como `?clave=…` |
| `WHATSAPP_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID` | **Opcionales.** Credenciales de la API oficial de WhatsApp Cloud (cuenta Business de Meta). Con ellas los recordatorios de cita se envían solos cada mañana; sin ellas el cron los deja preparados en cola y recepción los manda con un clic (enlace `wa.me`) |

### 3. Migraciones y datos iniciales (una sola vez, desde tu equipo)

```bash
export DATABASE_URL="postgresql://...neon.tech/clinica?sslmode=require"
export ADMIN_PASSWORD="contraseña-inicial-del-gestor"
npx prisma migrate deploy   # crea las 21 tablas + la extensión multiclínica
npx prisma db seed          # crea las 3 clínicas y la cuenta «Gestor General»
```

> El seed es **idempotente**: puedes relanzarlo sin miedo. Las cuentas del resto del equipo se crean desde la app (`/gestor?tab=profesionales`).

> **Migraciones automáticas en Vercel:** el proyecto tiene configurado como *build command*
> `bash scripts/vercel-build.sh`. En cada despliegue de **producción** ejecuta `prisma migrate deploy`
> antes de compilar, usando la conexión **directa** de Neon (derivada de la `DATABASE_URL` pooled
> quitando `-pooler` del host, con reintento vía pooler). Los despliegues de *preview* no migran.
> Con esto ya no hace falta aplicar las migraciones a mano: cada push a `main` deja la BD al día.

### 4. Traspaso de datos del prototipo (opcional)

Los datos de la demo anterior estaban en el navegador (`localStorage` de cada usuario), por lo que **no hay nada que migrar de servidor**: se repone lo necesario a mano durante las pruebas (pacientes, citas, presupuestos) o se pega desde la ficha que cada cual tuviera.

---

## Fase 2 · Servidor propio del cliente (Docker)

Requisitos: un equipo Linux con Docker y Docker Compose (puede ser intranet), 2 GB de RAM como mínimo.

### 1. Preparar el servidor

```bash
git clone https://github.com/tpinilla81-sudo/CLINICA-MURILLO-DENTAL.git
cd CLINICA-MURILLO-DENTAL
cp .env.example .env
```

Edita `.env`:

| Variable | Valor |
| --- | --- |
| `SESSION_SECRET` | **Obligatorio.** `openssl rand -base64 32` |
| `POSTGRES_PASSWORD` | **Obligatorio.** Contraseña de la base de datos local |
| `ADMIN_PASSWORD` | Contraseña inicial del gestor (solo se usa si la BD está vacía) |
| `BACKUP_ENC_PASS` | Opcional. Si la defines, las copias se guardan cifradas (AES-256) |
| `COOKIE_HTTP_LOCAL` | Déjalo vacío si sirves la app con HTTPS (recomendado). Pon `1` solo si la sirves en intranet sin TLS |

### 2. Levantar

```bash
docker compose up -d --build
```

Esto arranca:

- **db** — PostgreSQL 17 con volumen persistente (`pgdata`).
- **app** — la aplicación en el puerto **3000**. Al arrancar: espera la BD, aplica migraciones, siembra la cuenta gestor si la BD está vacía y levanta Next.js.
- **backups** — un `pg_dump` comprimido cada 24 h en `./backups`, con retención de 30 días (cifrado si `BACKUP_ENC_PASS` está definido).

Comprobaciones:

```bash
docker compose ps                 # los tres servicios deben estar Up/healthy
docker compose logs -f app        # ver el arranque y el seed
curl -I http://localhost:3000     # HTTP 200
```

### 3. HTTPS (recomendado, datos clínicos RGPD)

Coloca un proxy inverso con TLS delante del puerto 3000. Ejemplo con Caddy (auto-HTTPS con Let's Encrypt):

```
clinica.tudominio.es {
    reverse_proxy 127.0.0.1:3000
}
```

O en una intranet sin dominio, un certificado propio con nginx. Con HTTPS, la cookie de sesión ya viaja marcada como segura (no uses `COOKIE_HTTP_LOCAL`).

### 4. Copias de seguridad

- Automáticas: el servicio `backups` deja `./backups/clinica-AAAA-MM-DD-HHMM.sql.gz` (`.enc` si hay contraseña de cifrado).
- Restaurar una copia:

```bash
gunzip -c backups/clinica-2026-12-09-1200.sql.gz | \
  docker compose exec -T db psql -U clinica clinica
# (si está cifrada: openssl enc -d -aes-256-cbc -pbkdf2 -pass file:./clave -in fichero.enc | gunzip | ...)
```

- **Prueba la restauración al menos una vez** (pilar 06: «copias cifradas y comprobación de restauración»).
- Guarda una copia fuera del servidor (NAS, disco externo) semanalmente.

### 5. Actualizar la app en el servidor del cliente

```bash
git pull
docker compose up -d --build      # recompila y aplica migraciones al arrancar
```

### 6. Traspaso de datos de Neon al servidor propio

Cuando la fase de pruebas haya acumulado datos reales en Neon:

```bash
# Desde el servidor del cliente, con la app parada para evitar escrituras:
docker compose stop app
pg_dump "postgresql://...neon.tech/clinica?sslmode=require" | \
  docker compose exec -T db psql -U clinica clinica
docker compose start app
```

### 7. Primer arranque: lista de comprobación

1. Entrar con **Gestor General** y la contraseña de `ADMIN_PASSWORD`.
2. Cambiar esa contraseña desde `/gestor?tab=profesionales`.
3. Crear las cuentas reales del equipo con sus contraseñas y permisos (clínicas + secciones).
4. Verificar que la agenda bloquea un día de cierre (crear un cierre en `/operativa` y probar).
5. Programar la comprobación mensual de copias (restaurar una en un entorno de prueba).
