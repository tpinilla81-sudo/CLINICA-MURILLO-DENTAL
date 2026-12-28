import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { hashearPassword } from '../src/lib/seguridadPassword';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/**
 * Seed de arranque (según lo acordado):
 *  - Las 3 clínicas reales del cliente con sus gabinetes/sillones.
 *  - Una única cuenta de gestor general con contraseña inicial ADMIN_PASSWORD.
 *  - El resto de cuentas se crean desde la propia app (/profesionales o
 *    /gestor?tab=profesionales) con hash scrypt verificado en el login.
 */

const CLINICAS_INICIALES: {
  id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
  direccion: string;
  telefono: string;
  horaInicio: number;
  horaFin: number;
  sillones: { nombre: string; tipo: string }[];
}[] = [
  {
    id: 'clinica-zaragoza-madrid',
    codigo: 'ZGM',
    nombre: 'Clínica Zaragoza - Madrid',
    ciudad: 'Zaragoza',
    direccion: 'Pº Independencia / Zona Centro',
    telefono: '976 000 101',
    horaInicio: 9,
    horaFin: 20,
    sillones: [
      { nombre: 'Gabinete 1', tipo: 'General' },
      { nombre: 'Gabinete 2', tipo: 'Cirugía' },
    ],
  },
  {
    id: 'clinica-cortes-navarra',
    codigo: 'CRT',
    nombre: 'Clínica Cortés - Navarra',
    ciudad: 'Cortes / Tudela (Navarra)',
    direccion: 'Zona Ribera - Navarra',
    telefono: '948 000 102',
    horaInicio: 9,
    horaFin: 20,
    sillones: [{ nombre: 'Gabinete 1', tipo: 'General' }],
  },
  {
    id: 'clinica-zaragoza-cadena',
    codigo: 'ZGC',
    nombre: 'Clínica Zaragoza - Cadena',
    ciudad: 'Zaragoza',
    direccion: 'Sector Cadena',
    telefono: '976 000 103',
    horaInicio: 9,
    horaFin: 20,
    sillones: [{ nombre: 'Gabinete 1', tipo: 'Estética' }],
  },
];

async function main() {
  const contrasenaInicial = process.env.ADMIN_PASSWORD?.trim();

  if (!contrasenaInicial) {
    throw new Error(
      'Falta ADMIN_PASSWORD en el entorno. Ejecuta el seed con: ADMIN_PASSWORD="tu-clave" npx prisma db seed'
    );
  }

  // 1. Clínicas y sus gabinetes (idempotente por id)
  for (const clinica of CLINICAS_INICIALES) {
    await prisma.clinica.upsert({
      where: { id: clinica.id },
      update: {
        codigo: clinica.codigo,
        nombre: clinica.nombre,
        ciudad: clinica.ciudad,
        direccion: clinica.direccion,
        telefono: clinica.telefono,
        horaInicio: clinica.horaInicio,
        horaFin: clinica.horaFin,
        activa: true,
      },
      create: {
        id: clinica.id,
        codigo: clinica.codigo,
        nombre: clinica.nombre,
        ciudad: clinica.ciudad,
        direccion: clinica.direccion,
        telefono: clinica.telefono,
        activa: true,
        horaInicio: clinica.horaInicio,
        horaFin: clinica.horaFin,
        sillones: {
          create: clinica.sillones.map((s) => ({ nombre: s.nombre, tipo: s.tipo })),
        },
      },
    });
    console.log(`Clínica lista: ${clinica.nombre}`);
  }

  // 2. Cuenta de gestor general (idempotente por email)
  const gestor = await prisma.usuario.upsert({
    where: { email: 'gestor@clinica.local' },
    update: {
      activo: true,
      rol: 'GERENCIA',
      especialidad: 'Dirección y Administración Multiclínica',
      nombre: 'Gestor General',
      apellidos: '',
      seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas', 'calendario', 'catalogo', 'inventario', 'facturacion', 'proceso', 'consentimientos'],
    },
    create: {
      nombre: 'Gestor General',
      apellidos: '',
      email: 'gestor@clinica.local',
      rol: 'GERENCIA',
      activo: true,
      passwordHash: hashearPassword(contrasenaInicial),
      especialidad: 'Dirección y Administración Multiclínica',
      clinicasPermitidas: [],
      seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas', 'calendario', 'catalogo', 'inventario', 'facturacion', 'proceso', 'consentimientos'],
    },
  });

  // 3. Catálogo inicial de prestaciones + inventario de arranque.
  //    PRECIOS ORIENTATIVOS de mercado: la clínica debe revisarlos y
  //    ajustarlos a sus tarifas reales desde la sección Catálogo.
  //    (Idempotente: solo crea si el código no existe.)
  await sembrarCatalogo();

  console.log('Seed completado.');
  console.log('  · Cuenta de acceso: «Gestor General» / gestor@clinica.local');
  console.log(
    '  · Contraseña: la indicada en ADMIN_PASSWORD (cámbiala pronto desde Profesionales).'
  );
  console.log(`  · Id de gestor: ${gestor.id}`);
}

