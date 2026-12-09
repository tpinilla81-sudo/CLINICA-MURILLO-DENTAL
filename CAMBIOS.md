# CAMBIOS — Reparación completa de la arquitectura (diciembre 2026)

Reparación ejecutada sobre `main` con estos objetivos: adoptar el modelo de los **7 pilares en español** como único modelo de datos, mover la seguridad y los datos al **servidor** (PostgreSQL + sesiones firmadas), respetar la **UI existente** que el cliente ya prueba, y dejar la app **portable** (GitHub+Vercel+Neon ahora → servidor propio del cliente después).

---

## 1. Modelo de datos unificado (el problema más grave)

**Antes:** `schema.prisma` definía 9 modelos en inglés (`StaffMember`, `Patient`, `Appointment`, `Budget`, `Invoice`…) mientras la única migración creaba las 21 tablas en español de los 7 pilares (`Usuario`, `Paciente`, `Sillon`, `Cita`, `CierreEmpresa`, `AusenciaPersonal`, `LogAuditoria`…). El cliente Prisma generado no coincidía con la base de datos real: el seed fallaría y las consultas Inglés golpeaban tablas inexistentes.

**Ahora:**
- `prisma/schema.prisma` reescrito en **español, fiel a la migración original** (las 21 tablas con sus enums exactos: `EstadoCita` con 7 valores, `TipoTetoque`, `EstadoPresupuesto`, `MedioPago` con BIZUM, etc.).
- **Migración incremental `20261209120000_multiclinica_auth`** (100% aditiva, la original queda intacta) que añade lo que el modelo echaba en falta para soportar lo que la app ya hacía en el navegador:
  - Tabla **`Clinica`** (la app es multiclínica: Zaragoza-Madrid, Cortes-Navarra, Zaragoza-Cadena).
  - `Usuario.passwordHash` (scrypt), `clinicasPermitidas`, `seccionesPermitidas`, `especialidad`, `colorAgenda`.
  - `clinicaId` en `Sillon`, `Cita`, `Paciente`, `CierreEmpresa`, `ItemStock`, `TrabajoLaboratorio`.
  - `Paciente.medicacion` (campo del formulario del Pilar 02).
  - Valor de enum `TipoTetoque.SIN_MOLESTIAS` (estado «sin molestias» del formulario).
  - Índices de soporte para agenda, historia clínica y auditoría.
- **Verificado con PostgreSQL real:** las dos migraciones se aplican limpio y `prisma migrate diff` (BD resultante vs schema) devuelve **migración vacía** — cero desviación.

## 2. Autenticación real (antes era decorativa)

**Antes:** 3 logins duplicados; el real (`/`) guardaba una sesión en `localStorage` editable (cualquiera se auto-otorgaba GESTOR); `/acceso` entraba **sin contraseña** y con «usuario libre»; `POST /api/auth/login` no verificaba contraseña y creaba sesión de GESTOR para cualquier nombre desconocido; había **3 secrets fallback distintos** en el código y una sopa de cookies (`murillo_sesion` / `murillo_session`) que se firmaban/leían incoherentemente; `exp` se ignoraba; el logout dejaba viva la segunda cookie.

**Ahora:**
- Un único login (`/`) que verifica la contraseña contra `Usuario.passwordHash` con **scrypt** (`seguridadPassword.ts`, que ya existía y por fin se usa para verificar).
- Sesión = **cookie `clinica_session` httpOnly firmada HMAC-SHA256 con exp de 7 días**, un solo módulo de firma (`firmaSesion.ts`); `sesion.ts` duplicado eliminado.
- **`SESSION_SECRET` obligatorio en producción** (sin fallback): si falta, la app no emite ni valida tokens. Generación documentada (`openssl rand -base64 32`).
- `/acceso` redirige a `/` (el login alternativo sin contraseña desaparece).
- El login mantiene el **listado de cuentas** de la UI original (cada miembro pulsa la suya), ahora alimentado por PostgreSQL vía `GET /api/auth/cuentas` (público y filtrado: solo nombre y si tiene contraseña; nunca email, rol ni ids).
- El identificador es **solo el nombre de usuario** (sin distinción de mayúsculas); el email ya no se acepta en el login.
- Las cuentas pueden crearse **sin contraseña** («Contraseña inicial (opcional)» en Profesionales): aparecen en el listado del login con la etiqueta «sin contraseña» y no pueden entrar hasta que el gestor se la asigne desde Editar; el login responde entonces con un mensaje claro. *(Ajuste pedido por el cliente, 10-dic-2026.)*
- Login correcto/incorrecto queda en auditoría; mensajes de error genéricos (no revelan si el usuario existe).

