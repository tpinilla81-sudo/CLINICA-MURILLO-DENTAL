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

---

## 12. Multiclínica de pacientes, odontograma FDI y traspaso presupuesto → agenda (10-dic-2026, tarde)

Acordado con el cliente en la conversación: *«los pacientes pueden ir a cualquier clínica pero seguramente tendrán una principal»*, *«me gusta más este odontograma»* (gráfico de notación FDI con cuadrantes C1-C4 y dentición temporal C5-C8) y el flujo operativo **[Cliente/Paciente] → [Presupuesto] → [Traspasado/Orden] → [AGENDA PLANIFICADA] → [Facturación]** alimentado por calendario/festivos, materiales y recursos.

### 12.1 Paciente con clínica principal pero atendible en cualquier clínica
- **Semántica:** `Paciente.clinicaId` pasa a interpretarse (y rotularse en la UI) como **clínica principal** — asignación administrativa, no una jaula. Las citas siguen llevando su propia clínica, así que el paciente puede ser atendido en cualquiera.
- **Padrón (`GET /api/pacientes`):** un profesional ve ahora a los pacientes cuya clínica principal es una de las suyas **y también a todos los que tienen alguna cita en sus clínicas** (`OR clinica principal / atendido`). La respuesta añade `clinicaPrincipalId` y `clinicasVisitadas` (derivadas de sus citas). Filtro opcional `?clinicaId=…&ambito=principal|atendidos|todos`.
- **Ficha clínica (`GET /api/pacientes/[id]/clinica`):** acceso relajado con la misma regla — antes un profesional recibía 403 por la clínica principal aunque el paciente tuviera cita con él; ahora puede abrir la ficha si el paciente **ha sido atendido en una de sus clínicas**. La ficha expone `clinicasVisitadas`.
- **Cambio de clínica principal (`PATCH /api/pacientes/[id]/clinica`)** con `{ clinicaPrincipalId }`: la verifica activa, exige permiso sobre la clínica destino (solo gestor puede vaciarla) y lo registra en auditoría como `PACIENTE_CLINICA_PRINCIPAL`.
- **UI (Sección Pacientes):** el alta pide **«Clínica principal»** con desplegable (por defecto la activa); cada paciente del padrón luce etiquetas **«Principal: …»** y **«Atendido en: …»**; el expediente muestra la clínica principal con desplegable de cambio (perfil gestor) y las clínicas donde ha sido atendido; el filtro de lista pasa a **«Solo clínica principal = activa»**.

