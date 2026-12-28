// Inspección rápida del estado de consentimientos en la BD
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: 'postgresql://clinica:clinica@localhost:5433/clinica' });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const plantillas = await prisma.plantillaConsentimiento.findMany({
  select: { id: true, nombre: true, activo: true, pdfPaginas: true, createdAt: true },
});
console.log('=== PLANTILLAS DE FIRMA:', plantillas.length);
plantillas.forEach((p) => console.log(' -', p.nombre, '| activo:', p.activo, '| págs:', p.pdfPaginas));

const bd = await prisma.consentimientoClinico.findMany({
  select: {
    id: true, nombre: true, estado: true, version: true, archivoNombre: true, archivoData: true, archivoTipo: true,
  },
  orderBy: { nombre: 'asc' },
});
console.log('\n=== BD CONSENTIMIENTOS:', bd.length);
for (const c of bd) {
  const bytes = c.archivoData ? Buffer.from(c.archivoData) : null;
  const head = bytes ? bytes.subarray(0, 8).toString('latin1').replace(/[^\x20-\x7E]/g, '.') : '(null)';
  console.log(` - ${c.nombre} v${c.version} [${c.estado}] tipo=${c.archivoTipo} bytes=${bytes?.length ?? 0} head="${head}"`);
}

const pacientes = await prisma.paciente.findMany({
  take: 3,
  select: { id: true, nombre: true, apellidos: true },
  orderBy: { createdAt: 'asc' },
});
console.log('\n=== PACIENTES (muestra):');
pacientes.forEach((p) => console.log(' -', p.id, p.nombre, p.apellidos));

const firmados = await prisma.sesionConsentimientoItem.count({ where: { estado: 'FIRMADO' } });
const sesiones = await prisma.sesionConsentimiento.count();
console.log('\n=== SESIONES:', sesiones, '| ITEMS FIRMADOS:', firmados);

await prisma.$disconnect();
pool.end();