interface MaterialSeed {
  ref: string;
  cantidad: number;
  unidad?: string;
}

const INVENTARIO_SEED: {
  referencia: string;
  nombre: string;
  categoria: string;
  cantidadActual: number;
  stockMinimo: number;
  unidad: string;
  precioUnitario: number;
  proveedor: string;
}[] = [
  { referencia: 'STK-GUANTE-M', nombre: 'Guantes de nitrilo talla M', categoria: 'Protección', cantidadActual: 200, stockMinimo: 40, unidad: 'ud', precioUnitario: 0.12, proveedor: 'Dental Depot' },
  { referencia: 'STK-MASC-CIR', nombre: 'Mascarilla quirúrgica', categoria: 'Protección', cantidadActual: 150, stockMinimo: 30, unidad: 'ud', precioUnitario: 0.08, proveedor: 'Dental Depot' },
  { referencia: 'STK-ANEST-ART', nombre: 'Anestésico articaina 4% con epinefrina (caja 50 carpules)', categoria: 'Farmacológico', cantidadActual: 50, stockMinimo: 10, unidad: 'ud', precioUnitario: 0.9, proveedor: 'Molisxoin' },
  { referencia: 'STK-COMP-A2', nombre: 'Resina compuesta A2 (jeringa 4 g)', categoria: 'Material clínico', cantidadActual: 12, stockMinimo: 3, unidad: 'ud', precioUnitario: 18.5, proveedor: 'Ivoclar' },
  { referencia: 'STK-ACIDO-FOS', nombre: 'Ácido ortofosfórico al 37% (jeringa)', categoria: 'Material clínico', cantidadActual: 8, stockMinimo: 2, unidad: 'ud', precioUnitario: 6.2, proveedor: 'Ivoclar' },
  { referencia: 'STK-ADHESIVO', nombre: 'Adhesivo universal (botella 5 ml)', categoria: 'Material clínico', cantidadActual: 6, stockMinimo: 2, unidad: 'ud', precioUnitario: 24.0, proveedor: 'Ivoclar' },
  { referencia: 'STK-BROCHA', nombre: 'Cepillo de profilaxis (caja 100)', categoria: 'Consumible higiene', cantidadActual: 4, stockMinimo: 1, unidad: 'caja', precioUnitario: 14.0, proveedor: 'Dental Depot' },
  { referencia: 'STK-PASTA-PROF', nombre: 'Pasta de profilaxis con flúor (vaso 250 g)', categoria: 'Consumible higiene', cantidadActual: 3, stockMinimo: 1, unidad: 'ud', precioUnitario: 9.5, proveedor: 'Dental Depot' },
  { referencia: 'STK-SUTURA-3', nombre: 'Sutura seda 3/0 con aguja (caja 25)', categoria: 'Quirúrgico', cantidadActual: 2, stockMinimo: 1, unidad: 'caja', precioUnitario: 16.8, proveedor: 'CeraGap' },
  { referencia: 'STK-GASA-EST', nombre: 'Gasas estériles 10x10 (paquete 100)', categoria: 'Quirúrgico', cantidadActual: 5, stockMinimo: 2, unidad: 'caja', precioUnitario: 5.4, proveedor: 'CeraGap' },
  { referencia: 'STK-LIMPIEZA-CIRC', nombre: 'Ampollas limpieza circuito agua (caja 30)', categoria: 'Mantenimiento', cantidadActual: 2, stockMinimo: 1, unidad: 'caja', precioUnitario: 32.0, proveedor: 'Dürr Dental' },
  { referencia: 'STK-BATA-DESC', nombre: 'Bata desechable (paquete 50)', categoria: 'Protección', cantidadActual: 3, stockMinimo: 1, unidad: 'caja', precioUnitario: 21.0, proveedor: 'CeraGap' },
];