### 12.2 Odontograma FDI rediseñado (estilo de la lámina anatómica elegida por el cliente)
- **Piezas dibujadas anatómicamente** (corona + raíz) al estilo de la lámina dental de referencia: incisivos rectangulares de borde plano, caninos de cúspide única, premolares bicúspides y molares anchos multirradiculares. La dentición temporal reutiliza las siluetas reducidas (sin premolares).
- **Disposición en abanico** siguiendo la arcada: incisivos verticales y molares casi horizontales, con las raíces convergiendo hacia el centro del maxilar, como en el gráfico elegido.
- **Encía rosada con degradado** (radial #F2A0A2 → #FBD5D3) rellenando el interior de cada arcada, con una banda al bies que "asienta" los cuellos; el borde de la encía sigue exactamente la misma elipse sobre la que se apoyan las piezas.
- **Números FDI fuera de la arcada**, en horizontal y coloreados por cuadrante (como en la lámina): C1 naranja (18-11), C2 azul (21-28), C3 verde (31-38), C4 azul oscuro (41-48); temporal C5-C8 con la misma familia.
- **Rótulos «Cuadrante N» sobre la encía**, etiquetas verticales teal **maxilar superior / maxilar inferior**, línea media y horizontal entre arcadas, DERECHA/IZQUIERDA del paciente y fondo de lámina gris claro.
- Conmutador **PERMANENTE / TEMPORAL**: la dentición temporal añade los cuadrantes C5-C8 (55-51, 61-65, 71-75, 81-85); los hallazgos se guardan con el número FDI (51-85) en la misma tabla `RegistroOdontograma`.
- Se conserva toda la interactividad anterior: herramientas (sano/caries/obturación/corona/implante/endodoncia/ausente), clic por pieza (PIEZA_COMPLETA, raíz y cuerpo de la corona) y por cara (V/L/M/D sobre bandas recortadas a la silueta de la corona), sincronía con Tetoque y persistencia append-only. Los estados generales tienen lectura visual: corona (contorno azul), implante (tornillo sobre la raíz), endodoncia (conducto rojo), ausente (X y atenuado).
- Verificado con navegador real (permanente y temporal, clic real sobre cara V con persistencia) y revisión visual automatizada: números legibles y sin solapes, extremos dentro del panel.

### 12.3 Traspaso presupuesto → agenda planificada (el eslabón que faltaba del flujo)
- **Migración `20261210170000_traspaso_presupuesto_agenda`** (aditiva): `Cita.presupuestoId` y `Cita.lineaPresupuestoId` (FKs a Presupuesto/LineaPresupuesto, SET NULL) + `LineaPresupuesto.traspasadoAt` (null = pendiente de planificar) + índice.
- **`POST /api/presupuestos/[id]/traspasar`:** de un presupuesto ACEPTADO (o EN_CURSO con líneas pendientes) crea **una cita PROGRAMADA por línea pendiente** vinculada a su línea y presupuesto (motivo `PRES-2026-XXXX · concepto (pieza N) · Fase F`), marca las líneas como traspasadas (orden emitida) y pasa el presupuesto a EN_CURSO. Parámetros opcionales: `clinicaId` (por defecto la principal del paciente), `doctorId`, `fechaInicio`, `horaInicio` (por defecto 10:00), `duracionMinutos` (45), `separacionMinutos` (15). El **día por defecto salta festivos nacionales y locales de la clínica** (tabla `Festivo`) y fines de semana — el «Calendario/Provincial/Festivos» del esquema del cliente alimenta la agenda, como pedía el flujo.
- **Agenda → Facturación:** al marcar COMPLETADA una cita traspasada (`PATCH /api/citas` y `PATCH /api/citas/[id]/estado`), su línea de presupuesto queda automáticamente `realizado = true`.
- **UI de Presupuestos:** columna **«Agenda»** con botones **«Aceptar»** (BORRADOR/PRESENTADO/RECHAZADO → ACEPTADO) y **«Traspasar a agenda (n)»** (ACEPTADO/EN_CURSO con pendientes); presupuesto totalmente traspasado muestra «Traspasado». El listado expone `traspasadoAt` por línea y `lineasPendientesTraspaso`.
- Auditoría: `PRESUPUESTO_TRASPASADO`.

### 12.4 Verificación
- Smoke E2E ampliado a **50 comprobaciones (50 OK / 0 fallos)**: incluye el caso real multiclínica (paciente con principal en Cortés atendido en Zaragoza-Madrid: la profesional de ZGM lo ve en el padrón, abre su ficha —antes 403—, y el gestor le cambia la clínica principal) y el traspaso completo (2 líneas → 2 citas, EN_CURSO, completar primera cita → línea realizada, re-traspaso → 409).
- TypeScript sin errores, ESLint limpio, **44/44 tests** unitarios, y verificación visual del odontograma (permanente y temporal) y de la página de presupuestos con navegador real.

---

## 13. Calendario de vacaciones de todo el equipo (10-dic-2026, noche)

Petición del cliente: *«en profesionales, un calendario entero con las vacaciones de todos, a golpe de vista, como el de festivos pero dentro de profesionales; al ponerse sobre cada día un bocadillo que diga quién está de vacaciones y unos indicadores de quién coincide»*.

### 13.1 Subsección con pestañas
- **Profesionales** se organiza en dos pestañas: **«Equipo y cuentas»** (lo que ya existía) y **«Calendario de vacaciones»** (`CalendarioVacacionesEquipo.tsx`), con el mismo lenguaje visual que el calendario de festivos: 12 mini-calendarios del año en curso (elegible hasta 2050), cabecera L-M-X-J-V-S-D y mes/año como título.

### 13.2 Pintar a clic y arrastre (PATCH /api/ausencias)
- Se elige **profesional + tipo** (Vacaciones / Baja médica / Asunto propio / Formación / Quitar) y los días se pintan con **clic** o **arrastrando** rangos; un clic sobre un día ya pintado del mismo tipo lo quita. Todo con actualización **optimista** (puntos de color al instante) y una **cola por profesional** que serializa los PATCH para que no se pisen.
- **`PATCH /api/ausencias`** (solo GESTOR) con `{usuarioId, accion: 'PINTAR'|'BORRAR', fecha, tipo?, desde?, hasta?}`: PINTAR **fusiona** el día con los periodos contiguos del mismo tipo (arrastrar una semana deja UN solo registro) y BORRAR lo recorta (quitar un día intermedio **divide** el periodo en dos). Responde con las ausencias del profesional en la ventana para que el calendario reconcilie.
- **`GET /api/ausencias`** arreglado: solapamiento real con la ventana (`fechaInicio <= hasta AND fechaFin >= desde`), de modo que una ausencia que cruza el cambio de año se ve en ambos años.

### 13.3 Lectura a golpe de vista
- **Punto de color estable por profesional** dentro de cada celda (paleta fija por id) y fondo «calor» según cuántos coinciden ese día (1 clarito, 2 ámbar, 3+ rojo con **+N**).
- **Bocadillo al pasar el ratón** (flotante, no bloquea el calendario): fecha legible completa («viernes, 15 de enero de 2027»), una línea por ausente con su punto de color, pastilla del tipo, rango completo y motivo, y aviso **«⚠ Coinciden N profesionales este día»** cuando hay solape.
- Abajo: **leyenda** con color, total de días por profesional y desglose por tipo (chips «V 12 · B 3 …»), y panel de **coincidencias** (fechas con 2 o más personas y quiénes son).
- Se sigue pudiendo gestionar por tarjeta («Vacaciones» de cada profesional) con formulario por rangos; la agenda sigue pidiendo confirmación para citar a alguien en su ausencia (regla 2).

### 13.4 Verificación con navegador real (11-dic-2026)
- **Pintado con clic** → un día queda como periodo 1 día; **clic en el día contiguo** → se **fusionan** en UN solo registro; **clic de nuevo** → recorta el periodo (toggle).
- **Arrastre real del ratón** (mousedown → mouseenter → mouseup): pinta 28→30 de diciembre como UN solo periodo; arrastrar sobre días ya pintados los **borra** (la intención del primer día manda).
- **Modo «Quitar»**: elimina las ausencias del profesional seleccionado sin tocar las de los demás ese día.
- **Bocadillo de hover**: «lunes, 21 de diciembre de 2026 · Adrián Maximiano VACACIONES · Berta Murillo VACACIONES · ⚠ Coinciden 2 profesionales este día».
- **Mapa de calor y puntos** verificados por estilo computado (1 ausente ámbar claro, hoy con borde teal); **leyenda** con chips por tipo y **panel de coincidencias** con las fechas y nombres reales; cambio de año (2027) con resumen propio.
- Regresiones: E2E general 10/10, gabinetes/ausencias 18/18, teléfonos/recordatorios OK (ver 15.4), 46/46 tests, TypeScript y ESLint limpios.

## 14. Gabinetes editables por clínica (10-dic-2026, noche)

Petición del cliente: *«en clínicas, poder editar el número de gabinetes: añadir, quitar y el nombre de cada uno»*.

- **`/api/clinicas/gabinetes`** (solo GESTOR): `GET ?clinicaId=` lista con nº de citas de cada gabinete; `POST {clinicaId, nombre?}` añade («Gabinete N» automático); `PATCH {id, nombre?, tipo?}` renombra o cambia el tipo; `DELETE ?id=` quita — si tiene citas se **archiva** (`activo=false`) para no perder histórico, si no se borra de verdad.
- **UI (Sección Clínicas):** botón **«Gabinetes»** en cada clínica con el recuento («Gabinetes: 3»); dentro, lista editable (renombrar en línea, tipo), campo para añadir con nombre opcional y quitar con confirmación. Al cerrar, las tarjetas refrescan el recuento y la agenda refleja los cambios al recargar.
- Auditoría: `GABINETE_CREADO / GABINETE_RENOMBRADO / GABINETE_ARCHIVADO / GABINETE_ELIMINADO`.

## 15. Contacto del paciente con fijo + recordatorios automáticos de WhatsApp y teléfono/email de profesionales (11-dic-2026)

Petición del cliente: *«que se pueda meter el teléfono fijo y el que utilizará el WhatsApp para enviar automáticamente recordatorios de citas; también en profesionales, meter un teléfono y mail para que les lleguen cosas si hiciera falta»*.

### 15.1 Paciente: móvil de WhatsApp y teléfono fijo (migración 20261211090000)
- **Migración `20261211090000_paciente_telefono_fijo`** (aditiva): `Paciente.telefonoFijo` nullable; el **móvil** (`telefonoMovil`) queda documentado como el canal de los recordatorios.
- **Alta en padrón:** campos **«Móvil · WhatsApp \*»**, **«Teléfono fijo»** y **«Email»** + casilla **«Acepta recordatorios por WhatsApp»**; la tarjeta del padrón muestra «Móvil: … (pegatina WA) · Fijo: …».
- **`PATCH /api/pacientes/[id]`** (nuevo): edita contacto (`telefono`, `telefonoFijo`, `email`, `aceptaWhatsapp`) con la misma regla multiclínica que la ficha (profesional solo si el paciente es de sus clínicas o fue atendido en ellas). El expediente incluye el bloque **«Datos de contacto»** con botón Guardar; auditoría `PACIENTE_CONTACTO`.
- **`DELETE /api/pacientes/[id]`** (solo GESTOR, protegido): elimina un paciente **sin historial real** (sin cobros/presupuestos/notas y sin citas COMPLETADA/EN_GABINETE/EN_SALA_ESPERA) — para altas por error; con historial responde 409. Auditoría `PACIENTE_ELIMINADO`.

### 15.2 Recordatorios automáticos de cita por WhatsApp (cron de Vercel)
- **`vercel.json`**: cron diario `0 8 * * *` (09:00 Madrid) → `GET /api/cron/recordatorios`.
- **El endpoint** (autenticado con `CRON_SECRET` — cabecera `Authorization: Bearer` o `?clave=` — o con sesión de gestor para lanzarlo a mano):
  1. Mira las citas vivas (PROGRAMADA / CONFIRMADA_WHATSAPP) de las **próximas 48 horas**.
  2. Aplica la **regla 3** (el paciente no acepta WhatsApp, o pausaWhatsapp por cierre de empresa) y crea el `RecordatorioWhatsApp` que falte (RECORDATORIO_24H, como al crear cita).
  3. Envía los **vencidos**: con `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` (API oficial de WhatsApp Cloud de Meta) los envía de verdad y los marca **ENVIADO**; sin credenciales los deja **PENDIENTE** y devuelve su **enlace wa.me** para que recepción los mande con UN clic. Repetirlo es seguro: los ENVIADO no se repiten.
  4. Audita cada ejecución (`RECORDATORIO_CRON`) y responde con enviados / en cola / omitidos (con motivo) / errores.
- **Middleware:** `/api/cron/*` pasa sin cookie de sesión **solo** si lleva el `CRON_SECRET` válido (el cron de Vercel no tiene sesión); la propia ruta lo reverifica.
- **`/api/admin/migraciones`** (solo GESTOR): muestra y aplica de forma idempotente la migración pendiente usando la `DATABASE_URL` del propio entorno, dejando el mismo registro en `_prisma_migrations` que `prisma migrate deploy` — utilidad para emergencias sin acceso directo a Neon.

### 15.3 Profesionales: teléfono y email en sus fichas
- `GET /api/usuarios` devuelve `telefono`; **`PATCH /api/usuarios`** acepta `telefono` y `email` con verificación de unicidad (409 «Ese correo ya lo usa otra cuenta» y no se puede vaciar, que es el login).
- **Alta de profesional**: campos **«Teléfono de contacto»** y **«Email»** (si se deja vacío se genera uno interno, como siempre).
- **Editar (lápiz)**: mismos campos; la tarjeta muestra «Tel: … · Acceso: …».

### 15.4 Verificación
- Smoke E2E específico (`verificar_telefonos_recordatorios.py`): **30/30 OK** — seguridad 401, alta/edición de contacto (móvil obligatorio, fijo limpiable, email), teléfono/email de profesional con colisión 409, cita en festivo confirmada (`aceptaFestivo`), recordatorio creado al crear cita, cola del cron con enlace `wa.me` correcto, cron con `CRON_SECRET`, sin duplicados, paciente sin WhatsApp en «omitidos», DELETE bloqueado con historial (409) y permitido tras cancelar.
- Regresiones: E2E general 10/10, gabinetes/ausencias 18/18. TypeScript sin errores, ESLint limpio, **46/46 tests**.
- Navegador real: alta y ficha de pacientes con los nuevos campos (guardar recarga el padrón), edición de profesional con teléfono/email, y calendario de vacaciones verificado de punta a punta (ver 13.4: pintar/fusionar/arrastrar/quitar, bocadillo y panel de coincidencias).
- Nota: el check «recordatorio en cola con enlace wa.me» del smoke depende de la hora de ejecución — el recordatorio de una cita de mañana a las 11:30 solo aparece «en cola» a partir de las 11:30 del día anterior (24 h antes). Verificado con un recordatorio ya vencido: el cron lo lista con su enlace `https://wa.me/34…` correcto.

## 16. Consentimientos informados con firma en tablet (11-dic-2026, tarde)

Petición del cliente: *«integrar un módulo de Consentimientos Informados dentro de PACIENTES: historial de firmados con su PDF, botón "Preparar consentimientos", flujo de recepción con campos clínicos opcionales y firma en tablet diseñada para personas mayores; plantillas PDF limpias y PDF consolidado final con hash SHA-256»*.

### 16.1 Base de datos (migración 20261211160000, 100% aditiva)
- **`PlantillaConsentimiento`**: plantilla base — `nombre` único, `version`, `activo`, `definicionCampos` **JSONB** (`[{clave, etiqueta, tipo: texto|textoLargo|lista|fecha, opcional, opciones}]`) y el **PDF limpio en `BYTEA`** (`pdfData`) con su nº de páginas calculado al subir.
- **`SesionConsentimiento`**: la tanda — `token` (48 hex, URL de la tablet) y `codigo` corto `XXXX-XXXX` (sin caracteres confusos) únicos, estado (`PENDIENTE → EN_CURSO → COMPLETADA`, `ANULADA`, `EXPIRADA` a las 24 h) y **snapshot `patientData` JSONB** con nombre, DNI/NIE, fecha de nacimiento, edad, dirección, población y tutor.
- **`ConsentimientoFirmado`** (`SesionConsentimientoItem`): **cola ordenada y documento firmado a la vez** — nace `PENDIENTE` con su `orden 1..N`; al firmar guarda `estado FIRMADO`, `firmaPng` (BYTEA), **`pdfData` BYTEA del PDF consolidado**, `pdfHash` **SHA-256**, `patientData`+`camposClinicos` JSONB congelados y firmante (`PACIENTE`/`TUTOR_LEGAL`). `OMITIDO` deja constancia de que se presentó y no se firmó. `plantillaId` es `RESTRICT`: una plantilla usada no se borra (se desactiva).
- **`Paciente`** + `direccion`, `poblacion`, `tutorNombre`, `tutorDni` (todos nullable) para imprimirlos en el consentimiento.

### 16.2 API (todo con `autorizarPeticionApi` + auditoría)
- `GET/POST /api/consentimientos/plantillas` (subir PDF: solo GESTOR; valida cabecera %PDF, ≤3 MB, lectura con pdf-lib y cuenta páginas; listado sin bytes), `PATCH/DELETE /[id]` (borrar con usos → 409), `GET /[id]/pdf` (previsualización inline).
- `POST /api/consentimientos/sesiones`: crea la tanda desde la ficha — valida campos obligatorios de cada plantilla contra su definición, guarda dirección/población/tutor en el paciente, congela el snapshot, **anula la tanda viva anterior del mismo paciente** y crea la cola ordenada. `GET ?pacienteId` = tanda activa (con código y URL para la tablet) + historial firmado; caducidad perezosa a 24 h.
- `PATCH /api/consentimientos/sesiones/[id]`: `ANULAR` tanda u `OMITIR` un documento pendiente (si no queda ninguno → COMPLETADA).
- `GET /api/consentimientos/historial?pacienteId` y `GET /api/consentimientos/firmados/[id]/pdf` (`application/pdf`, inline o `?descarga=1`; descarga auditada).
- **API pública de la tablet** (autenticada por token/código, no por sesión): `GET /api/consentimientos/tablet?token=|codigo=` (sesión, cola y documento actual con sus campos), `POST` (registra la firma: **genera el PDF consolidado** = plantilla íntegra + página de constancia con datos/campos clínicos/firma/fecha-hora/código de verificación, guarda BYTEA + SHA-256, avanza la cola) y `GET /api/consentimientos/tablet/pdf?token=` (PDF base del documento actual para el lector).
- Menores de edad: el firmante es **siempre el tutor** (forzado en servidor); `TUTOR_LEGAL` exige nombre del tutor.

### 16.3 UI
- **Ficha del paciente → apartado «CONSENTIMIENTOS INFORMADOS»** (Pilar 02): historial (fecha/hora, plantilla, versión, firmante, hash corto con el SHA-256 completo en tooltip, Ver PDF / Descargar), **tanda viva con progreso en vivo** (polling 4 s), código XX-XX grande, «Abrir en la tablet», anular y omitir por documento; **«Preparar consentimientos»** con checkboxes de plantillas activas, campos clínicos por plantilla, quién firma (radio con tutor), dirección/población y **«ENVIAR A TABLET»**.
- **GESTOR → «Gestionar plantillas»** dentro del mismo apartado: subir PDF limpio + nombre/descripción + campos clínicos (JSON con ejemplos), listar todas con versión/páginas/firmas, activar/desactivar, borrar (bloqueado si tiene firmas) y previsualizar.
- **Kiosco `/tablet-firma`** (público por token/código, `noindex`): **para personas mayores** — letra grande con selector A/A+/A++ (se recuerda), botones enormes, un paso cada vez; entrada por enlace `?t=` o tecleando el código; **lector página a página** (pdf.js legacy + worker estático) con «◀ Página anterior» / «Siguiente página ▶» que en la última se convierte en «YA LO HE LEÍDO — FIRMAR»; **lienzo táctil amplio** con trazo grueso y «BORRAR FIRMA»; pasa automáticamente al siguiente documento sin re-teclear nada y termina con «✓ Todo firmado correctamente» + «Entrega la tablet a recepción». Muestra los campos que recepción rellenó y al tutor cuando firma el representante.
- Middleware: `/tablet-firma` y las dos APIs de tablet son públicas **por token**; el resto de `/api/consentimientos/*` exige sesión; los workers `pdf.worker.*.mjs` se excluyen del matcher (estáticos de biblioteca).

### 16.4 Verificación (11-dic-2026)
- **E2E en producción 25/25** (ampliado en `verificar_produccion.py` §7): kiosco público sin sesión, plantillas subidas (PDF generado byte a byte), 400 por campo obligatorio ausente, tanda de 2 documentos con dirección en el snapshot, token falso 404, cola y documento actual por token, PDF base `application/pdf`, **firma 1/2 avanza cola**, **firma 2/2 completa**, historial con hash SHA-256, PDF consolidado descargable (`attachment` + `%PDF`) y **limpieza total** (paciente de prueba y plantillas E2E borrados; el paciente de prueba arrastra en cascada sesión y firmas).
- **Navegador real (agent-browser):** kiosco punta a punta — bienvenida «Hola, Paciente», lector «Página 1 de 1», dibujo real en el lienzo (1.851 píxeles, el botón se habilita solo con trazo), «✓ Todo firmado correctamente» —; ficha del paciente con el historial firmado (hash `#723e90d8ab…`), panel de preparación con checkbox/campos/tutor/dirección y «ENVIAR A TABLET (1)», y panel del gestor con plantilla ACTIVA y «Borrar» deshabilitado por tener firmas (RGPD). Capturas: `download/tablet_1_bienvenida.png`, `tablet_2_lector.png`, `tablet_3_firma.png`, `tablet_4_fin.png`, `ficha_consentimientos_panel.png`.
- Regresiones: **72/72 tests** (26 nuevos del módulo: definiciones de campos, valores obligatorios/listas/fechas, edad y menor, token/código/caducidad, sanado WinAnsi, nombre de archivo, PDF consolidado con hash), TypeScript y ESLint limpios; E2E general completo en verde.
- Hallazgos corregidos durante la verificación: `creadoPorId` vs `creadorId` (campo inexistente → 500, TS no lo cazó por la unión de tipos de Prisma), y el middleware redirigía el worker de pdf.js al login (matcher).

## 17. Modo recepción en la tablet: los consentimientos «saltan» solos desde la agenda (11-dic-2026)

Petición del cliente: *«al pinchar en el paciente en la agenda salten los consentimientos en la tableta para firmar, los necesarios para esa visita»*.

### 17.1 Cómo llega la tanda a la tablet ahora
- **Sondeo del kiosco (modo recepción):** la tablet dejada en `/tablet-firma` pregunta cada 3 s a la nueva API pública `GET /api/consentimientos/tablet/proxima?clinicaId=…` y, cuando recepción envía una tanda (desde la AGENDA — botón «Consent.» de la cita — o desde la ficha), **salta sola** a la bienvenida «Hola, {nombre}» sin teclear nada. La entrada manual por código sigue disponible, plegada bajo «¿Tienes un código de 8 letras?»; el sondeo no roba la pantalla mientras alguien está tecleando.
- **Clínica de la tablet:** llega por `?clinica=…` la primera vez que se abre con el botón «Abrir en la tablet» y queda guardada en el `localStorage` del kiosco. Sin clínica, el kiosco sigue funcionando solo con código (y lo avisa).
- **Seguridad de `proxima`:** pública pero solo devuelve el **código corto** de la tanda `PENDIENTE` más reciente de esa clínica (el mismo secreto que recepción lee en voz alta), nunca el token ni datos clínicos ni PDF; la tablet abre la sesión por el flujo normal validado por código. Ventana de auto-recogida de 4 h (una tanda de ayer no salta hoy) y caducidad perezosa de las >24 h.
- **Vínculo tanda ↔ visita:** el modal compartido envía ahora `citaId` (la tanda queda asociada a la cita → el chip «Consent. ✓» con código en la tarjeta de la agenda, vía `GET /api/citas`) y `clinicaId` (para el sondeo), tanto desde la agenda como desde la ficha.
- El sondeo solo actúa en la pantalla de espera: nunca interrumpe lectura ni firma; tras «✓ Todo firmado» vuelve a «Esperando a recepción…».

### 17.2 Verificación (11-dic-2026)
- **E2E en producción 15/15** (`scripts/verificar_modo_recepcion.py`): tanda creada con citaId+clinicaId → `proxima` la devuelve («¡LA TABLET LA RECOGE SOLA!»), apertura por código correcta, chip en la cita, y tras anular `proxima` vuelve a `null`; limpieza total (tanda, cita y plantilla de prueba).
- **Navegador real:** la tablet abierta en espera pasó sola a «Hola, Toño · Quedan 1 documento(s) · E2E Salto tablet» ~3 s después de crear la tanda por API, sin tocar nada; captura `download/tablet_salto_automatico.png`.
- Regresiones: TypeScript, ESLint y **77/77 tests** en verde; build de producción OK y desplegado (READY).

## 18. Editar (✎) y borrar (×) pacientes + sección GESTOR de plantillas de consentimientos (11-dic-2026, tarde)

Petición del cliente: *«en pacientes no puedo editar si algo está mal o borrar, meter lápiz y X»* y *«adjuntar el registro de plantillas de consentimientos en el gestor, una nueva sección, ahí se gestionan las originales»*.

### 18.1 Editar y borrar pacientes del padrón
- **✎ Lápiz en cada paciente del padrón** (nuevo `ModalEditarPaciente`): corrige cualquier dato mal introducido — identidad (nombre, apellidos, DNI/NIE, fecha de nacimiento), contacto (móvil/WhatsApp, fijo, email, permiso de recordatorios), clínico (alergias, medicación) y lo que se imprime en los consentimientos (dirección, población, tutor legal y su DNI). Escape o clic fuera cierran sin guardar; guarda con `PATCH /api/pacientes/[id]` y refresca padrón y ficha.
- **× Borrado (solo GESTOR):** confirmación con nombre, `DELETE /api/pacientes/[id]`. Sigue protegido en servidor: **409 si el paciente tiene historial real** (citas completadas/en curso, cobros, presupuestos o notas clínicas) — un paciente con pista asistencial no se borra (RGPD); las citas canceladas/no presentado se arrastra en cascada. Si estaba seleccionado, la ficha se deselecciona sola.
- **API `PATCH /api/pacientes/[id]` ampliado:** acepta `nombre`, `apellidos`, `dni`, `fechaNacimiento` además del contacto; en los campos opcionales la **cadena vacía ahora limpia** (antes «dejar como estaba»). Validaciones: nombre/apellidos/móvil obligatorios (400), fecha ISO válida (400). Auditoría nueva **`PACIENTE_EDITADO`** (identidad/datos clínicos) frente a `PACIENTE_CONTACTO` (solo contacto), con detalle campo a campo; el borrado ya audita `PACIENTE_ELIMINADO`.
- El profesional (no GESTOR) puede usar el lápiz con la misma regla multiclínica que la ficha (clínica principal o paciente atendido en una de sus clínicas); la × solo se pinta para GESTOR.

### 18.2 Sección GESTOR «Consentimientos · Plantillas»
- Nueva sección del gestor (`/gestor?tab=plantillas`, enlace lateral «Consentimientos» con chip «Plantillas»): **registro central de los originales**. Alta de plantilla (nombre, descripción, palabras clave de la agenda, campos clínicos JSON, PDF limpio ≤3 MB), buscador por nombre/descripción/palabras, y por plantilla: **Ver PDF**, **editar en línea** (nombre, descripción, palabras clave y **reemplazo del PDF original** — sube versión automáticamente, p. ej. v1 → v2), **activar/desactivar** y **borrar** (bloqueado si ya produjo firmas, avisa de desactivar en su lugar).
- Cabecera con contadores en vivo: activas / inactivas / firmas históricas totales.
- La **pestaña de consentimientos de la ficha del paciente pierde el subpanel «Gestionar plantillas»** (queda historial + tanda + «Preparar consentimientos»): los originales se gestionan únicamente en la sección nueva, sin duplicar puntos de gestión. El modal compartido con la agenda no cambia.
- Cableado de la sección siguiendo el patrón existente: `GESTOR_NAV_LINKS` + `leerTab`/`seleccionarTabGestor` en `SidebarNav`, tipo `SeccionGestor` + `normalizarSeccion` + switch en `gestor/page.tsx` (acepta `plantillas`, `consentimientos` y `plantillas-consentimientos`). Las APIs de plantillas ya eran GESTOR-only (`rolRequerido: 'GESTOR'`), así que no hay cambios de seguridad.

### 18.3 Verificación (11-dic-2026)
- **E2E en producción 17/17** (`scripts/verificar_editar_pacientes.py`): alta de paciente de prueba → edición completa por PATCH (los 14 campos se reflejan en el padrón, incluido DNI, fecha de nacimiento y tutor) → 400 por nombre/apellidos vacíos y fecha inválida → vaciar alergias **las limpia de verdad** → con una cita COMPLETADA el DELETE devuelve **409** → cancelada la cita, DELETE **200** y el paciente desaparece → `/gestor?tab=plantillas` responde 200 con sesión.
- **Navegador real (agent-browser):** lápiz y × visibles en cada paciente del padrón; el modal «EDITAR PACIENTE · Toño Pinilla · H-0001» con todos los campos y «Guardar cambios»/«Cancelar»; el enlace lateral nuevo «Consentimientos · Plantillas»; y ciclo completo de la sección: subir plantilla con PDF real («registrada», REGISTRO (1)), editarla en línea («actualizada», descripción cambiada) y borrarla con confirmación («eliminada», registro a 0). El botón «Gestionar plantillas» ya no está en la ficha del paciente. Capturas: `download/pacientes_lapiz_x.png`, `download/modal_editar_paciente.png`, `download/seccion_plantillas_gestor.png`. Sin errores de consola.
- Regresiones: TypeScript, ESLint y **77/77 tests** en verde; build de producción OK y desplegado (READY).

## 19. PACIENTES reorganizado: alta + listado con filtros + ficha «Entrar» + acceso desde la agenda (11-dic-2026, noche)

Petición del cliente: *«en pacientes ver parte de alta pacientes y luego listado de pacientes con filtros para buscar. datos, historial...etc de cada paciente, se abre al ticar en boton simbolo, entrar, al lado de la x de borrar y lapiz de editar. tambien se puede acceder desde agenda, poner un boton en la cita»*.

### 19.1 Nueva organización de la sección PACIENTES
- **Dos vistas claras en lugar del antiguo panel partido en dos columnas:**
  - **Vista padrón** (la de entrada): tarjeta «Alta en padrón de pacientes» arriba y debajo el **«Listado de pacientes»** a todo el ancho con filtros. La ficha ya NO ocupa media pantalla en paralelo: se abre sola, a ancho completo, cuando se pide.
  - **Vista ficha**: al pinchar «Entrar» (o el nombre del paciente) se abre su expediente completo — contacto, consentimientos informados, odontograma, Tetoque y notas clínicas — con el botón **«← Volver al listado»** siempre visible arriba. Tras dar de alta un paciente, su expediente se abre directamente (y la búsqueda se limpia para que siempre aparezca).
- **Filtros del listado (nuevos, combinables):**
  - **Buscar** (texto libre, con debounce): nombre, apellidos, móvil, fijo, DNI/NIE, nº de historia y ahora también **email** (ampliado en `GET /api/pacientes`).
  - **Clínica**: todas / clínica activa / cualquiera del grupo.
  - **Ámbito** (activo al elegir clínica): principal o atendidos / solo clínica principal / solo atendidos en ella — usa los parámetros `clinicaId`+`ambito` que ya existían en el servidor.
  - **Orden**: apellidos A-Z (por defecto), nombre A-Z o alta más reciente.
  - Contador de resultados («N pacientes») y **estado vacío** cuando nada coincide con los filtros. Sustituye al checkbox «solo clínica activa» (mismo criterio, ahora filtrable por cualquier clínica).
- **Cada paciente del listado muestra** móvil (con badge WA), fijo, nº de historia, **DNI y email** (nuevos en la fila), clínica principal y clínicas donde ha sido atendido.
- **Botones por paciente:** **[⇥ Entrar]** (teal, icono de entrar) — abre datos, historial y demás del paciente — **[✎ editar]** y **[× borrar]** (solo GESTOR), los tres juntos al lado del nombre; pinchar la fila entera también entra.

### 19.2 Acceso desde la AGENDA
- **Botón «Ficha» en cada cita** de la rejilla semanal (junto al estado y a «Consent.»): abre directamente el expediente del paciente de esa cita.
- El panel gestor navega en caliente a `/gestor?tab=pacientes&paciente=<id>` (mismo panel, sin recargar); el del profesional cambia de sección y abre al paciente (si su perfil no incluye Pacientes, cae a la página `/pacientes/<id>`); y desde la agenda suelta (`/agenda`) va a `/pacientes/<id>`. La ruta `/pacientes/[id]` existente ahora abre directamente la ficha gracias a que `SeccionPacientesPilar2` sincroniza `pacienteInicialId` (también al cambiar sin desmontar).

### 19.3 Verificación (11-dic-2026, noche · producción 12-dic-2026)
- TypeScript sin errores; **build de producción OK** (las páginas `/pacientes`, `/gestor` e `/inicio-profesional` prerenderizan los componentes nuevos sin excepciones); **77/77 tests** en verde; sin referencias huérfanas al antiguo filtro de clínica.
- Cambios de servidor mínimos: `GET /api/pacientes` añade email a la búsqueda `q` (los parámetros `clinicaId`/`ambito` ya existían); ningún cambio de permisos ni de esquema.
- **Despliegue a producción (12-dic-2026):** la sección 19 quedó commiteada el 11 por la noche pero el despliegue de esa hora era de la build anterior (la búsqueda por email devolvía 0 resultados en producción, el resto de pruebas lo enmascaraba). Redespliegue completo por la API de archivos (116 archivos, 0 errores, `dpl_AxnGHZHVXWanhz8QU4ZXE2natfcV`, READY en 45 s) y re-verificación íntegra sobre la versión nueva.
- **E2E en producción 16/16** (`scripts/verificar_pacientes_redisenio.py`): login → alta con email+DNI+clínica principal → el email queda guardado → **la búsqueda `q=` por email lo encuentra** (novedad de esta sección) → búsqueda por DNI → filtro `clinicaId`+`ambito` (aparece en su clínica principal, no en otra, y pasa a «atendidos» tras una cita completada en la clínica de la cita) → rutas de la ficha `/pacientes/<id>` y `/gestor?tab=pacientes&paciente=<id>` responden 200 con el shell correcto → limpieza total (cita CANCELADA → DELETE 200 y desaparece de las búsquedas).
- **Regresión en producción 17/17** (`scripts/verificar_editar_pacientes.py`): el redespliegue no rompe editar/borrar (409 con historial, borrado real) ni la sección de plantillas del gestor.
- **Navegador real (agent-browser, producción):** la sección PACIENTES muestra «Alta en padrón de pacientes» arriba y «Listado de pacientes» a ancho completo con los cuatro filtros (Buscar, Clínica, Ámbito, Orden); buscar «julio» deja solo a Julio Murillo; cada paciente lleva **[⇥ Entrar] [✎ Editar] [✖ Eliminar]**; «Entrar» abre el expediente completo (contacto, consentimientos, odontograma, Tetoque, notas) con «← Volver al listado» siempre visible; el lápiz abre el modal «EDITAR PACIENTE»; en la AGENDA cada cita tiene el botón **Ficha**, que navega en caliente a `/gestor?tab=pacientes&paciente=<id>` y abre el expediente del paciente de esa cita. Sin errores de consola. Capturas: `download/pacientes_listado_filtros.png`, `download/pacientes_ficha_entrar.png`, `download/pacientes_modal_editar.png`, `download/agenda_boton_ficha.png`, `download/ficha_desde_agenda.png`.

## 20. Kiosco de firma sin menús aunque haya sesión abierta (12-dic-2026, tarde)

Petición del cliente: *«en la tablet no puede salir el menú y lógicamente el paciente no puede navegar, ¿igual hay que crear un usuario para la tablet, paciente? se ha quedado cogado en Esperando a recepción…»*.

### 20.1 Qué pasaba y qué se ha corregido
- **El menú lateral salía en `/tablet-firma`** cuando el navegador de la tablet tenía una sesión iniciada (en la captura del cliente, la del «Gestor General»): `SidebarNav` solo se ocultaba en `/` y sin sesión, y el kiosco es una ruta pública más del layout con `app-shell`. Corregido: **`/tablet-firma` nunca pinta menú ni navegación**, con o sin sesión (`SidebarNav` devuelve null en esa ruta, y `ModoTabletFirma` marca `<body class="modo-tablet-firma">` que desmonta las columnas del shell y su padding → el kiosco ocupa toda la pantalla). El paciente no puede navegar a ninguna parte desde la tablet.
- **No hace falta ningún usuario «tablet» ni «paciente»** y así es a propósito: el kiosco es una pantalla pública SIN datos clínicos hasta que recepción lanza una tanda; la autenticación real es el código corto de 8 letras (el mismo que recepción lee en voz alta) y el token de 24 h, y la tablet solo puede abrir lo que recepción envía activamente. Recomendación de higiene: cerrar la sesión del gestor en el dispositivo-tablet y dejar el navegador fijo en `/tablet-firma` (desde entonces, con el fix, incluso una cookie viva no muestra nada del panel).
- **«Cogado en Esperando a recepción…»**: la pantalla de espera está bien (sondea `proxima` cada 3 s), pero **no había tandas pendientes que recoger** — el registro de plantillas estaba vacío hasta que el cliente subió «CI-CORDALES». El mismo día de este cambio el cliente ya firmó 2 documentos en la tablet (19:01 y 19:06 UTC) y quedó 1 documento (CI-CORDALES) pendiente en la última tanda: el mecanismo salta solo en cuanto hay algo.

### 20.2 Verificación (12-dic-2026, tarde · producción)
- TypeScript sin errores, **77/77 tests**, build de producción OK; despliegue `dpl_58yDcgYDrtD4rho3gzmvcRNBwKxL` **READY** (120 s).
- **Navegador real contra producción, CON la sesión del Gestor General iniciada:** en `/tablet-firma` `.sidebar` no existe, ningún texto del menú («Clínicas», «Profesionales», «Cambiar usuario») está en la página, `main-content` con padding 0 y clase `modo-tablet-firma` en `<body>`; captura `download/tablet_sin_menu.png` (la franja izquierda, antes el menú blanco de 248 px, es ahora fondo del kiosco a todo ancho).
- **Salto automático comprobado EN VIVO:** fijada la clínica (`?clinica=…`, igual que hace el botón «Abrir en la tablet»), el kiosco recogió solo en segundos una tanda real PENDIENTE («Hola, Toño · Quedan 1 documento(s) · CI-CORDALES») sin teclear nada — el modo recepción funciona en producción con datos reales del cliente.
- El estado del paciente no se alteró en la verificación (solo lectura: apertura por código; no se firmó ni anuló nada).

## 21. HUECOS DEL PDF rellenados con los datos del paciente (12-dic-2026, noche)

Petición del cliente: *«¿se podría rellenar cogiendo los datos del paciente los huecos, si se puede que se haga»* — que el consentimiento se rellene solo con los datos del paciente y este solo tenga que leer y firmar.

### 21.1 Qué se ha construido
- **Nuevo campo `PlantillaConsentimiento.mapeoHuecos` (JSONB, migración `20261212190000`)**: posiciones dentro del PDF donde la app estampa los datos: `[{ clave, pagina, x, y, tamano? }]` en puntos PDF (origen abajo-izquierda; y = línea base del texto / pie de la firma).
- **Editor visual en el gestor** («Consentimientos · Plantillas» → botón **«Huecos»** por plantilla, nuevo `ModalMapeoHuecos`): abre el PDF real renderizado con pdf.js (igual que la tablet), el gestor elige el dato en el panel — nombre y apellidos, DNI/NIE, fecha de nacimiento, edad, dirección, población, móvil, email, nº de historia, tutor, **fecha de la firma**, **firma manuscrita** o los campos clínicos de la plantilla — y **pincha en el PDF donde va el hueco**. La vista previa pinta en directo el valor de MUESTRA tal y como quedará estampado (verificado por píxeles in-page); pinchar otra vez el dato elegido retira su última marca; «Vaciar» limpia todo. Se guardan con `PATCH /api/consentimientos/plantillas/[id]` y la fila luce «Huecos (N)».
- **El paciente LEE su documento YA RELLENADO**: `GET /api/consentimientos/tablet/pdf` estampa los huecos con el snapshot del paciente y los campos que rellena recepción (`rellenarPdfPlantilla`), con fallback a la plantilla limpia si algo falla. El paciente no escribe nada: solo lee y firma.
- **El PDF consolidado firmado lleva los datos DENTRO del documento**: `generarPdfConsolidado` estampa los huecos en las páginas del original (incluida la firma manuscrita en su recuadro y la fecha del día) y sigue añadiendo la página de constancia al final. Un hueco sin dato queda tal cual; un hueco mal coordinado nunca rompe la firma (se salta ese hueco).
- **Higiene**: al reemplazar el PDF de una plantilla los huecos se limpian solos (las coordenadas ya no corresponden al documento nuevo); validación server de claves, páginas (40 fuera de rango → 400), coordenadas y tamaños (6-24); máx. 40 huecos por plantilla. Módulo puro `src/lib/huecos.ts` (sin Prisma) compartido por servidor y editor.
- En el modal de «Preparar consentimientos», las plantillas con huecos lucen el distintivo **«RELLENA DATOS EN EL PDF»** para que recepción sepa que no hay que imprimir nada a mano.

### 21.2 Verificación (12-dic-2026, noche · producción)
- **Unidad: 91/91 tests** (77 previos + 14 nuevos de `tests/huecos.test.ts`: catálogo completo, normalizador con casos límite, resolución de valores por clave, ejemplos del editor). TypeScript y ESLint limpios; build de producción OK; despliegue `dpl_2vw1kiJGNTRcfmYxCkJHRh5VGnvG` **READY** (60 s, migración aplicada por `prisma migrate deploy`).
- **E2E en producción 24/24** (`scripts/verificar_huecos_pdf.py`): plantilla de prueba con huecos etiquetados en coordenadas conocidas (reportlab) → PATCH mapeoHuecos (6 huecos) → página imposible → **400** → tanda con «piezas: 36 y 46» → **el PDF que el paciente lee ya llega relleno** (nombre, DNI, piezas y dirección presentes en el texto extraído) → firma por API → **el PDF consolidado lleva nombre, DNI, piezas, dirección y la fecha del día estampados en la PÁGINA 1**, constancia al final y hash guardado → limpieza total (borrado del paciente en cascada + plantilla).
- **Navegador real (agent-browser, producción):** el editor abre el PDF de CI-CORDALES con el catálogo completo de datos y el canvas 684x968; elegir «DNI / NIE» y pinchar en el documento coloca la marca y **dibuja la muestra «48129765X» exactamente en el punto pinchado** (verificado con `getImageData` del propio canvas: +45 muestras de tinta global y 233 px oscuros junto al clic); «Guardar huecos» actualiza la fila a «Huecos (2)» y «Vaciar» restaura (la plantilla del cliente quedó como estaba). Sin errores de consola. Capturas: `download/editor_huecos_pdf.png`, `download/editor_huecos_2_marcas.png`, `download/editor_huecos_con_marca.png`.
- **Regresiones:** consentimientos de la visita 11/11 y editar/borrar pacientes 17/17 en producción tras el redespliegue.

## 22. AUDITORÍA de control de acceso en el panel GESTOR (13-dic-2026)

Petición del cliente: *«en gestor hay que meter una sección que sea auditoría de los temas de control de acceso; imagina que viene un inspector porque ha habido una filtración de datos de un paciente y queremos saber quién ha entrado de nuestra organización en todos los datos; en esta sección están los datos y los indicadores de todos estos temas que están ya desarrollados en la app»*.

### 22.1 Qué se ha construido
- **Nueva sección «Auditoría» del GESTOR** (`/gestor?tab=auditoria`, enlace en el menú lateral con etiqueta «RGPD», componente `SeccionAuditoriaGestor` + API `GET /api/auditoria`, solo perfil gestor). Un panel pensado para sentarse delante de un inspector con la AEPD detrás:
  - **Indicadores** (respectan los filtros activos): eventos registrados, accesos a fichas de pacientes, inicios de sesión y usuarios con actividad, intentos de acceso fallidos, **accesos denegados por permisos**, PDFs de consentimientos descargados y bloqueos por inactividad — todo lo que la app ya controlaba pero estaba enterrado en la tabla `LogAuditoria`.
  - **Rastro de acceso de UN paciente** (el escenario de la filtración): al filtrar por paciente aparece el panel con quién ha entrado, cuántas veces cada persona, cuántas personas distintas y cuándo fue el último acceso. El rastro **sobrevive a la baja del paciente** («(paciente eliminado)») porque el registro es append-only.
  - **Filtros combinables**: fechas desde/hasta, usuario, acción (agrupadas por 9 categorías con colores: control de acceso, sesiones, pacientes, agenda, económicos, consentimientos, administración, sistema, auditoría), paciente (buscador sobre el padrón) y texto libre sobre el detalle. Paginación de 50.
  - **Paneles**: actividad de los últimos 14 días (barras por día, total y fichas), «quién accede más» (pinchable → filtra por usuario) y «pacientes con más accesos» (pinchable → abre su rastro).
  - **Exportación CSV** (separador «;», BOM para Excel, límite 10.000 filas) con los filtros aplicados, lista para entregar al inspector.
  - **Meta-auditoría**: toda consulta y toda exportación del propio registro queda registrada (`AUDITORIA_CONSULTADA` / `AUDITORIA_EXPORTADA`) — el inspector también ve quién ha estado mirando el registro.
- **NUEVO evento `ACCESO_DENEGADO`** (el hueco que faltaba): los 403 de `autorizarPeticionApi` — perfil insuficiente, sección no habilitada, clínica fuera de permisos — y las **cookies manipuladas** dejan constancia con usuario, motivo y ruta. Las sesiones simplemente caducadas NO se registran (ruido normal). El middleware distingue «caducada» de «manipulada» y deja pasar la manipulada hasta el handler para que se audite (el edge no puede abrir la base de datos).
- **Catálogo unificado** `src/lib/auditoriaVista.ts` (puro, sin Prisma, compartido servidor/navegador): 46 acciones con etiqueta legible y categoría, colores por categoría, formateo de fechas y construcción del CSV. `ACCIONES_AUDITABLES` se ha ampliado con las 9 acciones que las rutas ya registraban pero que faltaban en la lista oficial (PACIENTE_EDITADO, PACIENTE_ELIMINADO, FESTIVO_*, PRESUPUESTO_TRASPASADO, AUSENCIA_ELIMINADA, PACIENTE_CLINICA_PRINCIPAL, MIGRACION_APLICADA, RECORDATORIO_CRON).
- Higiene: validación de acción/categoría de filtro (400 si no existen), límites de texto (q ≤ 120, detalle ≤ 500), la auditoría nunca tumba la operación clínica (try/catch), y el import de Prisma en el punto de autorización es dinámico para no arrastrar la conexión a los tests.

### 22.2 Verificación (13-dic-2026 · producción)
- **Unidad: 107/107 tests** (91 previos + 16 nuevos de `tests/auditoriaVista.test.ts`: catálogo↔lista oficial consistente, las 9 categorías con colores, agrupación por categoría, degradación de desconocidas, fechas, y CSV con cabecera/escapado de «;», comillas y saltos). TypeScript y build OK; despliegue `dpl_BnPCCdrQiWCqJGgF2RWnZPkAUTSk` **READY** (30 s).
- **E2E en producción 27/27** (`scripts/verificar_auditoria.py`): estructura completa del listado, meta-auditoría de la consulta, alta+ficha+eliminación de paciente de prueba con su rastro (y supervivencia del rastro tras la baja), filtros combinables (acción+paciente, categoría, texto, desde), coherencia indicadores↔filtro, 400 en parámetros inválidos, login fallido auditado, profesional de prueba que recibe 403 al consultar la auditoría **y queda registrado con su usuario**, cookie manipulada → 401 **auditada**, CSV con cabecera y filas correctas + exportación registrada, y limpieza de residuos.
- **Navegador real (agent-browser, producción):** sección renderizada completa (6 indicadores, 6 filtros, tabla de 50 filas, paneles de actividad/tops, menú lateral «Auditoría»); clic en «Toño Pinilla» en «Pacientes con más accesos» → panel **«RASTRO DE ACCESO DEL PACIENTE: Toño Pinilla · H-0001 · 69 eventos · 6 personas distintas han entrado · último acceso 12/12/2026»** con la lista persona a persona (Berta 19, Amalia 14, Gestor General 13…); filtro por usuario en vivo deja solo sus filas (19). Sin errores de consola.
- **Regresiones en producción:** producción 25/25, pacientes rediseñado 16/16, huecos del PDF 24/24, consentimientos de la visita 11/11 y chunks del bundle OK.
- Nota de operación: las pruebas E2E dejan en el registro unos eventos «E2E22» identificables (paciente y cuenta de prueba ya dados de baja/eliminados); es deliberado — el registro es append-only y esas filas son la evidencia de la verificación.

## 23. CI-CORDALES real: huecos revisados y guardados (14-dic-2026)

Petición del cliente: *«la plantilla CI-CORDALES real sigue sin huecos marcados (el PDF llega limpio). La app ya propone las posiciones automáticamente al abrirla; solo hay que revisarlas y guardar»* — cerrar el marcado de la plantilla real (paso de datos, no de código).

### 23.1 Qué se ha hecho
- **Revisión de las propuestas automáticas sobre el PDF real**: se midieron las rayas en blanco del documento (render a 150 dpi + detección de trazos por píxeles, `scripts/medir_rayas_cordales.py`) en lugar de fiarse de las métricas de la fuente. Resultado: nombre (x≈75), edad (x≈424) y DNI (x≈64) estaban perfectos; el **tutor caía al final de la línea del DNI** (su raya está en el renglón siguiente) y faltaban los campos que la detección de etiquetas no cubre en este formulario clásico.
- **Mapeo final guardado en producción (9 huecos, `PATCH /api/consentimientos/plantillas/[id]`, el mismo endpoint del botón «Guardar huecos»)**: nombre y apellidos, edad, DNI/NIE, tutor legal (recolocado a su raya), **profesional que atiende ×2** (la cabecera «del Dr./Dra. D./Dña. ___» y «Que el Dr. ___ me ha explicado»), **piezas** (campo clínico, la raya de «pieza___»), **fecha de la firma** (la raya del mes de la línea «___de___de___», única donde «14/12/2026» cabe entero sin pisar el «de» impreso) y **firma manuscrita** (recuadro vacío bajo «Firma del Paciente», verificado a 0 píxeles de tinta previa).
- **Verificación visual por píxeles + revisión con modelo de visión**: cada estampado de muestra cae dentro de su raya con 0 píxeles de tinta sobre las palabras impresas (dos iteraciones: «36 y 46» se despegó de la palabra «pieza» y la fecha se movió a la raya del mes). Muestra rellenada en `download/CI-CORDALES_relleno_muestra.pdf`.
- **Vista previa local replicada**: la plantilla con los mismos 9 huecos está también en el entorno de vista previa (`scripts/replicar_cordales_local.py`) para probar el flujo sin tocar producción.

### 23.2 Verificación (14-dic-2026 · producción)
- **E2E en producción 29/29** (`scripts/verificar_cordales_relleno.py`, la plantilla real NO se toca): plantilla con 9 huecos → paciente de prueba con datos completos (DNI, nacimiento, dirección, tutor) → cita con doctor (Berta Murillo) → tanda con «piezas: 36 y 46» → **el PDF que el paciente LEE en la tablet llega relleno** (nombre, DNI, edad, piezas, doctor y tutor presentes en el texto extraído) → firma por API → **página 1 del consolidado con todos los datos + la fecha del día en la línea de firma** → constancia al final → **la firma manuscrita queda dentro del recuadro marcado (12.260 px de tinta en una zona que estaba vacía)** → limpieza sin residuos (tanda anulada, cita cancelada, paciente eliminado en cascada, `firmasHistoricas` intacta en 4).
- **Navegador real (agent-browser, producción):** la fila de CI-CORDALES luce **«Huecos (9)»**; el editor abre el PDF con las 9 marcas cargadas y sus valores de muestra pintados (contadores: nombre 1, DNI 1, edad 1, tutor 1, profesional 2, fecha 1, firma 1, piezas 1). Captura: `download/huecos_cordales_guardados.png`. Sin errores de consola.
- **Unidad: 123/123 tests** (regresión completa; no hay cambios de código en esta ronda, solo datos).

### 23.3 Auditoría re-verificada (14-dic-2026 · producción)
- La sección 22 se volvió a pasar de punta a punta sobre el despliegue vigente: **E2E 27/27** (`scripts/verificar_auditoria.py`: 920 eventos, indicadores, rastro de paciente que sobrevive a la baja, filtros, 403 auditado con el usuario infractor, cookie manipulada auditada, CSV registrado, meta-auditoría).
- **Navegador real:** panel completo (indicadores, filtros, actividad 14 días, tops) y clic en «Toño Pinilla» → **«RASTRO DE ACCESO DEL PACIENTE: Toño Pinilla · H-0001 · 69 eventos · 6 personas distintas han entrado · último acceso 12/12/2026 19:44»** con el desglose persona a persona (Berta 19, Amalia 14, Gestor General 13, Ainhoa 12, Ana 9, Adrián 2). Capturas: `download/auditoria_panel.png`, `download/auditoria_rastro_paciente.png`.

## 24. PRE-PROCESADO DEL PDF AL SUBIRLO: la app «entiende» la plantilla antes de guardarla (14-dic-2026, tarde)

Petición del cliente: *«sigue sin completarse todo. ¿qué te parece tratar los documentos subidos antes de guardarlos, transformarlos de alguna manera para que la app comprenda bien los huecos y los rellene?»*.

**Diagnóstico que lo motivó:** el PDF real de CI-CORDALES **no llegaba limpio**: traía un **AcroForm con 12 campos de texto vacíos** superpuestos al documento (restos de un formulario interactivo de Word/LibreOffice). Además la detección automática solo cubría 5 de los ~10 blancos reales del formulario clásico: no reconocía «del Dr./Dra. ___» ni «Que el Dr. ___», ni la línea de fecha partida «____, ___de______de ____», y el blanco del «responsable de D./Dña.» caía al renglón siguiente.

### 24.1 Qué se ha construido
- **Nuevo pipeline de servidor `src/lib/preprocesadoPlantilla.ts`** que corre en el **POST (alta)** y en el **PATCH (reemplazo)** antes de guardar cualquier PDF:
  1. **Aplana el AcroForm** si lo trae (los 12 campos del CI-CORDALES desaparecen: el documento queda plano y el texto estampado por la app ya no compite con campos interactivos; se informa del nº aplanado).
  2. **Re-guarda normalizado** con pdf-lib y **verifica la relectura**: si un PDF no pasa por aquí no se guarda — el fallo aparece al subir, no firmando un paciente. Tolerante con cifrado de solo permisos.
  3. **Analiza la capa de texto** (pdf.js, idéntico al editor) y ejecuta la detección **con los campos clínicos de la plantilla**: la plantilla nace con el **mapeo ya guardado**; el gestor solo lo revisa.
- **Detección ampliada** (`deteccionHuecos.ts`) para el formulario clásico:
  - **Doctor ×2**: patrones «…del Dr./Dra. D./Dña. ___» y «Que el Dr. ___» (solo con ristra delante — nunca sobre texto impreso); la regla propone **todas** sus apariciones (máx. 3) porque el consentimiento repite el nombre del profesional.
  - **Línea de fecha clásica «____________, ___de____________de _____»**: propone **población** (primer blanco) + **día / mes / año por separado** (sub-claves ocultas `fechaFirmaDia/Mes/Anio`, validadas, con mes en español) — el relleno queda «Zaragoza, 14 de diciembre de 2026» repartido en sus blancos.
  - **Blanco en el renglón siguiente**: cuando la etiqueta no deja sitio («…en calidad de (paciente/responsable de D./Dña.»), la propuesta cae en la **ristra que abre el renglón siguiente** — exactamente el caso del tutor del CI-CORDALES.
  - **Campos clínicos por su etiqueta**: «Pieza/s dental/es» → blanco de «pieza____»; insensible a acentos («extraccion» casa con «extracción»), y sin ristra detrás la palabra **no dispara** falsos blancos.
- **Nueva columna `PlantillaConsentimiento.informeDeteccion` (JSONB, migración `20261214100000`, 100% aditiva)**: el análisis queda guardado con la plantilla (colocados, faltan, campos clínicos detectados, campos aplanados, avisos) y viaja en el GET y en las respuestas.
- **API**: `POST /api/consentimientos/plantillas` responde con `analisis: { huecos, informe, aplanados, avisos }`; el `PATCH` de reemplazo usa los **campos clínicos nuevos de la misma petición** (orden de procesado corregido) y guarda los huecos del documento nuevo en lugar de dejarlo sin mapeo; el mapeo auto pasa la MISMA validación que el guardado manual.
- **UI**: al subir/reemplazar, el aviso dice cuántos huecos se han propuesto y guardado solos («Revísalos con el botón “Huecos”»); la fila de plantillas distingue «N huecos **(auto)**» y avisa «⚠ PDF sin texto (escaneo)»; el editor «Huecos» pasa los campos clínicos al detector y su informe lista los clínicos detectados.
- **CI-CORDALES real re-procesada en la base de datos** (`scripts/reprocesar_ci_cordales.ts`, idempotente): PDF aplanado (12 campos → 0) y **mapeo de 13 huecos** guardado — los 9 de la ronda 23 más fecha partida día/mes/año, población y **motivo** (campo clínico nuevo, opcional: «Motivo de la extracción», cierra el blanco «extracción_____»). Muestra actualizada en `download/CI-CORDALES_relleno_muestra.pdf`.

### 24.2 Verificación (14-dic-2026)
- **Unidad: 130/130 tests** (123 previos + 7 netos: bloque del formulario clásico reescrito — doctor ×2, tutor en el renglón siguiente, fecha partida con sub-claves, campos clínicos con y sin acento y guardarrayas de falsos positivos —, integración pdf-lib→pdf.js→detección→relleno→relectura del CI clásico completo, y `tests/preprocesadoPlantilla.test.ts`: sin formulario, con AcroForm que se aplana y relee sin campos, escaneo sin texto). TypeScript limpio y **build de producción OK** (`serverExternalPackages: ['pdfjs-dist']` para su import en servidor).
- **E2E sobre servidor de producción local** (`next start` + PostgreSQL real): login GESTOR → subir el PDF real del cliente → **201 con 13 huecos auto-guardados, 12 campos aplanados, informe en BD y PDF servido ya plano** (61125 bytes, 0 campos) → listado con `informeDeteccion` → **reemplazo con campos clínicos en la misma petición → 13 huecos y versión 2** → limpieza sin residuos.
- **Verificación visual con modelo de visión** del PDF de muestra relleno: «caries profunda» en el blanco del motivo, línea de fecha «Zaragoza, 14 de diciembre de 2026» repartida sin pisar el impreso, ningún solape con etiquetas (D./Dña., D.N.I., pieza, Dr.), documento limpio y legible.

## 25. SISTEMA DE TRATAMIENTO DEL DOCUMENTO: la plantilla se transforma al estándar de la app al subirla (14-dic-2026, noche)

Petición del cliente: *«como estas plantillas van a estar un estándar, bien vale dejarlas correctas para que la app las trate correctamente. No importa que cambien algo: subir el archivo y que la app tenga un sistema, dentro de la sección consentimientos, que lo trate y lo guarde correctamente para que detecte huecos y los rellene»*.

La sección 24 dejaba el PDF «plano» (sin formulario) y proponía los huecos leyendo su texto. Faltaba lo que el cliente pide ahora: **transformar el documento a la forma estándar de la app** para que la detección y el relleno sean deterministas también cuando el blanco NO es una ristra «____» impresa — y verificarlo.

### 25.1 Qué se ha construido
- **Nuevo módulo puro `src/lib/blancosPdf.ts`** (la caja de herramientas del tratamiento, sin pdf-lib/pdf.js: probable en vitest):
  - Tipos de **blanco** del documento: `formulario` (campo AcroForm vacío) y `linea` (línea de relleno vectorial), con filtrado contra el texto impreso, ristras **virtuales** para la detección, **normalización** de ristras de puntos/rayas, **plan de estampado**, **firma sobre línea** y atribución de **orígenes**.
- **Pipeline de tratamiento completo** (`preprocesadoPlantilla.ts` reescrito, fases A–F, todas a prueba de fallos):
  - **A. COSECHA del AcroForm antes de aplanar** (pdf-lib): cada campo de texto VACÍO deja su **rectángulo exacto** como blanco (posición del dato sin heurísticas) y su nombre se clasifica contra el diccionario (separando camelCase: «DDña» → Dña → nombre del paciente).
  - **B. APLANADO/RETIRADA**: si `flatten()` falla (campos sin apariencia), se **retiran los widgets vacíos** de las páginas en su lugar — el documento queda limpio igualmente.
  - **C. ANÁLISIS pdf.js ampliado**: además de la capa de texto, se recorre el **operator list** de cada página (con seguimiento de la matriz de transformación y del grosor de línea) para extraer las **líneas de relleno vectoriales** — el clásico «Nombre: ____________» cuya ristra es un trazo, invisible para la detección de texto.
  - **D. BLANCOS**: formulario + líneas **con etiqueta al lado** (los separadores y bordes sueltos jamás se convierten); la **línea de firma clásica** (trazo con «Firma del Paciente» DEBAJO) se reconoce y se **conserva intacta**.
  - **E. DETECCIÓN CON RISTRAS VIRTUALES**: cada blanco se inyecta en la capa de texto como si fuera una ristra impresa «____» (con etiqueta virtual si el nombre del campo insinúa el dato y no hay etiqueta impresa) y la detección de siempre — diccionario + campos clínicos + colisiones — propone los huecos con la misma maquinaria. La propuesta de firma sobre la línea real **sustituye** a la desplazada por etiqueta.
  - **F. ESTANDARIZACIÓN + VERIFICACIÓN**: cada blanco se convierte en una **ristra real «____»** dibujada en el PDF (misma posición y ancho; la línea original se tapa) y las ristras impresas de puntos «.....» o rayas «-----» se reescriben igual; después se **relee el PDF y se verifica** que cada ristra estampada está exactamente en su sitio (`informeDeteccion.verificados`).
- **Informe de detección ampliado** (campos opcionales, compatibles con informes antiguos): `origenes` (cuántas propuestas vienen de ristras impresas / formulario / línea), `normalizados` y `verificados`.
- **Nuevo endpoint `POST /api/consentimientos/plantillas/[id]/reprocesar`** (solo GESTOR): re-trata el documento **ya guardado** con el sistema actual sin volver a subirlo (aplanado, blancos→ristras, re-detección, verificación). Evento de auditoría `CONSENT_PLANTILLA_REPROCESADA` (dado de alta en catálogo y panel).
- **UI (Gestor → Consentimientos → Plantillas)**: la cabecera y el formulario de alta explican el sistema («la app lo trata automáticamente al subirlo… no importa si el aspecto cambia un poco»); el aviso tras subir/reemplazar detalla huecos, aplanados, normalizados y **ristras verificadas**; cada plantilla gana el botón **«Re-tratar»** y el distintivo **«✓ n/n verificadas»** (verde/ámbar) cuando el tratamiento estampó ristras.
- **Relleno corregido**: la edad se estampa **solo con el número** («de 41 años», sin el «41 años años» que salía en los CI clásicos con «años» impreso tras el blanco) y las sub-claves de fecha parten con **+2 pt** para no pegarse al «de» impreso.

### 25.2 Verificación (14-dic-2026, noche)
- **Unidad: 146/146 tests** (130 previos + 16 netos: `tests/blancosPdf.test.ts` — ristras de puntos, filtrado contra impreso (redundancia Word, pisado de texto, dedupe campo+línea), etiqueta al lado, inyección virtual con nombre clasificado, línea de firma (paciente sí, dentista no, dedupe), plan de estampado y orígenes — y `tests/preprocesadoPlantilla.test.ts` ampliado: **campos de formulario sin ristra impresa → 2 ristras estampadas y verificadas 2/2**, **líneas vectoriales → ristra sobre la línea + firma sobre su trazo + separador intacto (1/1)**, **puntos «....» → «____» verificados 1/1**). TypeScript y ESLint limpios.
- **CI-CORDALES real re-tratada** (script y botón «Re-tratar»): **13/13 huecos idénticos al mapeo revisado a mano en la sección 23** — el sistema es determinista sobre la plantilla real (origen: 13 ristras impresas; el documento ya era estándar, nada que estampar).
- **PDF consolidado de muestra regenerado** (`download/CI-CORDALES_relleno_muestra.pdf`, con firma y constancia) y **verificado visualmente con modelo de visión**: «de 41 años» sin duplicar, «Zaragoza, 14 de diciembre de 2026» con espacio tras cada «de», firma visible junto a «Firma del Paciente», constancia completa con código CI-DEMO-01, **cero solapes** en las dos páginas.
- **Navegador real**: login GESTOR → sección Plantillas con el nuevo texto y el botón «Re-tratar» → clic sobre CI-CORDALES → «re-tratada: 13 hueco(s) detectados» con evento en el log de auditoría.
- **E2E de regresión completa sobre build de producción** (`next build` OK + servidor standalone + PostgreSQL real): **50/50 OK** — login/sesiones/middleware, clínicas, pacientes, citas con solapes y cierres, odontograma, notas, tetoque, presupuestos con traspaso a agenda, cobros, stock, operativa, auditoría, profesional nuevo con permisos y clínica principal — nada roto por el sistema de tratamiento.

## 26. CATÁLOGO + INVENTARIO + FACTURACIÓN + PROCESO: cuatro módulos nuevos alimentados por el catálogo (14-dic-2026)

Petición del cliente: *«se genera otra sección que se llama CATÁLOGO. En ella están todas las cosas que se hacen en la clínica, empastes, cirugías… al detalle y con una serie de datos como el coste, materiales… De aquí se alimentará presupuesto, facturación, inventarios… También crea a modo sencillo ahora INVENTARIO, FACTURACION, PROCESO»*.

### 26.1 Qué se ha construido

**Migración `20261214140000_catalogo_inventario_facturacion_proceso`** (100% aditiva):
- `PrestacionCatalogo`: cada cosa que se hace en la clínica — código (`CAT-0001`), nombre, categoría (Empastes, Higiene, Cirugía, Endodoncia, Prótesis, Implantes, Ortodoncia, Estética, Radiología, Urgencias, Otros), descripción, precio, coste interno de materiales, duración por sesión, sesiones estimadas, si requiere laboratorio, **materiales que consume** (JSON: artículo de inventario + cantidad + unidad) y notas internas.
- `ItemStock` ampliado: `unidad` (ud/caja/ml/g/frasco), `precioUnitario` (coste de compra) y `proveedor` — el inventario ahora sabe cuánto vale el stock.
- `MovimientoStock`: **cada cambio de cantidad deja huella** (ENTRADA/SALIDA/AJUSTE) con motivo, autor y fecha. Un artículo con movimientos no se puede borrar (trazabilidad): se ajusta a cero.
- `Factura` + `LineaFactura`: número (`FAC-2026-0001`), paciente, presupuesto de origen opcional, base, IVA (0 por defecto: servicios odontológicos exentos), total, estados BORRADOR → EMITIDA → PAGADA / ANULADA con fecha de cobro.
- `ProcesoTratamiento` + `ItemProceso`: el plan clínico de un paciente (`PROC-2026-0001`), cada paso nace del catálogo (snapshot inmutable de nombre/código/precio) o es libre, con pieza dental, orden y estado PENDIENTE → EN_CURSO → REALIZADO; el proceso tiene estados ACTIVO/PAUSADO/FINALIZADO/CANCELADO y responsable clínico.

**Las cuatro secciones** (rutas nuevas `/catalogo`, `/inventario`, `/facturacion`, `/proceso`, en el menú del GESTOR y otorgables a profesionales desde Profesionales → permisos, con autorización real por endpoint en `autorizarPeticionApi`):
- **CATÁLOGO**: CRUD completo, filtro por categoría, búsqueda, resumen (activas, precio medio, categorías, con materiales enlazados), activar/desactivar (nunca se borra: los procesos ya creados apuntan a la prestación) y **editor de materiales** que enlaza cada prestación con artículos del inventario.
- **INVENTARIO**: artículos con alerta de bajo mínimo y valor de stock, alta/edición, **registro de movimientos** (entrada de compra, salida de consumo, ajuste de recuento con diferencias negativas) e **historial por artículo**. Las salidas imposibles (más de lo que hay) se rechazan con mensaje claro.
- **PROCESO**: crear el plan eligiendo paciente, título y prestaciones del catálogo (o pasos libres), barra de progreso por proceso, avance paso a paso (Empezar / Realizada / volver), y acciones Pausar/Reanudar/Finalizar/Cancelar/Reabrir.
- **FACTURACIÓN**: factura nueva con líneas del catálogo o libres con IVA e importe en vivo, filtro por estado, Emitir/Cobrada/Anular, detalle de líneas y resumen facturado/cobrado/pendiente. También **facturar un presupuesto entero en un clic** (sin poder duplicarlo).

**La integración pedida — «de aquí se alimentará…»**:
- **PRESUPUESTOS**: el formulario pasa de 1 línea fija a **multilínea con selector del catálogo** (concepto y precio automáticos, editable) o líneas libres; código automático si se deja vacío.
- **PROCESO → INVENTARIO**: al marcar un paso **REALIZADO**, la API descuenta del stock los materiales enlazados de la prestación (transacción: stock + movimiento SALIDA con motivo «Consumo en PROC-XXXX: …»). Si falta stock no bloquea la clínica: descuenta lo que hay y **devuelve avisos** que la UI muestra en ámbar.
- **PROCESO → solito**: cuando todos los pasos están realizados, el proceso pasa a FINALIZADO automáticamente.
- **FACTURACIÓN ← PRESUPUESTO/CATÁLOGO**: las líneas guardan el `prestacionCodigo` snapshot y una factura por presupuesto (control de duplicados).
- **Todo auditable**: acciones nuevas en el catálogo de auditoría (`CATALOGO_CREADO/ACTUALIZADO/DESACTIVADO`, `INVENTARIO_CREADO/ACTUALIZADO/MOVIMIENTO`, `FACTURA_CREADA/ESTADO`, `PROCESO_CREADO/ESTADO/ITEM_REALIZADO`) con etiquetas legibles en el panel GESTOR → Auditoría.

**Seed ampliado** (idempotente): **27 prestaciones** reales de clínica dental (empastes por caras, higiene, cordales simple/quirúrgica, endodoncias, coronas, prótesis, implantes, ortodoncia, carillas, blanqueamiento, radiología, urgencias) con **12 artículos de inventario** ya enlazados como materiales. **Precios orientativos de mercado, marcados como tales**: la clínica los ajusta a sus tarifas reales desde la propia sección.

### 26.2 Verificación (14-dic-2026)
- **Unidad: 146/146 tests** previos siguen OK (nada roto), TypeScript y ESLint limpios.
- **E2E completo sobre la app corriendo** (`scripts/smoke_e2e_catalogo.py`, 29/29 OK): login → catálogo 27 del seed + crear + desactivar → inventario con entrada +50, **salida imposible rechazada**, historial de movimientos → proceso con 2 prestaciones del catálogo + 1 libre (total 145 €) → paso EN_CURSO → **REALIZADO descuenta 2 guantes del stock y deja el movimiento SALIDA con el código del proceso en el motivo** → factura 60 € con línea del catálogo → EMITIDA → PAGADA con fecha → **facturar presupuesto (55 €) sin poder duplicarlo** → `/api/catalogo` sin sesión → 401 → **las 8 acciones nuevas presentes en la auditoría**.
- **Navegador real (Chrome)**: las 4 secciones renderizan (27 filas en catálogo, 13 artículos en inventario, 6 facturas, tarjetas de proceso con progreso), el menú lateral muestra Catálogo/Proceso/Facturación/Inventario, el selector del catálogo en Presupuestos ofrece las 27 prestaciones, **clic en «Realizada» de un paso funciona** (1/3, 33 %) y la consola queda sin errores. Capturas: `download/seccion_catalogo.png`, `seccion_inventario.png`, `seccion_facturacion.png`, `seccion_proceso.png`.

---

## 27. Borrado definitivo de cuentas + aclaración de permisos del gestor (14-dic-2026, noche)

**Motivo.** El panel de Profesionales acumulaba cuentas inactivas de pruebas E2E («E2E22 Auditor Prueba») sin forma de eliminarlas: el botón ✕ solo desactivaba, y el flujo de verificación de auditoría dejaba una cuenta desactivada por ejecución. Además, las secciones marcadas en un profesional no aparecían en su menú hasta que volvía a iniciar sesión (la cookie congelaba los permisos 7 días), y en las tarjetas de gestor los botones de secciones inducían a error (un gestor ve siempre TODAS las secciones, no depende de los botones).

**Ahora:**
- `DELETE /api/usuarios?id=…&modo=borrar` (solo GESTOR): **elimina la cuenta definitivamente** del listado y del login. Protecciones: no la propia cuenta en uso, no el último gestor activo, y se rechaza si arrastra datos de RRHH (contratos, horarios, fichajes o vacaciones) que se borrarían en cascada — esas cuentas se desactivan. El **rastro de auditoría sobrevive** (claves a NULL, RGPD) y se registra `USUARIO_ELIMINADO` (nueva acción en el catálogo y en las etiquetas del panel).
- Panel de Profesionales: las cuentas inactivas muestran **«Borrar»** (junto a ↺ Reactivar) con confirmación; las tarjetas de **gestor** muestran «Rol gestor: acceso siempre a TODAS las secciones» en lugar de los botones; las tarjetas de profesionales indican que los cambios de secciones se aplican al instante (sin cerrar sesión).
- `scripts/verificar_auditoria.py`: la limpieza elimina ya sus cuentas de prueba (`modo=borrar`) en vez de desactivarlas, y arrastra los residuos de ejecuciones anteriores.

**Verificación:** tsc OK; 147/147 tests; E2E local en :3100 (alta → borrado → listado sin la cuenta → evento `USUARIO_ELIMINADO` filtrable en auditoría); limpieza de residuos E2E22 en producción.

## 28. Ficha del paciente al nivel del software anterior + su catálogo (19-dic-2026)

**Motivo.** El cliente enseñó la ficha de su software anterior (capturas del 17 y 18 de diciembre): formulario con *Nombre, Apellidos, Fecha nacimiento, DNI, Seguro médico, Email, Teléfono, Dirección, Localidad, Provincia, Código postal, Observaciones*; panel **«Latest Procedures»** con el historial de tratamientos; pestañas **Tratamientos / Plan de Tratamientos / Presupuestos**; **«Notas de Salud»** con *Reclamaciones* y *Alergias*; y el botón **«Imprimir Plan»*. También mostró el vídeo de su catálogo de **Procedimientos** (Consulta, Revisiones, CBCT ambas arcadas / una arcada / sectorial, telerradiografía, coronas acrílica / metal / composite, endodoncias uni / bi / multirradicular y temporal, prótesis de resina, ataches, blanqueamiento interno…). Esta sección trae todo eso a la app.

### 28.1 Qué se ha construido

**Migración `20261219100000_paciente_direccion_seguro_notas`** (100 % aditiva): `Paciente` gana `provincia`, `codigoPostal`, `seguroMedico`, `observaciones` y `reclamaciones`.

**API**: `POST /api/pacientes` acepta los campos nuevos en el alta; `GET /api/pacientes` los devuelve; `PATCH /api/pacientes/[id]` los edita (y ahora también `antecedentesMed`, que antes solo se podía poner en el alta); la ficha `GET /api/pacientes/[id]/clinica` añade:
- **`ultimosTratamientos`** (panel «Latest Procedures»): últimas citas COMPLETADA (con horario inicio-fin y médico) + pasos de proceso REALIZADO con su fecha real, fusionados y ordenados de lo más reciente a lo más antiguo (máx. 25).
- **`procesos`**: los procesos de tratamiento del paciente con sus pasos (nombre, código de catálogo, pieza, estado, precio y fecha de realización) para el plan.

**Ficha del paciente (Pacientes → entrar en la ficha)**, cuatro bloques nuevos:
- **«Dirección y datos de la ficha»**: dirección, localidad, provincia, código postal, seguro médico y observaciones, guardables sin salir de la ficha (se auditan como PACIENTE_EDITADO).
- **«Notas de salud»** (rojo, como lo importante que es): alergias, antecedentes médicos, medicación y **reclamaciones**, editables y guardables al momento.
- **«Últimos tratamientos»**: el «Latest Procedures» del software anterior — fecha, horario y nombre de cada tratamiento realizado.
- **«Plan de tratamientos»**: las tarjetas de los procesos del paciente con estado, profesional, progreso (barra verde) y cada paso con su marca ✓; botón **«🖨 Imprimir Plan»** que abre una ventana limpia lista para imprimir o guardar en PDF (cabecera con paciente/historia/DNI/nacimiento/alergias, tabla por proceso con precios y total, y últimos tratamientos).
- La **cabecera** de la ficha muestra ahora el seguro médico y la dirección completa; el **alta en padrón** y el **modal de edición** (lápiz) incluyen todos los campos nuevos.

**Catálogo — 20 prestaciones del software anterior** (`CAT-0100`…`CAT-0130`, seed idempotente): Consulta/Valoración, Revisión, Revisión postcirugía, Ortodoncia/Ortopedia (control), Estudio radiológico 3D (CBCT) ambas arcadas / una sola arcada / sectorial, Escáner intraoral, Telerradiografía lateral, Gran reconstrucción, Corona acrílica / metal / composite, Pin y muñón de anclaje, Endodoncia birradicular y en diente temporal, Prótesis parcial resina superior e inferior, Ataches y Blanqueamiento interno por sesión. Mismos nombres que usaban a diario; precios orientativos ajustables desde la sección. («Obturación», «Radiografía intraoral» y «Extracción simple» ya existían como Empaste composite / Radiografía periapical / CAT-0020.)

### 28.2 Verificación (19-dic-2026)
- TypeScript y ESLint limpios; **147/147 tests** de unidad.
- **E2E ficha ampliada 39/39** (`scripts/e2e_ficha_ampliada.py`): alta con provincia/CP/seguro/observaciones/reclamaciones → padrón los devuelve → PATCH los cambia y persiste → ficha con campos nuevos → cita COMPLETADA aparece en últimos tratamientos → proceso con paso del catálogo nuevo → REALIZADO aparece en últimos tratamientos y el plan muestra progreso → limpieza.
- **Regresión catálogo→inventario→proceso→facturación 30/30** (smoke test actualizado a las 47 prestaciones del seed).
- **Navegador real (Chromium)**: los 6 bloques nuevos visibles, guardar dirección y notas de salud desde la ficha funciona, el catálogo muestra las 20 nuevas, la **ventana de «Imprimir Plan» abre con la tabla del proceso real** y la consola queda sin errores de la app. Capturas: `download/ficha_bloques_nuevos.png`, `ficha_notas_salud.png`, `catalogo_prestaciones_antiguas.png`.
- **Despliegue a PRODUCCIÓN** (`dpl_EobTZeua26PZQRr64cx9rBmL8n6k`, READY en 45 s, 19-dic-2026): la migración `20261219100000` se aplicó sola en el build (`vercel-build.sh` → `prisma migrate deploy` contra Neon), y las **20 prestaciones del software anterior se importaron por API** (`scripts/importar_catalogo_produccion.py`) — producción partía con el catálogo vacío, así que ahora tiene exactamente los procedimientos que la clínica usaba a diario. **E2E contra producción 16/16** (`scripts/e2e_ficha_produccion.py`): catálogo nuevo visible, alta con provincia/CP/seguro/observaciones/reclamaciones, ficha con los campos nuevos, cita COMPLETADA y paso REALIZADO apareciendo en «Últimos tratamientos», plan del proceso en la ficha y limpieza del paciente de prueba. Capturas: `download/ficha_produccion_bloques_nuevos.png`, `catalogo_produccion_antiguo.png`.

---

## 29. El gestor ve TODAS las secciones, incluida Pacientes (23-dic-2026)

**Motivo.** Petición del cliente: *«que el gestor vea todas las secciones incluido pacientes»*. El menú lateral del gestor solo enseñaba 10 enlaces (las 5 pestañas del panel + Catálogo/Proceso/Facturación/Inventario/Agenda): faltaban **Pacientes, Presupuestos y Operativa**, aunque el servidor siempre le dejó entrar en todo (`autorizarPeticionApi` pasa a GESTOR en cualquier sección, `GuardiaPermisos` también) y la ficha de Profesionales ya prometía «Rol gestor: acceso siempre a TODAS las secciones» — era un hueco solo de navegación.

**Ahora:**
- **Menú lateral del gestor con 13 enlaces** (`GESTOR_NAV_LINKS` en SidebarNav): Clínicas, Profesionales, Calendario, Consentimientos, Auditoría + Agenda, **Pacientes**, **Presupuestos**, Proceso, Catálogo, Facturación, Inventario, **Operativa** (las 8 operativas en el mismo orden que el menú del profesional). «Pacientes» abre el padrón real (`/pacientes`), entra en la ficha completa (`/pacientes/[id]`, la misma de los profesionales) y queda marcado activo en ambas.
- El panel `/gestor` ya tenía pestañas internas `agenda` y `pacientes` (el flujo agenda → ficha del panel se mantiene intacto); las pestañas `presupuestos` y `operativa`, que eran dos placeholders vacíos («Sección Presupuestos.»), ahora **redirigen a sus páginas reales** (`/presupuestos`, `/operativa`) para que cualquier marcador o enlace antiguo caiga en la sección de verdad.
- **Sin cambios de permisos**: los profesionales siguen viendo solo sus secciones marcadas (regresión verificada).

**Verificación (23-dic-2026):** TypeScript y ESLint limpios; **147/147 tests**; **E2E local sobre build de producción con PostgreSQL real** (`scripts/verificar_gestor_todas_secciones.py`, TODO OK): las 13 secciones presentes en el menú, padrón y ficha de paciente abiertos como gestor (paciente de prueba E2Pac creado y borrado), página real de Presupuestos, redirección de los placeholders antiguos, profesional de prueba creado con solo «agenda» viendo únicamente Agenda, y consola sin errores; capturas verificadas visualmente (`download/gestor_menu_todas_secciones.png`, `gestor_pacientes_ficha.png`). **Despliegue a PRODUCCIÓN `dpl_7caSQzA379zRZdPDR7KwqyYKcHdi`** (READY en 45 s) y verificación en producción **solo lectura** (`scripts/verificar_gestor_produccion.py`): las 13 secciones en el menú del gestor real y el padrón cargando con los pacientes de la clínica.

---

## 30. Sección aislada CONSENTIMIENTOS: conversor con reemplazo de identidad + BD por clínica con versionado, enlace por tratamiento y trazabilidad (27-dic-2026)

**Motivo.** Petición del cliente: crear la sección aislada «Consentimientos», accesible por permiso de clínica/rol desde el menú único, **sin duplicar sidebars ni modificar Agenda Planificada, Pacientes, Presupuestos o Facturación salvo el selector de enlace por tratamiento**. Dentro: (1) un conversor que sube el documento de origen (PDF/imagen/DOCX), extrae su texto y reemplaza automáticamente la identidad (logo, nombre, razón social, CIF, dirección, contacto) por los datos de la clínica activa sin reescribir el texto clínico, con diff y vista previa editable antes de guardar; (2) una BD por `clinicaId` con versionado y estado borrador/vigente/archivado más asignación a tratamiento(s) específico(s); (3) trazabilidad de quién adaptó cada versión y cuándo, y el vínculo preparado para adjuntar el snapshot al paciente/cita.

**Ahora:**

- **Permiso de sección nuevo `consentimientos`** (`firmaSesion.ts` → `SeccionApp`/`TODAS_LAS_SECCIONES`): el gestor lo ve siempre; los profesionales solo si se lo marcan en Profesionales («Consentimientos (BD)», ya en la lista de secciones). La página `/consentimientos` se sirve dentro del menú único (mismo layout/sidebar, sin sidebars nuevos); `GuardiaPermisos` la protege en cliente y `autorizarPeticionApi` en servidor. La entrada antigua del gestor («Consentimientos · Plantillas», las plantillas PDF de firma en tablet) pasa a llamarse **«Plantillas de firma · Tablet»** para no confundirla con la nueva **«Consentimientos · BD clínica»**.
- **Modelo de datos (migración aditiva `20261227120000_consentimientos_bd`):**
  - `Clinica` + `razonSocial`, `cif`, `email`, `logoUrl` (nullable): la identidad fiscal/de contacto que usa el conversor. Se editan en el propio panel «Identidad de la clínica activa» de la sección (solo GESTOR); nombre/dirección/teléfono siguen editándose en Clínicas.
  - Tabla **`ConsentimientoClinico`**: una fila por VERSIÓN — terna única `(clinicaId, nombre, version)`, `estado` BORRADOR/VIGENTE/ARCHIVADO, archivo original en BYTEA (`archivoData`/`archivoNombre`/`archivoTipo`), `textoOriginal` extraído, `textoAdaptado`, `cambiosIdentidad` (JSONB con cada reemplazo y sus ocurrencias), `tratamientos` (JSONB snapshot `[{id, codigo, nombre}]` del catálogo: el selector de enlace por tratamiento), `adaptadoPorId`/`adaptadoAt` (trazabilidad) y `vinculoPreparado` (JSONB con el vínculo paciente/cita listo para el snapshot).
- **Conversor** (`/api/consentimientos/bd/analizar` + modal de la UI):
  - Subida PDF (capa de texto con pdf.js, la misma del lector de plantillas), **DOCX** (lector ZIP propio + inflate de `word/document.xml`, sin dependencias nuevas) e imagen (se guarda el original; sin OCR, la app lo avisa y el texto se pega a mano). Detección del tipo real por magic bytes, límite 5 MB.
  - **Detección de identidad de origen** (`consentimientosBd.ts`): CIF/NIF con formato español (se excluyen los NIF de persona, que en un consentimiento son del paciente), teléfonos, emails, webs, líneas de dirección con tipo de vía y líneas de nombre/razón social. Cada ristra se propone con su reemplazo de la clínica activa; el gestor puede desmarcar, editar o añadir pares manuales.
  - **El texto clínico queda intacto**: `aplicarReemplazos` solo sustituye las ristras marcadas (ordenadas de la más larga a la más corta); el diff línea a línea (LCS) original vs adaptado se muestra en dos columnas con el tramo cambiado resaltado, y la vista previa es editable (si se edita a mano, queda anotado y se puede recalcular).
- **Ciclo de vida y versionado** (`/api/consentimientos/bd` + `[id]` + `[id]/nueva-version`): alta como v1 BORRADOR (o VIGENTE directo), transiciones válidas BORRADOR↔VIGENTE→ARCHIVADO con recuperación; al publicar una versión, la anterior VIGENTE de la cadena **se archiva sola** (solo puede haber una vigente); «Nueva versión» clona archivo, textos, cambios y tratamientos como v2+ en BORRADOR con la trazabilidad del autor. Nombre repetido → 409 que invita a usar «Nueva versión».
- **Trazabilidad RGPD:** quién adaptó cada versión y cuándo, listado de reemplazos de identidad aplicados, descarga del archivo original auditada, y 6 acciones nuevas en el registro de auditoría (`CONSENT_BD_CREADO/ACTUALIZADO/VERSION_CREADA/IDENTIDAD_ACTUALIZADA/VINCULO_PREPARADO/ARCHIVO_DESCARGADO`) con su etiqueta en el panel de Auditoría.
- **Vínculo preparado para el snapshot** (`[id]/vinculo`): sobre una versión VIGENTE se elige paciente (buscador del padrón, respeta la regla multiclínica de acceso a pacientes) y opcionalmente su cita próxima; queda grabado `vinculoPreparado` (quién lo preparó, cuándo, `snapshotPendiente`) listo para que el flujo de firma adjunte el snapshot al paciente/cita — sin tocar la ficha del paciente ni la agenda.
- **Aislamiento respetado:** Agenda Planificada, Pacientes, Presupuestos y Facturación quedan intactas; el único punto de contacto con ellas es el selector de enlace por tratamiento, que vive dentro de la sección y lee el catálogo existente.
- **Corrección lateral en el login** (bug preexistente que salió al probar la sección): el desplegable de cuentas envía «nombre + apellidos» pero el login solo comparaba `nombre`; ahora acepta ambas formas (cuentas con apellidos como las de prueba podían quedarse fuera).

**Verificación (27-dic-2026):** TypeScript y ESLint limpios; **172/172 tests** de unidad (25 nuevos de detección de identidad, reemplazos, diff, estados, tratamientos, magic bytes y lector DOCX con un ZIP real construido en el test); **E2E nuevo 44/44** (`scripts/smoke_consentimientos_bd.py`, sobre PostgreSQL real): análisis DOCX y del PDF real CI-CORDALES, detección completa de identidad, alta v1 BORRADOR con 2 tratamientos enlazados, 409 por nombre repetido, transiciones de estado (incluido el archivado automático de v1 al publicar v2), historial de 2 versiones, vínculo preparado con paciente+cita, descarga byte a byte del original, y permisos (401 sin sesión, 403 sin sección, 403 clínica ajena, 200 en la propia, PATCH de identidad solo GESTOR) con las acciones en el registro de auditoría; **regresión completa del smoke original 50/50**; navegador real (Chromium): menú único con la nueva entrada, conversor completo subiendo un DOCX desde el propio navegador (diff y guardado), publicación, vínculo del profesional con permiso y pantalla de acceso restringido para el que no lo tiene. Capturas: `download/seccion_consentimientos_listado.png`, `seccion_consentimientos_detalle.png`, `seccion_consentimientos_diff_detalle.png`, `conversor_paso2_reemplazos.png`, `conversor_vista_previa_editable.png`, `seccion_consentimientos_profesional.png`, `seccion_consentimientos_sin_permiso.png`.

**Despliegue a PRODUCCIÓN (`dpl_H7uEq2kDsvMoCYk2DRuTXuDwR9dZ`, READY en 45 s, 27-dic-2026):** la migración `20261227120000_consentimientos_bd` se aplicó sola en el build (`vercel-build.sh` → `prisma migrate deploy` contra Neon por la conexión directa). Nota: un despliegue previo del 26-dic (`dpl_8d1UHmjJYHZRSr22xJwFFvob3j56`) resultó ser un *redeploy* del build de la sección 29 y NO incluía esta sección (detectado: menú con etiquetas antiguas y `/consentimientos` → 404); este `dpl_H7uEq2kDsvMoCYk2DRuTXuDwR9dZ` es el primero que lleva la sección completa. **Verificación en producción (solo lectura, `scripts/verificar_consentimientos_produccion.py`, TODO OK):** API sin sesión → 401, `/consentimientos` sin sesión redirige al login, menú del gestor con las 14 entradas («Consentimientos · BD clínica» y «Plantillas de firma · Tablet» renombrada), página de la sección cargando con el panel «Identidad de la clínica activa» (columnas nuevas de `Clinica` presentes), `GET /api/consentimientos/bd?clinicaId=…` → 200 (tabla `ConsentimientoClinico` operativa) e `identidad` → 200 con la clínica real de Zaragoza-Madrid. Captura: `download/produccion_consentimientos_gestor.png`. Sin datos tocados: verificación 100 % de lectura.

---

## 31. Consentimientos: BD COMÚN de la EMPRESA con TICKS por clínica e identidad única (27-dic-2026, tarde)

**Motivo.** Petición del cliente: *«no vamos a adaptar cada consentimiento por clínica ya que todas pertenecen a la misma empresa; lo que hacemos es que en la base de datos de los consentimientos marcaremos de alguna forma si sirven para cada clínica con un tic; la idea es subir el original, la app lo adapta, lo guarda en base de datos»*. La sección 30 había montado la BD **por clínica** (una adaptación distinta por clínica y una identidad por clínica): sobraba trabajo para una empresa única.

**Ahora:**

- **BD única para toda la empresa** (migración `20261227130000_consentimientos_global`): `ConsentimientoClinico` pierde `clinicaId` y la unicidad de la cadena pasa a ser `(nombre, version)` global. Cada VERSIÓN lleva `clinicas` JSONB, el snapshot de **tics** `[{id, codigo, nombre}]` de las clínicas donde sirve. La migración es conservadora: los documentos existentes heredan el tic de su clínica original (siguen sirviendo exactamente donde servían).
- **Identidad de la EMPRESA única** (tabla nueva `IdentidadEmpresa`, fila única `id='empresa'`): nombre comercial, razón social, CIF, dirección, ciudad, teléfono, email y logo que el conversor imprime al reemplazar la identidad del documento de origen. Se inicializa con los datos de la primera clínica (y con la identidad fiscal que pudiera haberse guardado en `Clinica`, que se retira de ahí). El panel de la sección pasa de «Identidad de la clínica activa» a **«Identidad de la empresa»** (solo GESTOR la edita), y desaparece el selector de clínica de la cabecera: la sección ya no depende de la clínica activa.
- **Flujo pedido**: subir el original → la app extrae el texto y propone los reemplazos con la identidad de la empresa (el texto clínico intacto, diff y vista previa editable) → se guarda UNA vez en la BD común. En el conversor (paso 2) y en el detalle del documento hay un bloque **«Clínicas donde sirve (tics)»**: botones de tic por clínica, todas marcadas por defecto (lo habitual al ser la misma empresa), ajustables en cualquier momento con «Guardar clínicas». «Nueva versión» hereda los tics (y los tratamientos y el archivo) de la versión anterior.
- **El listado** muestra en cada documento los chips verdes `✓ ZGM`-style de las clínicas donde sirve (más el filtro «Todas las clínicas / …»), junto a los chips de tratamientos de siempre.
- **Permisos**: la sección sigue controlada por el permiso «Consentimientos (BD empresa)»; un PROFESIONAL con la sección solo ve las versiones que sirven en alguna de SUS clínicas permitidas (los tics filtran; el GESTOR ve todo). El vínculo del snapshot paciente/cita mantiene la regla multiclínica de acceso a pacientes. Los tics se validan contra las clínicas existentes (400 si alguno dejó de existir).
- **Auditoría**: `CONSENT_BD_IDENTIDAD_ACTUALIZADA` pasa a referirse a `IdentidadEmpresa` («Identidad de la empresa actualizada»); el alta registra «sirve en N clínica(s)» y el PATCH de tics deja constancia de en qué clínicas queda cada versión.

**Verificación (27-dic-2026, tarde):** TypeScript y ESLint limpios; **176/176 tests** de unidad (4 nuevos de `normalizarClinicas`: snapshot contra clínicas existentes, deduplicación, tic inexistente → error, lista vacía admitida); **E2E reescrito 52/52** (`scripts/smoke_consentimientos_bd.py`, sobre build de producción local con PostgreSQL real): identidad de empresa única (GET sin parámetros, PATCH completo, 403 para profesionales), conversor sin `clinicaId` proponiendo los datos de la EMPRESA, alta en la BD común con tics ZGM+CRT (y no ZGC), 409 por nombre repetido, 400 por tic de clínica inexistente, transiciones de estado, **PATCH de tics** (restringir a una clínica y volver), nueva versión heredando archivo+tratamientos+tics, archivado automático de v1, vínculo paciente/cita, descarga byte a byte y **permisos con tics que filtran** (auxiliar de CRT con tic VE el documento; profesional de ZGC sin tic NO lo ve; sin sección → 403); **regresión del smoke original de catálogo→inventario→proceso→facturación completa OK**; navegador real (Chromium): menú «Consentimientos · BD empresa», sección con «BD COMÚN DE LA EMPRESA» e «Identidad de la empresa» con los datos guardados, chips de tics en el listado, bloque «CLÍNICAS DONDE SIRVE» en el detalle, conversor con tics en el paso 2 y consola limpia (el único 401 es la sonda `/api/auth/sesion` del login, esperado). Capturas: `download/seccion_consentimientos_bd_empresa.png`, `consentimientos_tics_detalle.png`, `conversor_tics_clinicas.png`.

**Despliegue a PRODUCCIÓN (`dpl_7ssLS9UdrDmLHopxGDcvnU2CfddV`, READY en 45 s, 27-dic-2026):** la migración `20261227130000_consentimientos_global` se aplicó sola en el build (conexión directa de Neon). **Verificación en producción (solo lectura, `scripts/verificar_consentimientos_produccion.py`, TODO OK):** API sin sesión → 401, redirección al login, menú del gestor con «Consentimientos · BD empresa», sección cargando con «BD COMÚN DE LA EMPRESA» y panel «Identidad de la empresa», `GET /api/consentimientos/bd` sin `clinicaId` → 200 devolviendo las 3 clínicas (para los tics) y la identidad de empresa, e `/identidad` → 200. Captura: `download/produccion_consentimientos_bd_empresa.png`. Verificación 100 % de lectura: ningún dato real tocado.

---

## 32. Consentimientos: lápiz de edición y X de borrado en cada fila del listado (27-dic-2026, noche)

**Motivo.** Petición del cliente: *«quiero en la pagina consentimientos: Consentimientos, Identidad de la empresa y luego el listado de consentimientos ya guardados. poner en cada uno lapiz edicion, x borrar. al pincha en editar se abre ventana emergente para editar campos»*.

**Ahora:**

- **Página en el orden pedido**: título «Consentimientos» → panel «Identidad de la empresa» → listado de consentimientos guardados (filtros y resumen pegados al listado). Sin cambios en el resto de secciones.
- **Cada fila del listado lleva dos botones nuevos** (mismo estilo que los lápices/X de Profesionales y Clínicas): **✎ editar** y **✕ borrar**. La fila sigue desplegando el detalle de versiones al pulsarla; los botones no la despliegan (detienen la propagación). La fila pasó de `<button>` a `div role="button"` (HTML válido: ya no hay botones anidados) con teclado (Enter/espacio).
- **✎ → VENTANA EMERGENTE de edición** (`ModalEditarConsentimiento`, `src/components/consentimientos/ModalEditarConsentimiento.tsx`): edita en un solo PATCH el **nombre** (renombra la CADENA completa), la **descripción**, el **estado** (solo transiciones válidas, la actual marcada «(actual)»), los **TICS por clínica**, el **enlace por tratamiento** y el **texto adaptado**. Solo envía los campos que cambian; si no cambió nada, cierra sin tocar la BD. Errores del servidor (409 por nombre repetido, texto vacío…) se muestran dentro de la propia ventana.
- **PATCH `/api/consentimientos/bd/[id]` acepta `nombre`**: renombra TODAS las versiones de la cadena dentro de una transacción (antes de aplicar el resto de cambios, para que el archivado automático de la VIGENTE anterior use el nombre nuevo); 409 si otra cadena ya usa ese nombre, 400 si queda vacío.
- **✕ → ventana de confirmación** (`ModalConfirmarBorrado`): enseña las versiones que van a desaparecer (estado + fecha), avisa de que se borra también el archivo original subido y el vínculo preparado con paciente si lo hay, y de que es definitivo y queda en auditoría. Al confirmar, **DELETE `/api/consentimientos/bd/[id]`** borra la cadena ENTERA (`deleteMany` por nombre, en transacción) y registra **`CONSENT_BD_ELIMINADO`** en auditoría (nueva acción, añadida al catálogo de `auditoria.ts` y a la vista `auditoriaVista.ts`, etiqueta «Consentimiento borrado (toda la cadena)», categoría consentimientos). Sin deshacer: la petición del cliente era «x borrar» y así queda documentado en la confirmación.
- **Permisos sin cambios**: quien ve la sección (GESTOR o profesional habilitado) puede editar y borrar, igual que ya podía publicar/archivar; el DELETE sin sesión da 401. Todo queda en el registro de auditoría (quién, cuándo, qué versiones).

**Verificación (27-dic-2026, noche):** TypeScript y ESLint limpios; **176/176 tests** de unidad; **E2E nuevo 18/18** (`scripts/smoke_editar_borrar_consentimientos.py`, PostgreSQL real): renombrado que arrastra a v1+v2, 409 por colisión de nombre, 400 por nombre vacío, PATCH múltiple (nombre+descripción+clínicas+texto), caso límite renombrar+publicar v3 en un solo PATCH (con archivado automático de v2), DELETE de la cadena completa (3 versiones, la fila desaparece del listado, GET posterior → 404, DELETE sin sesión → 401) y auditoría `CONSENT_BD_ELIMINADO` consultable por filtro; **regresión del smoke anterior 52/52**; navegador real (Chromium): orden de la página (título → Identidad de la empresa → listado), ✎ y ✕ en cada fila, ventana de edición abierta desde el lápiz con los campos cargados y guardado real (renombra y actualiza descripción), ventana de confirmación con las 2 versiones y el aviso del archivo original, borrado definitivo desde el navegador y fila desaparecida, y auditoría con el evento del borrado. **Pendiente:** despliegue a producción (sin CLI/credenciales de Vercel en esta sesión; el proceso es el habitual de siempre, esta vez sin migración nueva que aplicar).

---

## 33. Consentimientos: el detalle se abre en VENTANA EMERGENTE al pinchar la fila (y el texto en una segunda ventana superpuesta) (27-dic-2026, madrugada)

**Motivo.** Petición del cliente: *«sigue igual al pinchar en el consentimiento sale todo debajo, eso que salga en ventana emergente, y si queremos ver el texto en otra emergente más sobre esa; te has olvidado el lápiz editar, X borrar; al borrar, pregunta de seguridad»*. El lápiz ✎ y la X ✕ ya estaban (sección 32, pendientes de desplegar a producción — por eso el cliente no los veía), pero el detalle seguía desplegándose DEBAJO de la fila al pincharla.

**Ahora:**

- **Al pinchar una fila del listado se abre `ModalDetalleConsentimiento`** (`src/components/consentimientos/ModalDetalleConsentimiento.tsx`): ventana emergente con TODO el detalle que antes crecía debajo de la fila — selector de versión (si hay varias), ciclo de estado (Publicar/Retirar/Archivar/Recuperar), «Nueva versión», «Descargar original», trazabilidad (quién adaptó, cuándo, qué se reemplazó), TICS por clínica con «Guardar clínicas», ENLACE POR TRATAMIENTO con «Guardar enlace», resumen del texto adaptado y VÍNCULO para el snapshot paciente/cita. El despliegue inline (`DetalleDocumento`) desaparece del listado: la fila ya no crece, siempre mide lo mismo. Teclado (Enter/espacio) y Escape funcionan; los errores de las acciones se muestran DENTRO de la ventana.
- **«Ver texto completo» abre una SEGUNDA ventana superpuesta** (`ModalVerTextoConsentimiento`, z-index 1300 sobre 1200, overlay más oscuro): pestañas «Adaptado (empresa)» / «Original» / «Diff original → adaptado» (el diff de siempre, columna a columna con marcas rojas/verdes). Solo lectura — para editar el texto está el lápiz ✎. Escape cierra la segunda ventana primero; la primera sigue debajo.
- **La fila conserva sus tres acciones**: **✎ editar** (ventana de campos, sección 32), **✕ borrar** (pregunta de seguridad con las versiones que desaparecen, el aviso del archivo original y del vínculo, y «Borrar definitivamente»), y un botón **«Ver detalle ▸»** que abre la misma ventana que pinchar la fila (redundancia a propósito: el clic de toda la fila también la abre).
- **La ventana de detalle siempre lee datos frescos**: se guarda el NOMBRE de la cadena y la cadena se re-deriva del listado tras cada recarga; si la cadena desaparece (p. ej. borrada desde la ✕), la ventana se cierra sola.
- **Sin cambios de API ni de BD**: es puro componente de cliente. Los PATCH/POST/DELETE que usan las acciones de la ventana son los mismos de las secciones 31-32.

**Verificación (27-dic-2026, madrugada):** TypeScript y ESLint limpios; **176/176 tests** de unidad; **E2E 18/18** (`smoke_editar_borrar_consentimientos.py`: rename que arrastra versiones, 409/400, PATCH múltiple, DELETE de la cadena, auditoría) y **regresión 52/52** (`smoke_consentimientos_bd.py`); navegador real (Chromium): al pinchar la fila aparece `role="dialog"` «Detalle del consentimiento …» (nada se despliega debajo), «Ver texto completo» abre el diálogo «Texto del consentimiento …» SUPERPUESTO con las tres pestañas (diff renderizado), el lápiz abre la ventana de edición sin abrir el detalle (la propagación del clic queda detenida), la ✕ abre la pregunta de seguridad y «Cancelar» no toca nada; consola del navegador sin errores. Capturas: `download/consentimientos_modal_detalle.png`, `consentimientos_modal_texto_superpuesto.png`, `consentimientos_modal_texto_diff.png`, `consentimientos_modal_editar.png`, `consentimientos_modal_borrar_confirmacion.png`, `consentimientos_listado_fila_botones.png`. **Pendiente:** despliegue a producción (mismo proceso de siempre, sin migración nueva).

## 34. Consentimientos: ENLACE POR TRATAMIENTO en listado emergente con selección múltiple + texto adaptado editable en su ventana (27-dic-2026)

**Motivo.** Petición del cliente sobre las capturas que envió (la de «ENLACE POR TRATAMIENTO» con la nube de chips y la de «TEXTO ADAPTADO»): *«1) poner en listado emergente y que se puedan elegir varios. 2) que se pueda editar»*. Las capturas correspondían a la versión desplegada de la sección 31 (chips en línea y texto de solo lectura); las secciones 32-33 siguen PENDIENTES DE DESPLEGAR, motivo por el que el cliente no veía ni el lápiz ni las ventanas emergentes.

