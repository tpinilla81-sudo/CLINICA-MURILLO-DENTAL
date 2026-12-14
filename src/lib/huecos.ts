/**
 * HUECOS DEL PDF RELLENABLES — módulo PURO (sin Prisma ni node:), usable
 * tanto en servidor (generador del PDF) como en el editor visual del gestor
 * (navegador). Define:
 *
 *  - HuecoMapeo: un hueco marcado sobre la plantilla { clave, pagina, x, y, tamano? }
 *    en PUNTOS PDF, origen abajo-izquierda; «y» es la línea base del texto
 *    (o el borde inferior de la imagen de firma).
 *  - HUECOS_DATOS: datos del paciente que el gestor puede marcar (los campos
 *    clínicos de la plantilla también se pueden marcar; viajan aparte).
 *  - normalizarMapeoHuecos: validación al guardar la plantilla.
 *  - resolverValorHueco: el valor que se estampa (datos snapshot / campo
 *    clínico de recepción / fecha de la firma).
 *  - EJEMPLO_HUECOS: valores de muestra para la vista previa del editor.
 */

export interface HuecoMapeo {
  clave: string;
  pagina: number; // 1-based
  x: number;
  y: number;
  tamano?: number; // tamaño de fuente en puntos (6..24; por defecto 11)
}

export const MAX_HUECOS_PLANTILLA = 40;
export const MAX_LONGITUD_VALOR_HUECO = 300;

/** Sub-claves OCULTAS de la fecha de firma (las propone la detección sobre la
 *  línea de fecha clásica «____, ___de______de ____»; no van en el catálogo de
 *  botones pero se validan, se previsualizan y se estampan por separado:
 *  día «14», mes «diciembre», año «2026»). */
export const SUBCLAVES_FECHA_FIRMA = ['fechaFirmaDia', 'fechaFirmaMes', 'fechaFirmaAnio'] as const;

/** Meses en español para la sub-clave del mes de la firma. */
export const MESES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

/** Datos del paciente que se pueden estampar en un hueco. */
export const HUECOS_DATOS: { clave: string; etiqueta: string }[] = [
  { clave: 'nombreCompleto', etiqueta: 'Nombre y apellidos' },
  { clave: 'dniNie', etiqueta: 'DNI / NIE' },
  { clave: 'fechaNacimiento', etiqueta: 'Fecha de nacimiento' },
  { clave: 'edad', etiqueta: 'Edad' },
  { clave: 'direccion', etiqueta: 'Dirección' },
  { clave: 'poblacion', etiqueta: 'Población' },
  { clave: 'telefono', etiqueta: 'Móvil / teléfono' },
  { clave: 'email', etiqueta: 'Email' },
  { clave: 'numHistoria', etiqueta: 'Nº de historia' },
  { clave: 'tutorNombre', etiqueta: 'Tutor legal (nombre)' },
  { clave: 'tutorDni', etiqueta: 'DNI del tutor' },
  { clave: 'doctorNombre', etiqueta: 'Profesional que atiende' },
  { clave: 'fechaVisita', etiqueta: 'Fecha de la visita' },
  { clave: 'fechaFirma', etiqueta: 'Fecha de la firma' },
  { clave: 'firma', etiqueta: 'Firma manuscrita' },
];

/** Datos de paciente de muestra para la vista previa del editor (se ve cómo
 *  quedará el documento relleno; nunca se guardan en ningún sitio). */
export const EJEMPLO_HUECOS: Record<string, string> = {
  nombreCompleto: 'Antonia García Ruiz',
  dniNie: '48129765X',
  fechaNacimiento: '14/03/1985',
  edad: '41',
  direccion: 'C/ Mayor 12, 2ºB',
  poblacion: 'Zaragoza',
  telefono: '612 345 678',
  email: 'antonia@ejemplo.es',
  numHistoria: 'H-0001',
  tutorNombre: 'Carlos García Ruiz',
  tutorDni: '48129760Y',
  doctorNombre: 'Dr. Javier Murillo',
  fechaVisita: '14/12/2026',
  fechaFirma: '13/12/2026',
  fechaFirmaDia: '14',
  fechaFirmaMes: 'diciembre',
  fechaFirmaAnio: '2026',
  firma: '✍ firma del paciente',
};

function recortarHueco(valor: unknown, max: number): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