## 3. Autorización real por endpoint (antes nunca denegaba)

**Antes:** `autorizarPeticionApi()` hacía `const sesion = (await leerSesionServidor(req)) || SESION_POR_DEFECTO` — sin sesión te convertía en GESTOR y **jamás devolvía `ok: false`**. `PATCH /api/citas` y `PATCH /api/citas/[id]/estado` no comprobaban nada; `POST /api/cobros`, `POST /api/presupuestos` y `POST /api/operativa` creaban datos reales sin verificar quién llamaba. No existía `middleware.ts`.

**Ahora:**
- `autorizacionApi.ts` reescrito: sin sesión válida → **401**; rol insuficiente → **403**; sección no habilitada → **403**; clínica no permitida para PROFESIONAL → **403**. Aplicado a **todas** las rutas.
- **`src/middleware.ts`** nuevo: verifica la firma HMAC de la cookie (con Web Crypto) en cada request; páginas sin sesión → redirect al login; `/api/*` sin sesión → 401; un usuario con sesión activa que visita `/` va directo a su panel.
- La guardia visual (`GuardiaPermisos`) se mantiene para la experiencia, pero consume la sesión del servidor; se corrige el bug por el que un GESTOR solo podía entrar en «clinicas».
- `AuthGuard` ya no fabrica sesiones por defecto.

## 4. Datos clínicos fuera del navegador (RGPD)

**Antes:** clínicas, cuentas con sus permisos, pacientes, citas, odontograma, notas clínicas, tetoques, configuración de WhatsApp y auditoría vivían en `localStorage` (168 referencias); las citas de la API estaban en un **array en memoria** que se perdía al reiniciar.

**Ahora:**
- Nuevas APIs con persistencia real: `/api/clinicas`, `/api/usuarios`, `/api/pacientes`, `/api/pacientes/[id]/clinica` (odontograma/notas/tetoque), `/api/citas`, `/api/citas/[id]/estado`, `/api/presupuestos`, `/api/cobros`, `/api/operativa`, `/api/auth/{login,sesion,logout}`.
- Los dos stubs de la ficha (`consultarFichaPacienteEnDb` que devolvía `null` y `persistirAccionClinicaEnDb` que fingía éxito) son ahora consultas/escrituras reales.
- El odontograma se persiste como **histórico** (`RegistroOdontograma` por pieza y cara) y se reconstruye al vuelo para la UI (mismo componente `OdontogramaFDI`, sin cambios visuales).
- El control Tetoque puede crear automáticamente la **cita de revisión** (`esRevisionTetoque`) en la fecha indicada, como pide el documento de los 7 pilares.
- Las notas clínicas quedan firmadas por la cuenta que las escribe (el campo «profesional» ya no es texto libre).
- `datosClinica.ts` y el resto de capas de localStorage se eliminan por completo. El único uso residual de `localStorage` es la preferencia de «clínica activa» (sin valor de seguridad).

## 5. Reglas de negocio de AGENTS.md (antes eran un stub)

`calendar-guard.ts` tenía `estaWhatsappPausadoPorCierre()` devolviendo `false` siempre y usaba el modelo inglés. Se sustituye por **`reglasNegocio.ts`** (puro e inyectable, testeable) + aplicación real en `/api/citas`:

1. **CierreEmpresa con `bloqueaAgenda`** (global o de la clínica) → la cita se rechaza con el motivo (`«Vacaciones de verano» bloquea la agenda en esas fechas`).
2. **AusenciaPersonal APROBADA** del profesional → cita rechazada.
3. **Solapes**: sillón/gabinete y profesional no pueden tener dos citas vivas solapadas (se liberan `CANCELADA` y `NO_PRESENTADO`).
4. **WhatsApp**: no se crea recordatorio si `aceptaWhatsapp=false` o si la fecha cae en un cierre con `pausaWhatsapp=true`. El recordatorio se materializa como fila `RecordatorioWhatsApp` PENDIENTE y como **enlace `wa.me`** listo en la agenda (elección: wa.me ahora, API oficial de Meta cuando la clínica tenga cuenta Business).

