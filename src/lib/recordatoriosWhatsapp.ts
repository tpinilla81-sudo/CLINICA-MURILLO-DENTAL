'use client';

import { CitaAgenda, ClinicaItem, Paciente } from '@/lib/datosClinica';

export const STORAGE_CONFIG_WHATSAPP_KEY = 'murillo_config_whatsapp_citas_v1';
export const STORAGE_ENVIOS_WHATSAPP_KEY = 'murillo_envios_whatsapp_citas_v1';

export interface ConfigRecordatorioWhatsapp {
  activo: boolean;
  horasAntelacion: number; // ej. 24 o 48
  horaInicioEnvio: string; // ej. "09:00"
  horaFinEnvio: string; // ej. "20:00"
  incluirTratamiento: boolean;
  incluirProfesional: boolean;
  plantilla: string;
}

export interface RegistroEnvioWhatsapp {
  citaId: string;
  enviadoEn: string; // ISO timestamp
  telefonoDestino: string;
  mensajeGenerado: string;
  estado: 'preparado' | 'enviado';
}

export const CONFIG_WHATSAPP_POR_DEFECTO: ConfigRecordatorioWhatsapp = {
  activo: true,
  horasAntelacion: 24,
  horaInicioEnvio: '09:00',
  horaFinEnvio: '20:00',
  incluirTratamiento: true,
  incluirProfesional: true,
  plantilla:
    'Hola {nombre}, le recordamos su cita en {clinica} el día {fecha} a las {hora}{detalle_extra}. Si necesita modificarla, llámenos al {telefono_clinica}.',
};

export function leerConfigWhatsapp(): ConfigRecordatorioWhatsapp {
  if (typeof window === 'undefined') return CONFIG_WHATSAPP_POR_DEFECTO;
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_WHATSAPP_KEY);
    if (!raw) return CONFIG_WHATSAPP_POR_DEFECTO;
    const parsed = JSON.parse(raw);
    return {
      ...CONFIG_WHATSAPP_POR_DEFECTO,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return CONFIG_WHATSAPP_POR_DEFECTO;
  }
}

export function guardarConfigWhatsapp(config: ConfigRecordatorioWhatsapp): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CONFIG_WHATSAPP_KEY, JSON.stringify(config));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

export function leerEnviosWhatsapp(): Record<string, RegistroEnvioWhatsapp> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_ENVIOS_WHATSAPP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function guardarEnviosWhatsapp(
  envios: Record<string, RegistroEnvioWhatsapp>
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_ENVIOS_WHATSAPP_KEY, JSON.stringify(envios));
    window.dispatchEvent(new Event('murillo-clinica-changed'));
  } catch {}
}

export function limpiarTelefonoWhatsapp(telefono?: string): string {
  if (!telefono) return '';
  const soloDigitos = telefono.replace(/[^\d]/g, '');
  if (!soloDigitos) return '';
  // Si es número móvil español de 9 dígitos sin prefijo, anteponer 34
  if (soloDigitos.length === 9 && (soloDigitos.startsWith('6') || soloDigitos.startsWith('7'))) {
    return `34${soloDigitos}`;
  }
  return soloDigitos;
}

export function formatearMensajeCita(
  config: ConfigRecordatorioWhatsapp,
  cita: CitaAgenda,
  paciente?: Paciente,
  clinica?: ClinicaItem
): string {
  const nombre = paciente?.nombre?.trim() || 'paciente';
  const nombreCompleto = paciente
    ? `${paciente.nombre} ${paciente.apellidos}`.trim()
    : 'Paciente';

  const extras: string[] = [];
  if (config.incluirTratamiento && cita.tratamiento) {
    extras.push(`motivo: ${cita.tratamiento}`);
  }
  if (config.incluirProfesional && cita.profesional) {
    extras.push(`con ${cita.profesional}`);
  }
  const detalleExtra = extras.length > 0 ? ` (${extras.join(', ')})` : '';

  return config.plantilla
    .replaceAll('{paciente}', nombreCompleto)
    .replaceAll('{nombre}', nombre)
    .replaceAll('{fecha}', cita.fecha || '')
    .replaceAll('{hora}', cita.hora || '')
    .replaceAll('{clinica}', clinica?.nombre || 'la clínica')
    .replaceAll('{profesional}', cita.profesional || '')
    .replaceAll('{gabinete}', cita.sillon || '')
    .replaceAll('{tratamiento}', cita.tratamiento || '')
    .replaceAll('{telefono_clinica}', clinica?.telefono || '')
    .replaceAll('{detalle_extra}', detalleExtra)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function construirUrlWhatsapp(telefonoRaw: string | undefined, mensaje: string): string {
  const telefonoLimpio = limpiarTelefonoWhatsapp(telefonoRaw);
  const textoEncoded = encodeURIComponent(mensaje);
  if (telefonoLimpio) {
    return `https://wa.me/${telefonoLimpio}?text=${textoEncoded}`;
  }
  return `https://wa.me/?text=${textoEncoded}`;
}

export function citaDentroDeVentanaRecordatorio(
  cita: CitaAgenda,
  horasAntelacion: number,
  ahoraMs: number = Date.now()
): boolean {
  if (!cita || cita.estado === 'cancelada' || cita.estado === 'completada') {
    return false;
  }
  if (!cita.fecha) return false;
  const horaLimpia = cita.hora && /^\d{2}:\d{2}$/.test(cita.hora) ? cita.hora : '09:00';
  const fechaCitaMs = new Date(`${cita.fecha}T${horaLimpia}:00`).getTime();
  if (Number.isNaN(fechaCitaMs)) return false;

  const diferenciaHoras = (fechaCitaMs - ahoraMs) / (1000 * 60 * 60);
  return diferenciaHoras > 0 && diferenciaHoras <= Math.max(1, horasAntelacion);
}