/** dd/mm/yyyy a partir de un ISO (YYYY-MM-DD); '' si no es válida. */
export function fechaEsDeISO(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Forma "estructural" del snapshot de paciente que necesita el resolutor
 *  (evita depender del tipo completo en este módulo puro). */
interface DatosPacienteHueco {
  nombre?: string;
  apellidos?: string;
  dniNie?: string;
  fechaNacimiento?: string;
  edad?: number | null;
  direccion?: string;
  poblacion?: string;
  telefono?: string;
  email?: string;
  numHistoria?: string;
  tutorNombre?: string;
  tutorDni?: string;
  doctorNombre?: string;
  fechaVisita?: string;
}

/** Normaliza y valida el mapeo de huecos de una plantilla. */
export function normalizarMapeoHuecos(
  raw: unknown,
  opts: { pdfPaginas: number; clavesClinicas?: string[] }
): { ok: boolean; huecos: HuecoMapeo[]; error?: string } {
  let lista: unknown[];
  if (typeof raw === 'string') {
    if (!raw.trim()) {
      lista = [];
    } else {
      try {
        lista = JSON.parse(raw);
      } catch {
        return { ok: false, huecos: [], error: 'El mapeo de huecos no es un JSON válido.' };
      }
    }
  } else if (Array.isArray(raw)) {
    lista = raw;
  } else if (raw === null || raw === undefined) {
    lista = [];
  } else {
    return { ok: false, huecos: [], error: 'El mapeo de huecos debe ser una lista JSON.' };
  }

  if (lista.length > MAX_HUECOS_PLANTILLA) {
    return {
      ok: false,
      huecos: [],
      error: `Como máximo ${MAX_HUECOS_PLANTILLA} huecos por plantilla.`,
    };
  }

  const permitidas = new Set<string>([
    ...HUECOS_DATOS.map((h) => h.clave),
    ...SUBCLAVES_FECHA_FIRMA,
    ...(opts.clavesClinicas || []),
  ]);
  const paginas = Math.max(1, opts.pdfPaginas || 1);
  const huecos: HuecoMapeo[] = [];

  for (const bruto of lista) {
    if (!bruto || typeof bruto !== 'object') {
      return { ok: false, huecos: [], error: 'Cada hueco debe ser un objeto { clave, pagina, x, y }.' };
    }
    const o = bruto as Record<string, unknown>;
    const clave = recortarHueco(o.clave, 40);
    const pagina = Number(o.pagina);
    const x = Number(o.x);
    const y = Number(o.y);
    const tamano = o.tamano === undefined || o.tamano === null ? 11 : Number(o.tamano);

    if (!permitidas.has(clave)) {
      return {
        ok: false,
        huecos: [],
        error: `El hueco «${clave || '(vacío)'}» no es un dato conocido de esta plantilla.`,
      };
    }
    if (!Number.isInteger(pagina) || pagina < 1 || pagina > paginas) {
      return { ok: false, huecos: [], error: `Página ${pagina} fuera de rango (el PDF tiene ${paginas}).` };
    }
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 3000 || y > 3000) {
      return { ok: false, huecos: [], error: `Coordenadas no válidas para el hueco «${clave}».` };
    }
    if (!Number.isFinite(tamano) || tamano < 6 || tamano > 24) {
      return { ok: false, huecos: [], error: `Tamaño de letra no válido para el hueco «${clave}» (6-24).` };
    }
    huecos.push(tamano === 11 ? { clave, pagina, x, y } : { clave, pagina, x, y, tamano });
  }

  return { ok: true, huecos };
}

/** Valor que se estampa en un hueco: datos del paciente (snapshot de la
 *  sesión), campos clínicos que rellena recepción, o la fecha de la firma.
 *  «firma» no devuelve texto (la imagen se dibuja aparte en el PDF). */
export function resolverValorHueco(
  clave: string,
  patientData: DatosPacienteHueco | null | undefined,
  camposClinicos: Record<string, string> | null | undefined
): string {
  const p = patientData;
  const campos = camposClinicos || {};
  switch (clave) {
    case 'nombreCompleto':
      return `${p?.nombre || ''} ${p?.apellidos || ''}`.trim();
    case 'dniNie':
      return p?.dniNie || '';
    case 'fechaNacimiento':
      return fechaEsDeISO(p?.fechaNacimiento);
    case 'edad':
      // solo el número: los CI clásicos ya traen «años» impreso tras el
      // blanco («de ____ años») y duplicarlo leería «41 años años»
      return p?.edad !== null && p?.edad !== undefined ? `${p.edad}` : '';
    case 'direccion':
      return p?.direccion || '';
    case 'poblacion':
      return p?.poblacion || '';
    case 'telefono':
      return p?.telefono || '';
    case 'email':
      return p?.email || '';
    case 'numHistoria':
      return p?.numHistoria || '';
    case 'tutorNombre':
      return p?.tutorNombre || '';
    case 'tutorDni':
      return p?.tutorDni || '';
    case 'doctorNombre':
      // profesional que atiende la visita (solo si la tanda nace de la agenda)
      return p?.doctorNombre || '';
    case 'fechaVisita':
      // dd/mm/yyyy de la cita, congelado al crear la sesión desde la agenda
      return p?.fechaVisita || '';
    case 'fechaFirma':
    case 'firma':
    case 'fechaFirmaDia':
    case 'fechaFirmaMes':
    case 'fechaFirmaAnio':
      return ''; // se calculan al vuelo (fecha del día / imagen)
    default:
      return (campos[clave] || '').trim().slice(0, MAX_LONGITUD_VALOR_HUECO);
  }
}
