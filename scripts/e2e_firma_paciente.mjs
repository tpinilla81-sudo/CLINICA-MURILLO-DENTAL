// E2E: importar-bd (ya hecho) → crear sesión → tablet firma → PDF en la ficha del paciente
import zlib from 'node:zlib';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://clinica:clinica@localhost:5433/clinica';

function crc32(buf) {
  let tabla = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = tabla[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(tipo, datos) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(datos.length);
  const tipoB = Buffer.from(tipo, 'latin1');
  const crcB = Buffer.alloc(4);
  crcB.writeUInt32BE(crc32(Buffer.concat([tipoB, datos])));
  return Buffer.concat([len, tipoB, datos, crcB]);
}

// PNG RGB 320x160 con una rúbrica (sinusoide gruesa) — la imagen de la firma
function generarFirmaPng() {
  const W = 320, H = 160;
  const filas = [];
  for (let y = 0; y < H; y++) {
    const fila = Buffer.alloc(1 + W * 3); // filtro 0
    for (let x = 0; x < W; x++) {
      const t = Math.abs(y - (H / 2 + 45 * Math.sin(x / 22))); // onda
      const t2 = Math.abs(y - (H - 20 - (x / W) * (H - 40)));   // rastro diagonal
      const dentro = t < 7 || t2 < 5;
      const i = 1 + x * 3;
      fila[i] = fila[i + 1] = fila[i + 2] = dentro ? 20 : 255;
    }
    filas.push(fila);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(filas))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PASOS = [];
function paso(nombre, ok, detalle = '') {
  PASOS.push({ nombre, ok, detalle });
  console.log(`${ok ? '✔' : '✘'} ${nombre}${detalle ? ' — ' + detalle : ''}`);
}

let cookies = '';
async function api(metodo, ruta, body) {
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookies ? { Cookie: cookies } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookies = setCookie.split(';')[0];
  return res;
}

// ── 1. Login
const login = await api('POST', '/api/auth/login', { usuario: 'Gestor General', password: 'Murillo2026!' });
paso('Login gestor', login.ok, `HTTP ${login.status}`);

// ── 2. Paciente de prueba
const { PrismaClient } = await import('@prisma/client');
const { PrismaPg } = await import('@prisma/adapter-pg');
const { Pool } = await import('pg');
const pool = new Pool({ connectionString: DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const paciente = await prisma.paciente.findFirst({
  where: { apellidos: { contains: 'Consentimientos E2E' } },
  select: { id: true, nombre: true, apellidos: true },
});
paso('Paciente de prueba localizado', !!paciente, `${paciente?.nombre} ${paciente?.apellidos} (${paciente?.id})`);

// ── 3. Plantilla importada de la BD
const rPl = await api('GET', '/api/consentimientos/plantillas');
const plJson = await rPl.json();
const plantilla = (plJson.plantillas || []).find((p) => p.nombre === 'Consentimiento Endodoncia');
paso('Plantilla «Consentimiento Endodoncia» visible', rPl.ok && !!plantilla, plantilla?.id || 'no encontrada');

// ── 4. Crear sesión de firma (lo que hace recepción desde la ficha)
const rSes = await api('POST', '/api/consentimientos/sesiones', {
  pacienteId: paciente.id,
  items: [{ plantillaId: plantilla.id }],
});
const sesJson = await rSes.json();
paso('Sesión creada para la tablet', rSes.status === 201 && sesJson.ok,
  `código ${sesJson.sesion?.codigo} · firma: ${sesJson.sesion?.firmanteNombre}`);
const token = sesJson.sesion?.token;

// ── 5. La tablet consulta la sesión (endpoint público por token)
const rTab = await fetch(`${BASE}/api/consentimientos/tablet?token=${token}`);
const tabJson = await rTab.json();
const item = tabJson.sesion?.actual;
paso('Tablet recibe la cola de documentos', rTab.ok && !!item,
  `documento actual: «${item?.plantillaNombre}» (${tabJson.sesion?.total} en cola)`);
paso('Datos del paciente precargados en la tablet',
  tabJson.sesion?.paciente?.nombre?.length > 0,
  `${tabJson.sesion?.paciente?.nombre} ${tabJson.sesion?.paciente?.apellidos}`);

// ── 6. El PDF que ve la tablet
const rPdfTab = await fetch(`${BASE}/api/consentimientos/tablet/pdf?token=${token}&itemId=${item.itemId}`);
const pdfTabBytes = new Uint8Array(await rPdfTab.arrayBuffer());
const cabecera = Buffer.from(pdfTabBytes.subarray(0, 5)).toString('latin1');
paso('PDF relleno servido a la tablet', rPdfTab.ok && cabecera === '%PDF-', `${pdfTabBytes.length} bytes`);

// ── 7. Firma manuscrita (POST público de la tablet)
const firmaPng = generarFirmaPng();
const rFirma = await fetch(`${BASE}/api/consentimientos/tablet`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ token, itemId: item.itemId, firmaPngBase64: firmaPng.toString('base64') }),
});
const firmaJson = await rFirma.json();
paso('Firma registrada desde la tablet', rFirma.ok && firmaJson.ok,
  `estado ítem: ${firmaJson.item?.estado} · sesión: ${firmaJson.sesion?.estado}`);

// ── 8. Verificación directa en la BD: el PDF firmado cuelga del PACIENTE
const firmado = await prisma.sesionConsentimientoItem.findUnique({
  where: { id: item.itemId },
  select: {
    estado: true, pacienteId: true, pdfNombre: true, pdfHash: true,
    pdfData: true, firmaPng: true, firmanteNombre: true, firmanteRol: true, firmadoAt: true,
  },
});
const pdfOk = firmado?.pdfData && Buffer.from(firmado.pdfData).subarray(0, 4).toString('latin1') === '%PDF';
paso('PDF CONSOLIDADO guardado en la BD del paciente',
  firmado?.estado === 'FIRMADO' && firmado.pacienteId === paciente.id && pdfOk,
  `${Buffer.from(firmado?.pdfData || []).length} bytes · SHA-256 ${firmado?.pdfHash?.slice(0, 12)}… · archivo «${firmado?.pdfNombre}»`);
paso('Trazabilidad de firma completa',
  !!firmado?.firmadoAt && !!firmado.firmaPng && !!firmado.firmanteNombre,
  `firmante: ${firmado?.firmanteNombre} (${firmado?.firmanteRol})`);

// ── 9. El historial de la ficha del paciente lo muestra
const rHist = await api('GET', `/api/consentimientos/sesiones?pacienteId=${paciente.id}`);
const histJson = await rHist.json();
const enHistorial = (histJson.historial || []).find((h) => h.id === item.itemId);
paso('Historial de la ficha muestra el consentimiento firmado',
  rHist.ok && !!enHistorial,
  enHistorial ? `«${enHistorial.plantillaNombre}» v${enHistorial.plantillaVersion} · ${enHistorial.pdfNombre}` : 'no aparece');

// ── 10. Descarga del PDF firmado desde la ficha
const rPdf = await fetch(`${BASE}/api/consentimientos/firmados/${item.itemId}/pdf`, { headers: { Cookie: cookies } });
const pdfBytes = new Uint8Array(await rPdf.arrayBuffer());
const cab = Buffer.from(pdfBytes.subarray(0, 5)).toString('latin1');
paso('Descarga del PDF firmado desde la ficha',
  rPdf.ok && cab === '%PDF-' && pdfBytes.length === Buffer.from(firmado.pdfData).length,
  `HTTP ${rPdf.status} · ${pdfBytes.length} bytes · ${rPdf.headers.get('content-type')}`);

// ── Resumen
const fallos = PASOS.filter((p) => !p.ok);
console.log(`\n═══ RESULTADO: ${PASOS.length - fallos.length}/${PASOS.length} pasos OK ═══`);
if (fallos.length) {
  fallos.forEach((f) => console.log('  FALLO:', f.nombre, '—', f.detalle));
  process.exitCode = 1;
}
await prisma.$disconnect();
pool.end();