interface PrestacionSeed {
  codigo: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  precio: number;
  costeMateriales: number;
  duracionMinutos: number;
  sesionesEstimadas: number;
  requiereLab: boolean;
  materiales: MaterialSeed[];
}

const CATALOGO_SEED: PrestacionSeed[] = [
  // EMPASTES
  { codigo: 'CAT-0001', nombre: 'Empaste composite una cara', categoria: 'Empastes', descripcion: 'Reconstrucción de caries con resina compuesta fotopolimerizable en una cara de la pieza.', precio: 60, costeMateriales: 8, duracionMinutos: 30, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 1 }, { ref: 'STK-COMP-A2', cantidad: 1 }, { ref: 'STK-ACIDO-FOS', cantidad: 1 }, { ref: 'STK-ADHESIVO', cantidad: 1 }] },
  { codigo: 'CAT-0002', nombre: 'Empaste composite dos caras', categoria: 'Empastes', descripcion: 'Obturación de resina en dos caras de la pieza dental.', precio: 80, costeMateriales: 10, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 1 }, { ref: 'STK-COMP-A2', cantidad: 1 }, { ref: 'STK-ACIDO-FOS', cantidad: 1 }, { ref: 'STK-ADHESIVO', cantidad: 1 }] },
  { codigo: 'CAT-0003', nombre: 'Empaste composite tres o más caras', categoria: 'Empastes', descripcion: 'Reconstrucción extensa de la pieza con resina en varias caras.', precio: 100, costeMateriales: 13, duracionMinutos: 60, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-COMP-A2', cantidad: 1 }, { ref: 'STK-ACIDO-FOS', cantidad: 1 }, { ref: 'STK-ADHESIVO', cantidad: 1 }] },
  // HIGIENE
  { codigo: 'CAT-0010', nombre: 'Revisión anual con higiene', categoria: 'Higiene', descripcion: 'Revisión de la boca, eliminación de sarro con ultrasonidos y pulido con pasta de profilaxis.', precio: 55, costeMateriales: 5, duracionMinutos: 40, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-MASC-CIR', cantidad: 1 }, { ref: 'STK-BROCHA', cantidad: 1 }, { ref: 'STK-PASTA-PROF', cantidad: 1 }] },
  { codigo: 'CAT-0011', nombre: 'Higiene completa con flúor', categoria: 'Higiene', descripcion: 'Limpieza profunda con detartraje, pulido y aplicación de flúor tópico.', precio: 70, costeMateriales: 7, duracionMinutos: 50, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-MASC-CIR', cantidad: 1 }, { ref: 'STK-BROCHA', cantidad: 1 }, { ref: 'STK-PASTA-PROF', cantidad: 2 }] },
  // CIRUGÍA
  { codigo: 'CAT-0020', nombre: 'Extracción simple', categoria: 'Cirugía', descripcion: 'Exodoncia de pieza permanente con anestesia local.', precio: 90, costeMateriales: 9, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-GASA-EST', cantidad: 3 }, { ref: 'STK-SUTURA-3', cantidad: 1 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  { codigo: 'CAT-0021', nombre: 'Extracción cordal incluido (quirúrgica)', categoria: 'Cirugía', descripcion: 'Cirugía de muela del juicio incluida con osteotomía y sutura.', precio: 220, costeMateriales: 22, duracionMinutos: 75, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 6 }, { ref: 'STK-ANEST-ART', cantidad: 3 }, { ref: 'STK-GASA-EST', cantidad: 6 }, { ref: 'STK-SUTURA-3', cantidad: 2 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  { codigo: 'CAT-0022', nombre: 'Extracción cordal simple (erupcionado)', categoria: 'Cirugía', descripcion: 'Exodoncia sencilla de cordal totalmente erupcionado.', precio: 120, costeMateriales: 12, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-GASA-EST', cantidad: 4 }] },
  { codigo: 'CAT-0023', nombre: 'Frenectomía', categoria: 'Cirugía', descripcion: 'Liberación quirúrgica del frenillo labial o lingual.', precio: 150, costeMateriales: 15, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-GASA-EST', cantidad: 4 }, { ref: 'STK-SUTURA-3', cantidad: 1 }] },
  // ENDODONCIA
  { codigo: 'CAT-0030', nombre: 'Endodoncia unirradicular', categoria: 'Endodoncia', descripcion: 'Tratamiento de conductos en pieza de una raíz (incisivos y caninos).', precio: 180, costeMateriales: 18, duracionMinutos: 75, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  { codigo: 'CAT-0031', nombre: 'Endodoncia multirradicular', categoria: 'Endodoncia', descripcion: 'Tratamiento de conductos en molar con varias raíces.', precio: 240, costeMateriales: 24, duracionMinutos: 90, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 3 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  { codigo: 'CAT-0032', nombre: 'Reendodoncia', categoria: 'Endodoncia', descripcion: 'Retirada del empaste de conductos previo y nuevo tratamiento.', precio: 290, costeMateriales: 26, duracionMinutos: 90, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 3 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  // PRÓTESIS (con laboratorio)
  { codigo: 'CAT-0040', nombre: 'Corona metal-porcelana', categoria: 'Prótesis', descripcion: 'Funda de metal recubierta de porcelana sobre pieza tallada (incluye trabajo de laboratorio).', precio: 480, costeMateriales: 90, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0041', nombre: 'Corona totalmente cerámica', categoria: 'Prótesis', descripcion: 'Corona de disilicato de litio o zirconio con máxima estética (incluye laboratorio).', precio: 590, costeMateriales: 120, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0042', nombre: 'Prótesis parcial removible (esquelético)', categoria: 'Prótesis', descripcion: 'Estructura metálica removible con dientes de resina (incluye laboratorio y pruebas).', precio: 690, costeMateriales: 140, duracionMinutos: 60, sesionesEstimadas: 4, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0043', nombre: 'Prótesis completa resinada (una arcada)', categoria: 'Prótesis', descripcion: 'Dentadura completa de resina para una arcada (incluye pruebas de laboratorio).', precio: 790, costeMateriales: 160, duracionMinutos: 60, sesionesEstimadas: 4, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  // IMPLANTES
  { codigo: 'CAT-0050', nombre: 'Implante unitario con corona', categoria: 'Implantes', descripcion: 'Colocación de implante de titanio y corona de zirconio encima (cirugía + laboratorio).', precio: 1650, costeMateriales: 380, duracionMinutos: 90, sesionesEstimadas: 3, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 6 }, { ref: 'STK-ANEST-ART', cantidad: 3 }, { ref: 'STK-GASA-EST', cantidad: 6 }, { ref: 'STK-SUTURA-3', cantidad: 2 }, { ref: 'STK-BATA-DESC', cantidad: 2 }] },
  { codigo: 'CAT-0051', nombre: 'Corona sobre implante (fase protésica)', categoria: 'Implantes', descripcion: 'Fase de corona sobre implante ya integrado (incluye laboratorio).', precio: 690, costeMateriales: 150, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 1 }] },
  // ORTODONCIA
  { codigo: 'CAT-0060', nombre: 'Ortodoncia con brackets (tratamiento completo)', categoria: 'Ortodoncia', descripcion: 'Colocación de brackets metálicos, ajustes mensuales y retención al terminar.', precio: 2400, costeMateriales: 420, duracionMinutos: 60, sesionesEstimadas: 18, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }] },
  { codigo: 'CAT-0061', nombre: 'Ortodoncia invisible alineadores (arco completo)', categoria: 'Ortodoncia', descripcion: 'Tratamiento con férulas removibles transparentes (incluye escaneo y refinamientos).', precio: 3200, costeMateriales: 600, duracionMinutos: 45, sesionesEstimadas: 12, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }] },
  // ESTÉTICA
  { codigo: 'CAT-0070', nombre: 'Carillas de composite por diente', categoria: 'Estética', descripcion: 'Carilla estética directa con composite en una sola sesión.', precio: 180, costeMateriales: 28, duracionMinutos: 60, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-COMP-A2', cantidad: 1 }, { ref: 'STK-ACIDO-FOS', cantidad: 1 }, { ref: 'STK-ADHESIVO', cantidad: 1 }] },
  { codigo: 'CAT-0071', nombre: 'Blanqueamiento en consulta (una sesión)', categoria: 'Estética', descripcion: 'Blanqueamiento con lámpara de luz LED y gel de peróxido de alta concentración.', precio: 250, costeMateriales: 45, duracionMinutos: 75, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-MASC-CIR', cantidad: 1 }] },
  // RADIOLOGÍA
  { codigo: 'CAT-0080', nombre: 'Radiografía periapical', categoria: 'Radiología', descripcion: 'Radiografía digital de una pieza concreta.', precio: 20, costeMateriales: 1, duracionMinutos: 10, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0081', nombre: 'Ortopantomografía (ORTHOPANTOMOGRAM)', categoria: 'Radiología', descripcion: 'Radiografía panorámica de toda la boca.', precio: 45, costeMateriales: 2, duracionMinutos: 15, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0082', nombre: 'TAC cone beam (CBCT)', categoria: 'Radiología', descripcion: 'Tomografía computerizada 3D para planificación de implantes y cirugía.', precio: 120, costeMateriales: 4, duracionMinutos: 20, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  // URGENCIAS
  { codigo: 'CAT-0090', nombre: 'Urgencia: diagnóstico y analgesia', categoria: 'Urgencias', descripcion: 'Atención de urgencia con diagnóstico, radiografía si procede y pauta de dolor.', precio: 60, costeMateriales: 6, duracionMinutos: 30, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 1 }] },
  { codigo: 'CAT-0091', nombre: 'Urgencia: reconstrucción temporal', categoria: 'Urgencias', descripcion: 'Reconstrucción provisional de fractura hasta el tratamiento definitivo.', precio: 70, costeMateriales: 9, duracionMinutos: 30, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 1 }, { ref: 'STK-COMP-A2', cantidad: 1 }] },
  // CATÁLOGO DEL SOFTWARE ANTERIOR DE LA CLÍNICA (petición 19-dic-2026):
  // mismos nombres que usaban a diario para que presupuestos y procesos
  // se familiaricen desde el primer día. Precios orientativos.
  { codigo: 'CAT-0100', nombre: 'Consulta / Valoración', categoria: 'Otros', descripcion: 'Primera visita con exploración, diagnóstico y plan de tratamiento.', precio: 30, costeMateriales: 2, duracionMinutos: 30, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }] },
  { codigo: 'CAT-0101', nombre: 'Revisión', categoria: 'Otros', descripcion: 'Revisión de mantenimiento sin tratamiento el mismo día.', precio: 25, costeMateriales: 1, duracionMinutos: 20, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }] },
  { codigo: 'CAT-0102', nombre: 'Revisión postcirugía', categoria: 'Cirugía', descripcion: 'Control de cicatrización tras cirugía oral: retirada de suturas si procede.', precio: 30, costeMateriales: 2, duracionMinutos: 20, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }] },
  { codigo: 'CAT-0103', nombre: 'Ortodoncia / Ortopedia (control)', categoria: 'Ortodoncia', descripcion: 'Control mensual de aparatología fija o removible (brackets, ortopedia infantil).', precio: 40, costeMateriales: 3, duracionMinutos: 30, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }] },
  { codigo: 'CAT-0110', nombre: 'Estudio radiológico 3D (CBCT) ambas arcadas', categoria: 'Radiología', descripcion: 'Tomografía computerizada de ambas arcadas para planificación completa.', precio: 150, costeMateriales: 5, duracionMinutos: 25, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0111', nombre: 'Estudio radiológico 3D (CBCT) una sola arcada', categoria: 'Radiología', descripcion: 'Tomografía computerizada centrada en una arcada.', precio: 120, costeMateriales: 4, duracionMinutos: 20, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0112', nombre: 'Estudio radiológico 3D (CBCT) sectorial', categoria: 'Radiología', descripcion: 'Tomografía computerizada de un sector (tres o cuatro piezas).', precio: 90, costeMateriales: 3, duracionMinutos: 15, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0113', nombre: 'Escáner intraoral (modelado 3D)', categoria: 'Radiología', descripcion: 'Escaneo óptico de la boca para ortodoncia, prótesis e implantes sin impresiones.', precio: 60, costeMateriales: 2, duracionMinutos: 20, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0114', nombre: 'Telerradiografía lateral', categoria: 'Radiología', descripcion: 'Radiografía lateral del cráneo para estudio cefalométrico de ortodoncia.', precio: 60, costeMateriales: 2, duracionMinutos: 15, sesionesEstimadas: 1, requiereLab: false, materiales: [] },
  { codigo: 'CAT-0120', nombre: 'Gran reconstrucción', categoria: 'Empastes', descripcion: 'Reconstrucción amplia de pieza muy destruida con resina y técnicas incrementales.', precio: 130, costeMateriales: 16, duracionMinutos: 75, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }, { ref: 'STK-ANEST-ART', cantidad: 1 }, { ref: 'STK-COMP-A2', cantidad: 2 }, { ref: 'STK-ADHESIVO', cantidad: 1 }] },
  { codigo: 'CAT-0121', nombre: 'Corona acrílica', categoria: 'Prótesis', descripcion: 'Corona provisional o definitiva de acrílico (incluye laboratorio).', precio: 180, costeMateriales: 45, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0122', nombre: 'Corona metal', categoria: 'Prótesis', descripcion: 'Corona íntegramente metálica sobre pieza tallada (incluye laboratorio).', precio: 300, costeMateriales: 70, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0123', nombre: 'Corona composite', categoria: 'Prótesis', descripcion: 'Corona de composite con estratificación estética (incluye laboratorio).', precio: 240, costeMateriales: 55, duracionMinutos: 60, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0124', nombre: 'Pin y muñón de anclaje', categoria: 'Prótesis', descripcion: 'Anclaje intrarradicular y muñón para soportar la corona definitiva.', precio: 150, costeMateriales: 35, duracionMinutos: 60, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }] },
  { codigo: 'CAT-0125', nombre: 'Endodoncia birradicular', categoria: 'Endodoncia', descripcion: 'Tratamiento de conductos en pieza de dos raíces (premolares y algunos molares).', precio: 210, costeMateriales: 21, duracionMinutos: 90, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 2 }, { ref: 'STK-BATA-DESC', cantidad: 1 }] },
  { codigo: 'CAT-0126', nombre: 'Endodoncia en diente temporal', categoria: 'Endodoncia', descripcion: 'Pulpectomía o pulpotomía en diente de leche.', precio: 90, costeMateriales: 10, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 1 }] },
  { codigo: 'CAT-0127', nombre: 'Prótesis parcial resina superior', categoria: 'Prótesis', descripcion: 'Prótesis removible de resina en arcada superior (incluye pruebas de laboratorio).', precio: 390, costeMateriales: 90, duracionMinutos: 60, sesionesEstimadas: 3, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 1 }] },
  { codigo: 'CAT-0128', nombre: 'Prótesis parcial resina inferior', categoria: 'Prótesis', descripcion: 'Prótesis removible de resina en arcada inferior (incluye pruebas de laboratorio).', precio: 390, costeMateriales: 90, duracionMinutos: 60, sesionesEstimadas: 3, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }, { ref: 'STK-ANEST-ART', cantidad: 1 }] },
  { codigo: 'CAT-0129', nombre: 'Ataches (attachments)', categoria: 'Prótesis', descripcion: 'Anclajes de precisión para sobredentaduras y prótesis combinadas (por unidad, incluye laboratorio).', precio: 120, costeMateriales: 40, duracionMinutos: 45, sesionesEstimadas: 2, requiereLab: true, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 4 }] },
  { codigo: 'CAT-0130', nombre: 'Blanqueamiento interno por sesión', categoria: 'Estética', descripcion: 'Blanqueamiento de diente endodonciado por dentro, sesión a sesión.', precio: 60, costeMateriales: 12, duracionMinutos: 45, sesionesEstimadas: 1, requiereLab: false, materiales: [{ ref: 'STK-GUANTE-M', cantidad: 2 }] },
];

