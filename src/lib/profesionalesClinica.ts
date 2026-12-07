export type RolUsuario = 'GESTOR' | 'PROFESIONAL';

export type SeccionPermitida =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa';

export interface ProfesionalClinica {
  id: string;
  nombre: string;
  puestoWeb: string;
  passwordHash: string;
  rol: RolUsuario;
  clinicasPermitidas: string[];
  seccionesPermitidas: SeccionPermitida[];
  activo: boolean;
}

export const PROFESIONALES_CLINICA: ProfesionalClinica[] = [
  {
    id: 'prof-pablo-murillo',
    nombre: 'Dr. Pablo Murillo Zardoya',
    puestoWeb: 'Cirujano. Implantólogo. Periodoncista (Colegiado Nº: 50000717)',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52', 'clinica-cortes'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
    activo: true,
  },
  {
    id: 'prof-patricia-perez',
    nombre: 'Dra. Patricia Pérez',
    puestoWeb: 'Odontóloga generalista',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
    activo: true,
  },
  {
    id: 'prof-diego-ruiz',
    nombre: 'Dr. Diego Ruiz',
    puestoWeb: 'Ortodoncista',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
    activo: true,
  },
  {
    id: 'prof-amalia-castano',
    nombre: 'Amalia Castaño',
    puestoWeb: 'Dirección de Operaciones. Gestión y Servicio al Paciente',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52', 'clinica-cortes'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
    activo: true,
  },
  {
    id: 'prof-laura-lazaro',
    nombre: 'Laura Lázaro Perez',
    puestoWeb: 'Higienista bucodental',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes'],
    activo: true,
  },
  {
    id: 'prof-carol-adiego',
    nombre: 'Carol Adiego Sáez',
    puestoWeb: 'Higienista bucodental',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes'],
    activo: true,
  },
  {
    id: 'prof-cristina-marin',
    nombre: 'Cristina Marin Delgado',
    puestoWeb: 'Higienista bucodental',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes'],
    activo: true,
  },
  {
    id: 'prof-adrian-maximiano',
    nombre: 'Adrián Maximiano',
    puestoWeb: 'Cirujano Implantólogo',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
    activo: true,
  },
  {
    id: 'prof-ana-zepeda',
    nombre: 'Dra Ana Zepeda',
    puestoWeb: 'Odontóloga Generalista',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-madrid-157', 'clinica-marques-52'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
    activo: true,
  },
  {
    id: 'prof-berta-murillo',
    nombre: 'Dra Berta Murillo Zardoya',
    puestoWeb: 'Medicina de familia · Clínica Cortes Navarra',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-cortes'],
    seccionesPermitidas: ['agenda', 'pacientes'],
    activo: true,
  },
  {
    id: 'prof-ainhoa-lacaba',
    nombre: 'Ainhoa Lacaba',
    puestoWeb: 'Higienista',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-cortes'],
    seccionesPermitidas: ['agenda', 'pacientes'],
    activo: true,
  },
  {
    id: 'prof-sara',
    nombre: 'Sara',
    puestoWeb: 'Odontóloga',
    passwordHash: 'REEMPLAZAR_POR_HASH_REAL',
    rol: 'PROFESIONAL',
    clinicasPermitidas: ['clinica-cortes'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
    activo: true,
  },
];
