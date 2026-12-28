// Genera un PDF de consentimiento realista y lo guarda en la BD
// (consentimientoClinico "Consentimiento Endodoncia") para probar la
// importación a plantilla de firma y el flujo tablet completo.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

function ristra(n: number): string {
  return ' '.repeat(4) + '.'.repeat(n) + ' '.repeat(4);
}

async function main() {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([595.28, 841.89]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const margen = 60;
  let y = 800;
  const tam = 10.5;

  const linea = (texto: string, f = font, t = tam) => {
    pagina.drawText(texto, { x: margen, y, size: t, font: f, color: rgb(0.1, 0.12, 0.2) });
    y -= t + 6;
  };

  pagina.drawRectangle({
    x: margen,
    y: y - 4,
    width: 595.28 - margen * 2,
    height: 22,
    color: rgb(0.93, 0.97, 0.98),
  });
  linea('CLÍNICA DENTAL DR. PABLO MURILLO', bold, 12);
  y -= 4;
  linea('CONSENTIMIENTO INFORMADO: ENDODONCIA (TRATAMIENTO DE CONDUCTOS)', bold, 11);
  y -= 8;

  linea('Don/Doña ' + ristra(52) + ' con DNI/NIE ' + ristra(20) + ',');
  linea('mayor de edad, con domicilio en ' + ristra(60) + ',');
  linea('población ' + ristra(70) + ', otorga su consentimiento a la');
  linea('Clínica Dental Dr. Pablo Murillo para la realización del tratamiento de');
  linea('endodoncia en la(s) pieza(s) dental(es) ' + ristra(34) + ' , consistente en');
  linea('la extirpación de la pulpa dental, la limpieza y conformación de los');
  linea('conductos radiculares y su posterior obturación definitiva.');
  y -= 6;

  linea('Se me ha informado de que el tratamiento se realiza bajo anestesia local,');
  linea('que puede requerir una o varias sesiones y que la pieza tratada deberá');
  linea('restaurarse posteriormente (empaste o corona) para asegurar su función.');
  y -= 6;

  linea('Riesgos posibles comunicados: dolor o sensibilidad postoperatoria,');
  linea('tintado de la corona dental, fractura del instrumento dentro del conducto,');
  linea('perforación radicular, fracaso del tratamiento con necesidad de retratamiento,');
  linea('reacción alérgica a la anestesia o a los materiales de obturación, y lesiones');
  linea('en tejidos blandos. Se me ha ofrecido la oportunidad de hacer preguntas y');
  linea('todas han sido contestadas satisfactoriamente.');
  y -= 6;

  linea('Población y fecha: ' + ristra(70));
  linea('');
  linea('Firma del paciente (o tutor legal): ' + ristra(40));
  linea('Firma del profesional: ' + ristra(40));
  y -= 10;
  linea('El profesional que informa: Dr./Dra. ' + ristra(60), font, 10);
  linea('Nº de colegiado: ' + ristra(70), font, 10);

  // Pie de política (una línea)
  linea('Documento adaptado a la identidad de la empresa · RGPD · original custodiado en la BD de consentimientos', font, 8);

  const bytes = Buffer.from(await doc.save());
  console.log('PDF generado:', bytes.length, 'bytes');

  const actualizado = await prisma.consentimientoClinico.update({
    where: { id: 'consen-demo-endodoncia-0001' },
    data: { archivoData: bytes, archivoTipo: 'application/pdf', archivoNombre: 'consentimiento_endodoncia.pdf' },
    select: { nombre: true, version: true },
  });
  console.log('BD actualizada:', actualizado.nombre, 'v' + actualizado.version);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