Todo verificado por tests unitarios (rango por día natural, solapes en tramos contiguos) y por la prueba E2E.

## 6. Auditoría en servidor (Pilar 06)

**Antes:** la "auditoría" se registraba en `localStorage` del visitante (editable/borrable, máx. 500 eventos). **Ahora:** `auditoria.ts` escribe cada acción sensible en la tabla `LogAuditoria`: LOGIN_OK/LOGIN_ERROR, citas, pacientes, odontograma, notas, tetoques, presupuestos, cobros, cierres, ausencias, stock, laboratorio, usuarios y clínicas. La página `/operativa` la muestra tal cual (su tabla de logs ya estaba construida para esto).

## 7. Contratos de API/UI arreglados

- `/presupuestos` leía `data.presupuestos` cuando la API respondía `{ ok, data }` (tabla siempre vacía) y los estados eran del enum inglés. La API ahora responde `{ ok, presupuestos }` con `EstadoPresupuesto` español y el **resumen financiero** (total/cobrado/saldo) por presupuesto. Además el desplegable de pacientes ya no se deriva de los presupuestos existentes (bucle imposible): sale de `/api/pacientes`.
- `/operativa` enviaba `tipoAccion: CIERRE_EMPRESA` y `STOCK` que la API ni reconocía (se perdían). La API ahora los implementa de verdad (más `AUSENCIA`, `AUSENCIA_ESTADO` y `LABORATORIO`).
- La agenda pasa de visor de localStorage a visor + **formulario de «Nueva cita»** (imprescindible para poder probar el Pilar 01), con los 7 estados del modelo y el cambio de estado verificado en servidor.

## 8. Limpieza (purga acordada)

- **~4.400 líneas de componentes muertos** eliminadas: `PanelGestor` (1.401), `EspacioPilar2Agenda` (876), `ConfiguracionWhatsappCitas` (564), `ProfesionalesManager`, `VisorAuditoriaGestor`, `InicioProfesional`, `ListaProfesionales`, `SidebarGestor`, `LoginPortal`, `ClinicasManager`, `EntradaClinica`. Quedan en el historial de git.
- **scripts/ purgado**: los 5 generadores de `src/app/agenda/page.tsx` con template strings, `gen-agenda.js`, `part1.json` (fragmento corrupto) y `generar-hashes.mjs` (contraseña en el repo). Se conserva `scripts/migracion/legacy-mapper.ts` (útil para la migración XPO).
- Libs duplicadas/muertas eliminadas: `db.ts` (pool crudo para una tabla inexistente), `sesion.ts`, `hashPassword.ts` (gemelo), `profesionalesClinica.ts` (12 hashes `'REEMPLAZAR_POR_HASH_REAL'`), `whatsapp-engine.ts`, `auditoriaSeguridad.ts`, `seguridadAlmacenamiento.ts`, `accesoClinica.ts`, `datosClinica.ts`, y los servicios ingleses `citas-service`, `finanzas-service`, `operativa-service`, `clinica-service`, `calendar-guard`, `recordatoriosWhatsapp`.
- La ruta fantasma `/api/profesionales` (SQL crudo contra una tabla `usuarios` que no existía) se sustituye por `/api/usuarios` vía Prisma; la página `/profesionales` usa la sección real del gestor y `GestionProfesionalesBD` desaparece.
- Doble cliente de BD unificado en `prisma.ts` (Prisma 7 + adapter-pg).
- `public/logo-clinica.svg.` → renombrado a `logo-clinica.svg` (tenía un punto final).
- **TypeScript 7.0.2 → ^6.0.3**: la versión anterior era incompatible con todo el ecosistema de ESLint (peers `<6.1`) y provocaba fallos de instalación.

## 9. Higiene y calidad (elección «Zip + tests + CI»)

- **31 tests vitest** en verde: firma/verificación de tokens (manipulación, secreto equivocado, exp), contraseñas scrypt, autorización (401/403 por rol/sección/clínica) y las reglas de negocio (cierre bloquea, ausencia aprobada, solapes, contiguos permitidos, WhatsApp pausado, wa.me con prefijo +34).
- **ESLint 9 flat + typescript-eslint + react-hooks**: `npm run lint` sale limpio.
- **`npm run typecheck`**: `tsc --noEmit` limpio.
- **GitHub Actions** (`.github/workflows/ci.yml`): typecheck + lint + tests + build en cada push/PR.
- Seed nuevo (`prisma/seed.ts`): 3 clínicas reales con sus gabinetes + cuenta «Gestor General» (contraseña por `ADMIN_PASSWORD`, hash scrypt) + **sin datos personales hardcodeados** (fuera los DNI y cuentas demo del código).

