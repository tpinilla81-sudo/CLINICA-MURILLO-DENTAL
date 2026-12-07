# Directrices del Proyecto — Clínica Dental Modular (7 Pilares)

## Contexto y Stack
- Aplicación web modular para clínica dental en **Next.js (App Router) + TypeScript + Prisma + PostgreSQL**.
- Diseñada para operar en entorno local/red de clínica y escalar por módulos.
- Las entidades principales incluyen `legacyId` para futura migración desde el software local anterior (DevExpress XPO). En esta fase inicial se trabaja con datos ficticios (`prisma/seed.ts`).

## Los 7 Pilares
1. **Agenda y WhatsApp:** Citas por sillón/doctor, estados, lista de espera y recordatorios automáticos.
2. **Historia Clínica y Tetoque:** Odontograma, evolutivo, consentimientos, pruebas y revisiones post-tratamiento (Tetoque).
3. **Presupuestos:** Presupuestos por fases/piezas, estado de aceptación y conversión a citas.
4. **Finanzas:** Anticipos, pagos parciales, saldo pendiente, cuadre de caja y liquidaciones a doctores.
5. **Laboratorio y Stock:** Trabajos protésicos, esterilización/lotes y stock crítico.
6. **Seguridad y RGPD:** Roles, trazabilidad/auditoría y copias de seguridad.
7. **RRHH, Horarios y Cierre de Empresa:** Contratos, turnos, fichaje, vacaciones/ausencias y días de cierre de clínica.

## Reglas de UI y UX
- Priorizar **lectura secuencial y fluida en móvil y tablet** sin paneles ocultos complejos ni navegación laberíntica.
- Usar **tablas limpias con rejilla visible, cabeceras de alto contraste y filtros en cascada** cuando haya listados o registros.
- Mantener los formularios directos y centrados en el flujo real de recepción y gabinete.

## Reglas de Lógica de Negocio
- Nunca permitir agendar citas en fechas bloqueadas por `CierreEmpresa` (`bloqueaAgenda = true`) ni cuando el doctor asignado tenga una `AusenciaPersonal` aprobada (`APROBADA`) en ese rango.
- No programar o enviar recordatorios automáticos de WhatsApp si el paciente tiene `aceptaWhatsapp = false` o si la fecha cae en un `CierreEmpresa` con `pausaWhatsapp = true`.