**Ahora:**

- **`ModalElegirTratamientos`** (`src/components/consentimientos/ModalElegirTratamientos.tsx`): el enlace por tratamiento deja de ser una nube de chips y pasa a ser un **listado emergente superpuesto** (z-index 1400 sobre la ventana que lo abra) con **selección múltiple**: filas con casilla (nombre + categoría + código), **buscador** por nombre/código, **filtro por categoría**, «Marcar/Desmarcar visibles», «Limpiar» y botón **«Guardar asociación (N)»** con el contador en vivo. Se usa desde tres sitios:
  - **Ventana de detalle** (pinchar la fila → «Elegir tratamientos (N) ▸»): «Guardar asociación (N)» hace el PATCH `tratamientosIds` al momento y refresca la ventana de debajo.
  - **Ventana de edición del lápiz ✎**: el listado alimenta el formulario («Guardar selección (N)») y los tratamientos se guardan junto con el resto de campos con «Guardar cambios».
  - **Conversor, paso 2 (revisar)**: la nube de chips «Enlace por tratamiento (opcional)» desaparece; ahora un botón «Elegir tratamientos (N) ▸» abre el mismo listado superpuesto y la selección se guarda con el documento. Resumen de los elegidos en chips de solo lectura en los tres casos.
- **Texto adaptado EDITABLE en su propia ventana** (`ModalVerTextoConsentimiento`): la pestaña «Adaptado (empresa)» pasa de solo lectura a un **área de texto editable** con barra de estado («Cambios sin guardar» / contador de caracteres), botones **«Guardar texto»** (PATCH `textoAdaptado` sobre la versión, con flash «✓ guardado» y recarga de la ventana de detalle) y **«Descartar cambios»**; si hay cambios pendientes, cerrar con Escape o con el overlay pide confirmación. Las pestañas «Original» y «Diff original → adaptado» siguen siendo de solo lectura (comparan contra lo guardado en BD).
- **Sin cambios de API ni de BD**: los PATCH existentes (`tratamientosIds`, `textoAdaptado`) son los de las secciones 31-32; el selector de enlace en el conversor manda los mismos `tratamientosIds` al POST de siempre.

