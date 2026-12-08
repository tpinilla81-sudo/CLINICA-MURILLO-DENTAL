export type SeccionIndice =
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'clinicas';

export interface ProfesionalClinica {
  id: string;
  nombre: string;
  especialidad?: string;
  color?: string;
}

export interface DespachoClinica {
  id: string;
  nombre: string;
  tipo?: string;
}

export interface ClinicaItem {
  id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
  direccion: string;
  telefono: string;
  activa: boolean;
  horaInicio: number;
  horaFin: number;
  profesionales: ProfesionalClinica[];
  despachos: DespachoClinica[];
  integrantes?: string[];
}

export interface CuentaAcceso {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  especialidadOrCargo: string;
  password?: string;
  activo?: boolean;
  clinicasPermitidas: string[];
  seccionesPermitidas: SeccionIndice[];
}

export const STORAGE_CLINICAS_KEY = 'murillo_clinicas_v1';
export const STORAGE_CLINICA_ACTIVA_KEY = 'murillo_clinica_activa_v1';
export const STORAGE_CUENTAS_KEY = 'murillo_cuentas_permisos_v1';
export const STORAGE_SESION_ACTIVA_KEY = 'murillo_sesion_activa_v1';

export const CLINICAS_INICIALES: ClinicaItem[] = [
  {
    id: 'clinica-zaragoza-madrid',
    codigo: 'ZGM',
    nombre: 'Clínica Zaragoza - Madrid',
    ciudad: 'Zaragoza',
    direccion: 'Pº Independencia / Zona Centro',
    telefono: '976 000 101',
    activa: true,
    horaInicio: 9,
    horaFin: 20,
    profesionales: [
      {
        id: 'prof-pablo',
        nombre: 'Dr. Pablo Murillo',
        especialidad: 'Implantología y Cirugía',
        color: '#0e848d',
      },
      {
        id: 'prof-diego',
        nombre: 'Dr. Diego',
        especialidad: 'Ortodoncia e Invisalign',
        color: '#2563eb',
      },
    ],
    despachos: [
      { id: 'gab-1', nombre: 'Gabinete 1', tipo: 'General' },
      { id: 'gab-2', nombre: 'Gabinete 2', tipo: 'Cirugía' },
    ],
    integrantes: [],
  },
  {
    id: 'clinica-cortes-navarra',
    codigo: 'CRT',
    nombre: 'Clínica Cortés - Navarra',
    ciudad: 'Cortes / Tudela (Navarra)',
    direccion: 'Zona Ribera - Navarra',
    telefono: '948 000 102',
    activa: true,
    horaInicio: 9,
    horaFin: 20,
    profesionales: [
      {
        id: 'prof-pablo',
        nombre: 'Dr. Pablo Murillo',
        especialidad: 'Implantología y Cirugía',
        color: '#0e848d',
      },
    ],
    despachos: [
      { id: 'gab-crt-1', nombre: 'Gabinete 1', tipo: 'General' },
    ],
    integrantes: [],
  },
  {
    id: 'clinica-zaragoza-cadena',
    codigo: 'ZGC',
    nombre: 'Clínica Zaragoza - Cadena',
    ciudad: 'Zaragoza',
    direccion: 'Sector Cadena',
    telefono: '976 000 103',
    activa: true,
    horaInicio: 9,
    horaFin: 20,
    profesionales: [
      {
        id: 'prof-patricia',
        nombre: 'Dra. Patricia',
        especialidad: 'Odontología Conservadora y Estética',
        color: '#0d9488',
      },
    ],
    despachos: [
      { id: 'gab-zgc-1', nombre: 'Gabinete 1', tipo: 'Estética' },
    ],
    integrantes: [],
  },
];

export const CUENTAS_INICIALES: CuentaAcceso[] = [
  {
    id: 'cuenta-gestor',
    nombre: 'Gestor General',
    rol: 'GESTOR',
    especialidadOrCargo: 'Dirección y Administración Multiclínica',
    password: '',
    activo: true,
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'cuenta-amalia-castano',
    nombre: 'Amalia Castaño',
    rol: 'GESTOR',
    especialidadOrCargo: 'Dirección de Operaciones. Gestión y Servicio al Paciente',
    password: '',
    activo: true,
    clinicasPermitidas: [],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas'],
  },
  {
    id: 'cuenta-pablo',
    nombre: 'Dr. Pablo Murillo',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Implantología y Cirugía',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid', 'clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-diego',
    nombre: 'Dr. Diego',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Ortodoncia e Invisalign',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-patricia',
    nombre: 'Dra. Patricia',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Odontología Conservadora y Estética',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-cadena'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos', 'operativa'],
  },
  {
    id: 'cuenta-laura-lazaro',
    nombre: 'Laura Lázaro Perez',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Higienista bucodental',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-carol-adiego',
    nombre: 'Carol Adiego Sáez',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Higienista bucodental',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-cristina-marin',
    nombre: 'Cristina Marin Delgado',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Higienista bucodental',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-adrian-maximiano',
    nombre: 'Adrián Maximiano',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Cirujano Implantólogo',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-ana-zepeda',
    nombre: 'Dra Ana Zepeda',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Odontóloga Generalista',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
  {
    id: 'cuenta-berta-murillo',
    nombre: 'Dra Berta Murillo Zardoya',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Medicina de familia',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-zaragoza-madrid'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-ainhoa-lacaba',
    nombre: 'Ainhoa Lacaba',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Higienista',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes'],
  },
  {
    id: 'cuenta-sara',
    nombre: 'Sara',
    rol: 'PROFESIONAL',
    especialidadOrCargo: 'Odontóloga',
    password: '',
    activo: true,
    clinicasPermitidas: ['clinica-cortes-navarra'],
    seccionesPermitidas: ['agenda', 'pacientes', 'presupuestos'],
  },
];
