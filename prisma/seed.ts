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
      seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
    },
  });

  console.log('Seed completado.');
  console.log('  · Cuenta de acceso: «Gestor General» / gestor@clinica.local');
  console.log(
    '  · Contraseña: la indicada en ADMIN_PASSWORD (cámbiala pronto desde Profesionales).'
  );
  console.log(`  · Id de gestor: ${gestor.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