**Verificación (27-dic-2026):** TypeScript y ESLint limpios; **178/178 tests** de unidad (2 nuevos SSR del listado emergente en `tests/smoke-consentimientos-ui.test.ts`: casillas + categorías + «Guardar asociación (1)», y botón «Elegir tratamientos (1) ▸» en el detalle); navegador real (Chromium) sobre PostgreSQL local: pinchar la fila abre el detalle en ventana emergente, «Elegir tratamientos (3) ▸» abre el listado superpuesto, se marcan varios a la vez (contador a 5), «Guardar asociación (5)» persiste y el detalle queda en (5); «Ver / editar texto completo» abre la segunda ventana con el área de texto editable, se edita, «Guardar texto» persiste (visible al reabrir el lápiz ✎); el lápiz abre la edición con «Guardar selección (N)»; la ✕ abre la pregunta de seguridad y «Borrar definitivamente» elimina la cadena; en el conversor, subir un PDF nuevo («Consentimiento Implantes») muestra el botón «Elegir tratamientos ▸», se eligen 3 tratamientos en el listado emergente y el guardado crea el documento con ellos. Capturas: `download/v_consentimientos_lista.png`, `v_modal_detalle.png`, `v_listado_emergente_multi.png`, `v_texto_editable_guardado.png`, `v_modal_editar_lapiz.png`, `v_modal_borrar_confirmacion.png`, `v_conversor_listado_emergente.png`, `v_lista_final.png`. **Pendiente:** despliegue a producción (secciones 32-34 juntas, mismo proceso de siempre, sin migración nueva).

