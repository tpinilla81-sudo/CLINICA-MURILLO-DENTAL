# Directrices del Proyecto — Clínica Dental Modular (7 Pilares)

## Contexto y Stack
- Aplicación web modular para clínica dental en **Next.js (App Router) + TypeScript + Prisma + PostgreSQL**.
- **Único modelo de datos**: el de los 7 pilares en español (`schema.prisma` = 21 tablas de la migración original + `Clinica` y auth de `20261209120000_multiclinica_auth`). NO introducir modelos en inglés ni consultar tablas por SQL crudo: siempre el cliente Prisma de `src/lib/prisma.ts`.
- Entorno de pruebas: GitHub + Vercel + Neon. Producción final: servidor propio del cliente vía **Docker** (`Dockerfile`, `docker-compose.yml`, `DEPLOYMENT.md`). Cero dependencias de Vercel en código.
- Las entidades conservan `legacyId` para la futura migración desde el software XPO (`scripts/migracion/legacy-mapper.ts`).

## Seguridad (innegociable)
- El login verifica contraseñas **scrypt** contra `Usuario.passwordHash` (`seguridadPassword.ts`); nunca en claro.
- Sesión = cookie `clinica_session` **httpOnly firmada HMAC** (`firmaSesion.ts`, único módulo de firma). `SESSION_SECRET` obligatorio en producción.
- Toda ruta API debe llamar a `autorizarPeticionApi()` con su `seccionRequerida` / `clinicaIdSolicitada` / `rolRequerido`. El middleware también protege páginas.
- Los permisos viven en `Usuario.clinicasPermitidas` / `seccionesPermitidas` ([] en GESTOR = todas las clínicas).
- Los datos clínicos NUNCA se guardan en `localStorage` (solo preferencias de UI como la clínica activa).
- Toda acción sensible registra auditoría con `registrarEventoAuditoria()` (tabla `LogAuditoria`).

## Los 7 Pilares
1. **Agenda y WhatsApp:** Citas por clínica/sillón/profesional, 7 estados (`EstadoCita`), lista de espera y recordatorios `wa.me` (tabla `RecordatorioWhatsApp` lista para la futura API oficial de Meta).
2. **Historia Clínica y Tetoque:** Odontograma por pieza/cara con histórico (`RegistroOdontograma`), evolutivo (`NotaClinica` firmada por sesión), consentimientos y revisiones Tetoque (`RevisionTetoque`, con cita de control automática).
3. **Presupuestos:** Por fases/piezas (`Presupuesto`/`LineaPresupuesto`), estado de aceptación y resumen financiero (total/cobrado/saldo).
4. **Finanzas:** Anticipos, pagos parciales y saldo pendiente (`Cobro`), cierre de caja y liquidaciones a profesionales.
5. **Laboratorio y Stock:** `TrabajoLaboratorio` y `ItemStock` con alerta de stock mínimo.
6. **Seguridad y RGPD:** Roles, permisos por sección/clínica, `LogAuditoria` y copias de seguridad cifradas (servicio `backups` del docker-compose).
7. **RRHH, Horarios y Cierre de Empresa:** `ContratoLaboral`, `HorarioTurno`, `RegistroFichaje`, `AusenciaPersonal`, `CierreEmpresa` (por clínica o global).

## Reglas de Lógica de Negocio
Implementadas en `src/lib/reglasNegocio.ts` (funciones puras testeables) y aplicadas en `/api/citas`:
- Nunca permitir agendar citas en fechas bloqueadas por `CierreEmpresa` (`bloqueaAgenda = true`) ni cuando el doctor asignado tenga una `AusenciaPersonal` aprobada (`APROBADA`) en ese rango.
- No programar ni mostrar recordatorios de WhatsApp si el paciente tiene `aceptaWhatsapp = false` o si la fecha cae en un `CierreEmpresa` con `pausaWhatsapp = true`.
- Un sillón y un profesional no pueden tener citas vivas solapadas (se liberan `CANCELADA` y `NO_PRESENTADO`).

## Reglas de UI y UX
- Priorizar **lectura secuencial y fluida en móvil y tablet** sin paneles ocultos complejos ni navegación laberíntica.
- Usar **tablas limpias con rejilla visible, cabeceras de alto contraste y filtros en cascada** cuando haya listados o registros.
- Mantener los formularios directos y centrados en el flujo real de recepción y gabinete.
- La estética actual (teal `#0e848d`, tarjetas blancas con borde `#d6e3e7`) es la que el cliente ya está probando: no rediseñar sin pedirlo.

## Flujo de trabajo
- `npm run typecheck`, `npm run lint` y `npm test` deben pasar antes de subir nada. CI (`.github/workflows/ci.yml`) lo verifica en cada push.
- Migraciones: SOLO aditivas en producción. Crearlas con `npx prisma migrate dev --name ...` en local y desplegar con `npx prisma migrate deploy`.
- El seed (`prisma/seed.ts`) es idempotente y NO debe contener datos personales reales.