## 10. Despliegue (elección «Docker ya»)

- `next.config.ts` con `output: 'standalone'`.
- `Dockerfile` multi-stage + `docker/arranque.sh`: espera la BD, aplica migraciones, siembra el gestor si la BD está vacía y levanta el servidor.
- `docker-compose.yml`: **app + PostgreSQL 17 + copias de seguridad diarias** (retención 30 días, cifrables con `BACKUP_ENC_PASS` vía openssl AES-256).
- `DEPLOYMENT.md`: guía completa de la fase Vercel/Neon y del salto al servidor del cliente (incluido el volcado Neon → servidor propio y la lista de comprobación del primer arranque).
- `.env.example` con todas las variables y cómo generarlas.
- La app no tiene **ninguna dependencia de Vercel**: mismas variables de entorno en ambas fases.

## 11. Verificación final (PostgreSQL real + build de producción)

- Ambas migraciones aplicadas sobre PostgreSQL 19 real; `prisma migrate diff` → **vacío** (schema ≡ migraciones).
- `next build` de producción: 24 rutas + middleware, sin errores.
- **Prueba E2E (33/33 en verde)** contra el servidor de producción real: login válido/inválido, 401 de APIs sin sesión, redirect de páginas, 3 clínicas del seed, alta de paciente con nº de historia, cita con recordatorio WhatsApp, solape de sillón rechazado, cierre de empresa bloqueando la cita con su motivo, odontograma por pieza y por cara con reconstrucción, nota clínica firmada, tetoque con cita de revisión, presupuesto con resumen, cobro restando saldo, cambio de estado, stock, auditoría con todas las acciones, alta de profesional + login de ella + 403 en sección no permitida.

## Cambios de versión

| Paquete | Antes | Ahora | Motivo |
| --- | --- | --- | --- |
| typescript | 7.0.2 | ^6.0.3 | TS 7 rompía peers de ESLint/TS-eslint (no existían versiones compatibles) |
| dotenv | — | ^16.4.5 | `prisma.config.ts` ya lo usaba sin declararlo |
| eslint + config | — | ^9 flat + typescript-eslint + react-hooks | Antes no había lint |
| vitest / tsx | — | ^3.0 / ^4.19 | Suite de tests y ejecución del seed |
| @types/node | — | ^22 | Tipado del toolchain |

## Decisiones de producto aplicadas (acordadas)

1. Modelo español de los 7 pilares como definitivo (extensión mínima `Clinica` + auth, sin la cual la app no podía ser multiclínica ni con contraseñas).
2. Reparación completa en una sola entrega.
3. Solo «Gestor General» en el seed; el resto de cuentas desde la app.
4. Purga del código muerto (queda en historial de git).
5. Docker ya preparado (Vercel/Neon sigue funcionando igual).
6. WhatsApp por `wa.me` respetando `aceptaWhatsapp` y `pausaWhatsapp`, con la tabla lista para la API oficial de Meta.
7. Entrega como ZIP con ESLint, typecheck, tests y GitHub Actions (el push a GitHub lo haces tú).
8. UI intacta: mismas pantallas y estética; solo se corrigieron bugs visibles (tabla de presupuestos vacía, desplegable de pacientes bloqueado) y se añadió el formulario de nueva cita imprescindible.

## Qué queda fuera de esta entrega (propuestas siguientes)

- UI de gestión de **ausencias y contratos/horarios/fichaje** (las reglas y la API ya funcionan; falta la pantalla del Pilar 07).
- Integración con la **API oficial de WhatsApp Cloud** (Meta) cuando la clínica tenga la cuenta Business.
- Subida de archivos de **pruebas diagnósticas** (radiografías/CBCT) — la tabla `PruebaClinica` ya existe; falta el almacenamiento de ficheros (disco local del servidor del cliente).
- Módulo de **lista de espera** del Pilar 01 (no existía en la UI actual).