## 35. Plantillas de firma: IMPORTAR con un clic los consentimientos VIGENTES de la BD de la empresa (27/28-dic-2026)

**Motivo.** El cliente reportó que «Plantillas de firma creo que no sirve para nada»: el registro de plantillas estaba VACÍO (0 filas) mientras los 6 documentos reales vivían en la sección «Consentimientos» (BD por clínica, `ConsentimientoClinico`) — dosmundos desconectados: no se podía enviar a la tablet nada de lo que ya estaba subido.

**Ahora:**

- **API `GET/POST /api/consentimientos/plantillas/importar-bd`** (`src/app/api/consentimientos/plantillas/importar-bd/route.ts`, GESTOR):
  - GET lista los documentos VIGENTE de la BD de consentimientos con sus banderas `esPdf` (solo `application/pdf` es importable) y `yaImportada` (ya existe plantilla con ese nombre).
  - POST `{ consentimientoId }` valida VIGENTE + PDF + tamaño ≤ 3 MB, rechaza con 409 si ya hay plantilla con ese nombre, pasa el PDF por el MISMO pre-procesado que una subida manual (`preprocesarPdfPlantilla`: aplanado de formularios, ristras «____», `normalizarMapeoHuecos` con detección de huecos), crea la plantilla ACTIVA y registra **`CONSENT_PLANTILLA_IMPORTADA_BD`** en auditoría. Devuelve el análisis (huecos, informe, avisos) y las **palabras clave derivadas** del nombre del documento y los tratamientos enlazados (excluyendo genéricas), de modo que la agenda ya puede preseleccionarla.
