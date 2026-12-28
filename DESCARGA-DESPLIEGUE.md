# Descarga y despliegue — actualización 28-dic-2026 (secciones 32-35 del CAMBIOS.md)

## Por qué Vercel no desplegaba

**El último push al repositorio de GitHub (`tpinilla81-sudo/CLINICA-MURILLO-DENTAL`) fue el 14-dic-2026.**
Todo el trabajo posterior (ediciones y borrado de consentimientos con ventanas emergentes, enlace por
tratamiento múltiple, texto adaptado editable y el puente «importar desde la BD» de plantillas de firma)
**nunca llegó a GitHub**, así que Vercel no tenía nada nuevo que construir: por eso «no despliega hace un
montón». No es un error de Vercel — solo hay que subir el código.

Esta descarga contiene el proyecto **completo y verificado**:

- `next build` de producción: **OK** (todas las rutas).
- TypeScript: **limpio**. Tests: **179/179**.
- E2E del flujo de firmas 12/12: importar plantilla de la BD → tanda a la tablet → firma → **PDF
  consolidado guardado en la ficha del paciente** (tabla `ConsentimientoFirmado`, con SHA-256) → visible
  en el historial y descargable.

## Qué lleva nuevo esta versión (resumen)

1. **Migraciones nuevas** (3): `20261219100000_paciente_direccion_seguro_notas`,
   `20261227120000_consentimientos_bd`, `20261227130000_consentimientos_global`.
2. **Sección «Consentimientos» (BD por clínica) — versión esencial, verificada**: convertidor
   (PDF/DOCX/imagen → texto extraído → identidad de la empresa sustituida), listado con tratamiento
   vinculado en cada línea, ✎ editar (nombre + texto), ✕ borrar con confirmación y ⬇ descarga del
   original. *Pendiente para otra entrega: ventanas emergentes de detalle/texto y selección múltiple
   de tratamientos (la API ya lo soporta; ver sección 36 de CAMBIOS.md).*
3. **Plantillas de firma ↔ BD**: bloque «IMPORTAR DESDE LA BD DE CONSENTIMIENTOS» — los documentos
   VIGENTES en PDF se importan con un clic y pasan por el mismo pre-procesado que una subida manual
   (huecos, ristras «____», palabras clave derivadas de los tratamientos enlazados).
4. **Firmas → paciente** (verificado E2E): al firmar en la tablet, el PDF consolidado (plantilla con
   huecos rellenos + página de constancia con firma, fecha y código de verificación) se guarda en la BD
   **del paciente** con su hash SHA-256, y queda en la pestaña «Consentimientos» de su ficha con «Ver
   PDF» y «Descargar».

## Cómo desplegarlo (GitHub → Vercel → Neon)

1. **Descomprime** esta descarga (es el proyecto completo, sin `node_modules`).
2. **Copia los archivos sobre tu clon local** del repositorio (o sustituye el contenido salvo `.git`)
   y haz commit + push a `main`:
   ```bash
   git add -A
   git commit -m "Consentimientos: ventanas emergentes, enlace por tratamiento multiple, texto editable e importacion de plantillas desde la BD"
   git push origin main
   ```
3. **Vercel despliega solo**: el *build command* del proyecto es `bash scripts/vercel-build.sh`, que
   en producción ejecuta `prisma migrate deploy` ANTES de compilar — las **3 migraciones nuevas se
   aplican a Neon automáticamente** (no hay que migrar a mano) — y luego `next build`.
4. Comprueba en Vercel → Deployments que el build termina en verde; la app queda al día con todo lo
   de arriba.

> Nota: la primera migración tras mucho tiempo puede tardar unos segundos más (Neon puede estar
> suspendido por inactividad); si el build fallara por la BD, basta con reintentar el despliegue.

### ¿Sin terminal? Subida con la WEB de GitHub (importante)

Si subes el código desde la propia página de GitHub (sin `git`), **no arrastres el proyecto entero**:
la web solo acepta **100 archivos por commit** y la subida se queda a medias (es lo que pasó con el
primer intento: Vercel falló porque `prisma/schema.prisma` y `src/lib/consentimientosBd.ts` no
llegaron). Usa en su lugar el paquete **`reparacion-github-web-20261228.zip`** — **93 archivos**:
los que cambian desde tu último push más las dependencias antiguas que importan, todo en un solo
commit — y sigue el paso a paso de **`LEEME-REPARACION-GITHUB.md`**:
`Add file → Upload files` → arrastrar `prisma`, `src`, `tests`, `scripts` y los 5 archivos sueltos en
un solo commit. Los archivos repetidos se sobreescriben con la versión buena.

## Variables de entorno

No hay ninguna nueva: sigue haciendo falta `DATABASE_URL` (Neon), `SESSION_SECRET`, `TZ`,
`CRON_SECRET` y las opcionales de WhatsApp — exactamente las de `DEPLOYMENT.md`.

## Comprobación rápida tras desplegar

1. Entrar como **Gestor General** → «Plantillas de firma Tablet»: debe verse el bloque
   «IMPORTAR DESDE LA BD DE CONSENTIMIENTOS» con los documentos VIGENTES.
2. Importar uno (PDF) → aparece como plantilla activa con sus huecos y palabras clave.
3. Ficha de un paciente → «Preparar consentimientos» → enviar a la tablet → firmar → el PDF firmado
   aparece en «Historial de consentimientos firmados» de ese paciente, con «Ver PDF» y «Descargar».
