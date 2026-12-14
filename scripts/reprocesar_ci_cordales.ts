/**
 * Re-procesado de la plantilla REAL «CI-CORDALES» ya guardada en la base de
 * datos (14-dic-2026): le aplica el MISMO pipeline que ahora corre al subir
 * cualquier plantilla —
 *
 *   1. cosecha su AcroForm ANTES de aplanarlo (campos vacíos → blancos),
 *   2. aplana/retira el formulario y re-guarda normalizado,
 *   3. analiza texto + líneas de relleno vectoriales con pdf.js,
 *   4. convierte los blancos a ristras estándar «____» y las VERIFICA,
 *   5. re-detecta los huecos y guarda mapeo + informe en la plantilla,
 *   6. genera el PDF CONSOLIDADO de muestra (con firma y constancia, el
 *      mismo camino de código que la tablet) para revisión visual en
 *      download/.
 *
 * Uso: DATABASE_URL=… npx tsx scripts/reprocesar_ci_cordales.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { prisma } from '../src/lib/prisma';
import { preprocesarPdfPlantilla } from '../src/lib/preprocesadoPlantilla';
import { generarPdfConsolidado } from '../src/lib/consentimientosPdf';
import { normalizarDefinicionCampos, comoJson } from '../src/lib/consentimientos';
import type { PatientSnapshot } from '../src/lib/consentimientos';

const FIRMA_MUESTRA = '/tmp/firma_muestra.png';
const SALIDA = '/home/z/my-project/download/CI-CORDALES_relleno_muestra.pdf';

const PACIENTE_MUESTRA: PatientSnapshot = {
  nombre: 'Antonia',
  apellidos: 'García Ruiz',
  dniNie: '48129765X',
  fechaNacimiento: '1985-03-14',
  edad: 41,
  direccion: 'C/ Mayor 12, 2ºB',
  poblacion: 'Zaragoza',
  telefono: '612 345 678',
  email: 'antonia@ejemplo.es',
  numHistoria: 'H-0001',
  tutorNombre: 'Carlos García Ruiz',
  tutorDni: '48129760Y',
  doctorNombre: 'Dr. Javier Murillo',
  fechaVisita: '14/12/2026',
  firmanteRol: 'PACIENTE',
  firmanteNombre: 'Antonia García Ruiz',
};

async function main() {
  const plantilla = await prisma.plantillaConsentimiento.findUnique({
    where: { nombre: 'CI-CORDALES' },
    select: { id: true, nombre: true, version: true, pdfData: true, definicionCampos: true },
  });
  if (!plantilla) {
    console.error('No existe la plantilla CI-CORDALES en la base de datos.');
    process.exit(1);
  }

  const def = normalizarDefinicionCampos(plantilla.definicionCampos);
  const camposClinicos = def.ok ? def.campos : [];

  const pre = await preprocesarPdfPlantilla(
    new Uint8Array(plantilla.pdfData),
    camposClinicos.map((c) => ({ clave: c.clave, etiqueta: c.etiqueta }))
  );

  console.log('== PRE-PROCESADO ==');
  console.log(`páginas: ${pre.paginas} · campos de formulario aplanados: ${pre.aplanados}`);
  for (const a of pre.avisos) console.log('  aviso:', a);
  console.log(
    `informe: ${pre.informe.colocados} datos colocados · campos clínicos: ${
      (pre.informe.camposClinicosColocados || []).join(', ') || '(ninguno)'
    } · sin capa de texto: ${pre.informe.sinCapaTexto}`
  );

  console.log('\n== HUECOS PROPUESTOS (puntos PDF) ==');
  for (const h of pre.propuestas) {
    console.log(
      `  ${h.clave.padEnd(16)} página ${h.pagina} · x=${h.x} · y=${h.y}${h.tamano ? ` · tamaño ${h.tamano}` : ''}`
    );
  }
  console.log(
    `\norigenes: ${JSON.stringify(pre.informe.origenes)} · normalizados: ${pre.informe.normalizados ?? 0}` +
      ` · verificados: ${pre.informe.verificados ? `${pre.informe.verificados.ok}/${pre.informe.verificados.total}` : '(nada que estampar: documento ya estándar)'}`
  );

  // guardar en la plantilla: PDF tratado + mapeo + informe
  await prisma.plantillaConsentimiento.update({
    where: { id: plantilla.id },
    data: {
      pdfData: Buffer.from(pre.bytes),
      pdfPaginas: pre.paginas,
      ...(pre.propuestas.length ? { mapeoHuecos: comoJson(pre.propuestas) } : {}),
      informeDeteccion: comoJson({
        ...pre.informe,
        aplanados: pre.aplanados,
        avisos: pre.avisos,
      }),
    },
  });
  console.log(`\nPlantilla «${plantilla.nombre}» actualizada en la base de datos.`);

  // PDF CONSOLIDADO de muestra con el MISMO camino de código que la tablet:
  // huecos rellenos + firma manuscrita en su hueco + página de constancia.
  const consolidado = await generarPdfConsolidado({
    plantillaPdf: pre.bytes,
    plantillaNombre: plantilla.nombre,
    plantillaVersion: plantilla.version,
    patientData: PACIENTE_MUESTRA,
    definicionCampos: camposClinicos,
    camposClinicos: { piezas: '36 y 46', motivo: 'caries profunda' },
    firmaPng: new Uint8Array(readFileSync(FIRMA_MUESTRA)),
    firmadoAt: new Date('2026-12-14T10:30:00Z'),
    codigoVerificacion: 'CI-DEMO-01',
    mapeoHuecos: pre.propuestas,
  });
  writeFileSync(SALIDA, consolidado);
  console.log(`PDF consolidado de muestra guardado en ${SALIDA} (${consolidado.length} bytes)`);
}

main()
  .catch((e) => {
    console.error('ERROR:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