- **UI en «Plantillas de firma Tablet»** (`SeccionPlantillasGestor.tsx`): nuevo bloque **«IMPORTAR DESDE LA BD DE CONSENTIMIENTOS»** con los documentos VIGENTES, su versión, archivo, tratamientos enlazados y botón «Importar» por fila; los ya importados muestran «✓ Ya está en el registro de plantillas» y los no PDF «No importable: no es PDF». Al importar: mensaje con nº de huecos detectados y palabras clave, y refresco de plantillas e importables. El título y los textos de la sección explican el puente («Si el consentimiento ya está en la sección Consentimientos (BD), impórtalo con un clic»).
- **Sin cambios de esquema**: la plantilla nace de los bytes ya guardados en `ConsentimientoClinico.archivoData`.

**Verificación (28-dic-2026):** TypeScript limpio; **179/179 tests** de unidad; `next build` de producción completo (todas las rutas); **E2E nuevo 12/12** (`scripts/e2e_firma_paciente.mjs`): login → plantilla importada visible → sesión creada para la tablet (token + código) → la tablet recibe la cola con los datos del paciente precargados → PDF relleno servido (3,7 KB) → firma manuscrita POST → **PDF CONSOLIDADO de 9,3 KB guardado en la tabla `ConsentimientoFirmado` colgada del `pacienteId`** con SHA-256 (`892fc5ea…`), nombre de archivo con paciente y fecha, imagen de la firma y firmante → el historial de la ficha lo muestra («Consentimiento Endodoncia v1 · #892fc5ea59») con «Ver PDF» y «Descargar» funcionando (HTTP 200, `application/pdf`); navegador real (Chromium): bloque de importación renderizado con los 3 VIGENTES (1 importable ya importado, 2 DOCX no importables) y ficha del paciente con el historial de firmas al día. **Pendiente:** despliegue a producción (secciones 32-35 juntas; ver `DESCARGA-DESPLIEGUE.md`).

## 36. Aclaración de estado real de la sección «Consentimientos» (28-dic-2026, tarde)

**Motivo.** Al consolidar el proyecto para la entrega se ha comprobado que las secciones 33-34 de este registro describen una versión con ventanas emergentes de detalle / texto / tratamientos múltiples que **no está en el código entregado**: esos archivos se perdieron con el reciclado del entorno de trabajo y solo sobrevivió la documentación. Se entrega en su lugar la **«versión esencial»** de la sección, que es la que está verificada de punta a punta.

**Lo que SÍ funciona (verificado hoy en navegador real):**

- **Convertidor**: subir PDF/imagen/DOCX → extrae el texto → sustituye la identidad del documento por la de la empresa (se configura en Clínicas) → guarda en la BD común.
- **Listado**: cada fila con nombre, fecha, versión, **tratamiento vinculado en desplegable en la propia línea** (guarda al cambiar), **✎ Editar** (ventana con nombre + texto del consentimiento editable), **✕ Borrar** (pregunta de seguridad) y **⬇ Descargar el original**.
- **API ya preparada para varios tratamientos**: el PATCH acepta `tratamientosIds` como array (la interfaz actual vincula uno por línea).
- **Puente de importación a Plantillas de firma** (sección 35) e **historial de firmas por paciente** (sección 35) — verificados E2E 12/12.

**Pendiente para una próxima entrega:** reimplementar las ventanas emergentes de las secciones 33-34 (detalle al pinchar la fila, texto en segunda ventana con diff, selección múltiple de tratamientos en listado emergente). El backend ya lo soporta; es trabajo de interfaz.

**Verificación:** TypeScript limpio, **179/179 tests**, `next build` de producción OK, navegador real: convertidor y listado de 4 documentos renderizados con todas sus acciones (captura `download/verificacion_seccion_consentimientos.png`).

## 37. Reparación de la subida a GitHub hecha con la WEB (28-dic-2026, noche)

**Motivo.** El primer intento de subir todo el trabajo acumulado usando la interfaz web de GitHub quedó **INCOMPLETO** (la web solo acepta 100 archivos por commit y parte de las carpetas no llegó). Al repositorio llegaron rutas nuevas (API de consentimientos, `prisma/seed.ts`, tests) pero **no** `prisma/schema.prisma` actualizado ni `src/lib/consentimientosBd(.Servidor).ts`, `src/lib/seguridadPassword.ts`, `src/lib/firmaSesion.ts` (unión `SeccionApp` con «consentimientos»), `src/components/SeccionConsentimientos.tsx` ni `consentimientos/ModalEditarConsentimiento.tsx`. El build de Vercel falló en el type check (TS2307/TS2339/TS2322: módulos no encontrados, `consentimientoClinico`/`provincia`/`codigoPostal` inexistentes en el cliente Prisma generado con el esquema viejo, «consentimientos» fuera de `SeccionApp`).

**Entrega.**

- **`download/reparacion-github-web-20261228.zip`**: exactamente **93 archivos** en un solo commit (< 100, límite de la web de GitHub): los 79 nuevos o cambiados desde el último push (14-dic-2026) **más 14 dependencias antiguas que estos importan** (lib, hooks y componentes con fecha previa, incluidas como seguro — `src/lib/seguridadPassword.ts` fue precisamente un archivo de fecha antigua el que desencadenó el error de Vercel). Desglose: `prisma/` (6: esquema, semilla y 4 migraciones), `src/` (70: lib, hooks, componentes y rutas de API), `tests/` (6), `scripts/` (6) y 5 archivos sueltos de raíz (`package.json`, `package-lock.json`, `next.config.ts`, `CAMBIOS.md`, `DESCARGA-DESPLIEGUE.md`) — SIN carpeta contenedora, para arrastrar de una sola vez con «Add file → Upload files». La cerradura transitiva de imports del paquete queda cubierta por completo (verificada con script: los 93 se bastan a sí mismos).
- **`download/LEEME-REPARACION-GITHUB.md`**: paso a paso para el navegador (con plan B por si el arrastre de carpetas falla).

**Verificación (28-dic-2026):** `npx tsc --noEmit` **limpio** sobre el proyecto del que sale el paquete (0 errores — el mismo paso que falla en Vercel); ninguna variable de entorno nueva; las 3 migraciones nuevas se aplicarán solas con el `prisma migrate deploy` que ejecuta `scripts/vercel-build.sh` antes de compilar. Los archivos ya presentes en el repositorio se sobreescriben con la versión buena y no se borra nada.
