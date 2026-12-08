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

// ============================================================================
// PILAR 01 / PILAR 02 · PACIENTES, AGENDA, HISTORIA CLÍNICA Y TETOQUE
// ============================================================================

export interface Paciente {
  id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  dni?: string;
  clinicaId: string;
  alergias?: string;
  medicacion?: string;
  consentimientoFirmado?: boolean;
  fechaAlta: string;
}

export type EstadoPiezaDental =
  | 'sano'
  | 'caries'
  | 'obturacion'
  | 'corona'
  | 'implante'
  | 'endodoncia'
  | 'ausente';

export interface NotaClinica {
  id: string;
  pacienteId: string;
  fecha: string;
  profesional: string;
  motivo: string;
  evolucion: string;
}

export interface SeguimientoTetoque {
  id: string;
  pacienteId: string;
  fechaRegistro: string;
  piezaRef?: string;
  tratamientoRef: string;
  oclusionSensibilidad:
    | 'sin_molestias'
    | 'toque_oclusal'
    | 'sensibilidad'
    | 'molestia_revision';
  observaciones: string;
  revisionProgramadaFecha?: string;
  recordatorioWhatsappProgramado: boolean;
  resuelto: boolean;
}

export interface CitaAgenda {
  id: string;
  pacienteId: string; // Obligatorio: debe existir en Pacientes
  clinicaId: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  duracionMin: number;
  profesional: string;
  sillon: string;
  tratamiento: string;
  estado: 'programada' | 'confirmada' | 'completada' | 'cancelada';
  notas?: string;
}

export const STORAGE_CLINICAS_KEY = 'murillo_clinicas_v1';
export const STORAGE_CLINICA_ACTIVA_KEY = 'murillo_clinica_activa_v1';
export const STORAGE_CUENTAS_KEY = 'murillo_cuentas_permisos_v1';
export const STORAGE_SESION_ACTIVA_KEY = 'murillo_sesion_activa_v1';

export const STORAGE_PACIENTES_KEY = 'murillo_pacientes_v1';
export const STORAGE_CITAS_KEY = 'murillo_citas_agenda_v1';
export const STORAGE_NOTAS_CLINICAS_KEY = 'murillo_notas_clinicas_v1';
export const STORAGE_ODONTOGRAMA_KEY = 'murillo_odontograma_v1';
export const STORAGE_TETOQUE_KEY = 'murillo_pilar_tetoque_v1';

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
    despachos: [{ id: 'gab-crt-1', nombre: 'Gabinete 1', tipo: 'General' }],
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
    despachos: [{ id: 'gab-zgc-1', nombre: 'Gabinete 1', tipo: 'Estética' }],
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

export const PACIENTES_INICIALES: Paciente[] = [
  {
    id: 'pac-1',
    nombre: 'Lucía',
    apellidos: 'Navarro Gil',
    telefono: '610223344',
    dni: '72811490A',
    clinicaId: 'clinica-zaragoza-madrid',
    alergias: 'Ninguna conocida',
    medicacion: 'Ninguna',
    consentimientoFirmado: true,
    fechaAlta: '2026-09-15',
  },
  {
    id: 'pac-2',
    nombre: 'Carlos',
    apellidos: 'Sánchez Ruiz',
    telefono: '655889900',
    dni: '16590234M',
    clinicaId: 'clinica-cortes-navarra',
    alergias: 'Penicilina',
    medicacion: 'Antihipertensivo diario',
    consentimientoFirmado: true,
    fechaAlta: '2026-10-02',
  },
];

export function notificarCambioClinica() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

export function leerPacientes(): Paciente[] {
  if (typeof window === 'undefined') return PACIENTES_INICIALES;
  try {
    const raw = localStorage.getItem(STORAGE_PACIENTES_KEY);
    if (raw === null) {
      localStorage.setItem(STORAGE_PACIENTES_KEY, JSON.stringify(PACIENTES_INICIALES));
      return PACIENTES_INICIALES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : PACIENTES_INICIALES;
  } catch {
    return PACIENTES_INICIALES;
  }
}

export function guardarPacientes(lista: Paciente[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PACIENTES_KEY, JSON.stringify(lista));
    notificarCambioClinica();
  } catch {}
}

export function existePacienteEnPadron(pacienteId: string, pacientes: Paciente[]): boolean {
  if (!pacienteId) return false;
  return pacientes.some((p) => p.id === pacienteId);
}

export function leerCitas(): CitaAgenda[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_CITAS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarCitas(lista: CitaAgenda[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CITAS_KEY, JSON.stringify(lista));
    notificarCambioClinica();
  } catch {}
}

export function leerNotasClinicas(): NotaClinica[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_NOTAS_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarNotasClinicas(lista: NotaClinica[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_NOTAS_CLINICAS_KEY, JSON.stringify(lista));
    notificarCambioClinica();
  } catch {}
}

export function leerOdontogramaPorPaciente(): Record<string, Record<string, EstadoPiezaDental>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_ODONTOGRAMA_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function guardarOdontogramaPorPaciente(
  data: Record<string, Record<string, EstadoPiezaDental>>
) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_ODONTOGRAMA_KEY, JSON.stringify(data));
    notificarCambioClinica();
  } catch {}
}

export function leerSeguimientosTetoque(): SeguimientoTetoque[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_TETOQUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarSeguimientosTetoque(lista: SeguimientoTetoque[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_TETOQUE_KEY, JSON.stringify(lista));
    notificarCambioClinica();
  } catch {}
}