async function sembrarCatalogo() {
  // Inventario base (idempotente por referencia)
  const inventarioPorReferencia = new Map<string, string>();
  for (const item of INVENTARIO_SEED) {
    const creado = await prisma.itemStock.upsert({
      where: { referencia: item.referencia },
      update: {},
      create: item,
    });
    inventarioPorReferencia.set(item.referencia, creado.id);
  }
  console.log(`Inventario de arranque: ${inventarioPorReferencia.size} artículos.`);

  // Catálogo de prestaciones (idempotente por código)
  let nuevas = 0;
  for (const prestacion of CATALOGO_SEED) {
    const existe = await prisma.prestacionCatalogo.findUnique({
      where: { codigo: prestacion.codigo },
      select: { id: true },
    });
    if (existe) continue;

    const materiales = prestacion.materiales
      .map((m) => {
        const itemStockId = inventarioPorReferencia.get(m.ref) ?? null;
        const base = INVENTARIO_SEED.find((i) => i.referencia === m.ref);
        return {
          itemStockId,
          nombre: base?.nombre ?? m.ref,
          cantidad: m.cantidad,
          unidad: base?.unidad ?? m.unidad ?? 'ud',
        };
      })
      .filter((m) => m.itemStockId !== null || m.nombre.length > 0);

    await prisma.prestacionCatalogo.create({
      data: {
        codigo: prestacion.codigo,
        nombre: prestacion.nombre,
        categoria: prestacion.categoria,
        descripcion: prestacion.descripcion,
        precio: prestacion.precio,
        costeMateriales: prestacion.costeMateriales,
        duracionMinutos: prestacion.duracionMinutos,
        sesionesEstimadas: prestacion.sesionesEstimadas,
        requiereLab: prestacion.requiereLab,
        materiales,
        activo: true,
      },
    });
    nuevas += 1;
  }
  console.log(`Catálogo de prestaciones: ${nuevas} nuevas (${CATALOGO_SEED.length} definidas, precios orientativos).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
