/**
 * REGLAS DE NEGOCIO de la clínica (Pilares 01, 02 y 07) — funciones PURAS con
 * dependencias inyectadas, de modo que se puedan testear sin base de datos.
 *
 * Reglas (según AGENTS.md y la arquitectura de los 7 pilares):
 *  1. Nunca agendar citas en fechas bloqueadas por CierreEmpresa (bloqueaAgenda=true)
 *     que afecten a la clínica de la cita.
 *  2. Nunca agendar si el doctor asignado tiene una AusenciaPersonal APROBADA
 *     que cubra la fecha de la cita.
 *  3. No programar recordatorios de WhatsApp si el paciente tiene
 *     aceptaWhatsapp=false o si la fecha cae en un CierreEmpresa con
 *     pausaWhatsapp=true.
 *  4. Un sillón y un doctor no pueden tener dos citas vivas solapadas.
 */

import type { EstadoCita } from '@prisma/client';

export interface CierreRango {
  id: string;
  titulo: string;
  fechaInicio: Date;
  fechaFin: Date;
  bloqueaAgenda: boolean;
  pausaWhatsapp: boolean;
  clinicaId: string | null; // null = afecta a todas las clínicas
}

export interface AusenciaRango {
  id: string;
  usuarioId: string;
  tipo?: string;
  fechaInicio: Date;
  fechaFin: Date;
  estado: string;
}

export interface TramoOcupado {
  fechaHoraInicio: Date;
  duracionMinutos: number;
}

export interface DependenciasReglas {
  leerCierres(clinicaId: string | null): Promise<CierreRango[]>;
  leerAusenciasDoctor(doctorId: string): Promise<AusenciaRango[]>;
  leerCitasDeSillon(
    sillonId: string,
    desde: Date,
    hasta: Date,
    excluirCitaId: string | null
  ): Promise<TramoOcupado[]>;
  leerCitasDeDoctor(
    doctorId: string,
    desde: Date,
    hasta: Date,
    excluirCitaId: string | null
  ): Promise<TramoOcupado[]>;
}

export interface InputValidarCita {
  fechaHoraInicio: Date;
  duracionMinutos: number;
  clinicaId: string | null;
  doctorId: string | null;
  sillonId: string | null;
  excluirCitaId?: string | null;
  /** El usuario confirmó expresamente citar al profesional en su ausencia. */
  aceptaAusenciaDoctor?: boolean;
}

export interface ResultadoDisponibilidad {
  permitida: boolean;
  motivoBloqueo?: string;
  /** Bloqueo salvable con confirmación explícita del usuario (ausencias). */
  requiereConfirmacion?: 'AUSENCIA_DOCTOR';
}

const ESTADOS_QUE_LIBERAN_SITIO: EstadoCita[] = ['CANCELADA', 'NO_PRESENTADO'];

/** Día (00:00 hora local) de un Date — los cierres y ausencias se comparan por día natural. */
export function inicioDelDia(d: Date): Date {
  const copia = new Date(d);
  copia.setHours(0, 0, 0, 0);
  return copia;
}

export function finDelDia(d: Date): Date {
  const copia = new Date(d);
  copia.setHours(23, 59, 59, 999);
  return copia;
}

/** ¿El día de la cita cae dentro del rango [inicio, fin] del cierre/ausencia? */
export function diaEnRango(dia: Date, rangoInicio: Date, rangoFin: Date): boolean {
  const desde = inicioDelDia(rangoInicio).getTime();
  const hasta = finDelDia(rangoFin).getTime();
  const t = inicioDelDia(dia).getTime();
  return t >= desde && t <= hasta;
}

export function tramosSeSolapan(
  aInicio: Date,
  aFin: Date,
  bInicio: Date,
  bFin: Date
): boolean {
  return aInicio.getTime() < bFin.getTime() && aFin.getTime() > bInicio.getTime();
}

function cierreAfectaClinica(cierre: CierreRango, clinicaId: string | null): boolean {
  return cierre.clinicaId === null || cierre.clinicaId === clinicaId;
}

/** Etiqueta legible del tipo de ausencia (VACACIONES, BAJA_MEDICA, ...). */
function aEtiquetaTipo(tipo?: string): string {
  const mapa: Record<string, string> = {
    VACACIONES: 'vacaciones',
    BAJA_MEDICA: 'baja médica',
    ASUNTO_PROPIO: 'asunto propio',
    FORMACION: 'formación',
  };
  if (!tipo) return 'ausencia';
  return mapa[tipo] || tipo.toLowerCase().replace(/_/g, ' ');
}

/** dd/mm/aaaa local, para mensajes de bloqueo. */
function formatearFechaCorta(d: Date): string {
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${d.getFullYear()}`;
}

/**
 * REGLA 1 + 2 + 4: valida si una cita puede agendarse.
 */
export async function validarDisponibilidadCita(
  deps: DependenciasReglas,
  input: InputValidarCita
): Promise<ResultadoDisponibilidad> {
  const inicio = input.fechaHoraInicio;
  if (Number.isNaN(inicio.getTime())) {
    return { permitida: false, motivoBloqueo: 'La fecha u hora de la cita no es válida.' };
  }

  const duracion = Number.isFinite(input.duracionMinutos) && input.duracionMinutos > 0
    ? Math.floor(input.duracionMinutos)
    : 30;
  const fin = new Date(inicio.getTime() + duracion * 60 * 1000);

  // Regla 1: cierres de empresa que bloquean la agenda de esa clínica
  const cierres = await deps.leerCierres(input.clinicaId);
  const cierreBloqueante = cierres.find(
    (c) =>
      c.bloqueaAgenda &&
      cierreAfectaClinica(c, input.clinicaId) &&
      diaEnRango(inicio, c.fechaInicio, c.fechaFin)
  );
  if (cierreBloqueante) {
    return {
      permitida: false,
      motivoBloqueo: `No se puede agendar: «${cierreBloqueante.titulo}» bloquea la agenda en esas fechas.`,
    };
  }

  // Regla 2: ausencia aprobada del doctor. Puede salvarse si el usuario la
  // confirma expresamente (la agenda pregunta y el usuario acepta).
  if (input.doctorId && !input.aceptaAusenciaDoctor) {
    const ausencias = await deps.leerAusenciasDoctor(input.doctorId);
    const ausenciaActiva = ausencias.find(
      (a) => a.estado === 'APROBADA' && diaEnRango(inicio, a.fechaInicio, a.fechaFin)
    );
    if (ausenciaActiva) {
      const etiquetaTipo = aEtiquetaTipo(ausenciaActiva.tipo);
      return {
        permitida: false,
        motivoBloqueo:
          `El profesional tiene una ausencia aprobada (${etiquetaTipo}) del ` +
          `${formatearFechaCorta(ausenciaActiva.fechaInicio)} al ${formatearFechaCorta(ausenciaActiva.fechaFin)}. ` +
          'Confirma si quieres citarle de todos modos.',
        requiereConfirmacion: 'AUSENCIA_DOCTOR',
      };
    }
  }

  const desde = inicioDelDia(inicio);
  const hasta = finDelDia(fin);

  // Regla 4a: solapamiento de sillón
  if (input.sillonId) {
    const citasSillon = await deps.leerCitasDeSillon(
      input.sillonId,
      desde,
      hasta,
      input.excluirCitaId ?? null
    );
    const solapeSillon = citasSillon.some((c) => {
      const cFin = new Date(new Date(c.fechaHoraInicio).getTime() + (c.duracionMinutos || 30) * 60 * 1000);
      return tramosSeSolapan(inicio, fin, new Date(c.fechaHoraInicio), cFin);
    });
    if (solapeSillon) {
      return {
        permitida: false,
        motivoBloqueo: 'El sillón/gabinete ya tiene otra cita en ese tramo horario.',
      };
    }
  }

  // Regla 4b: solapamiento de doctor
  if (input.doctorId) {
    const citasDoctor = await deps.leerCitasDeDoctor(
      input.doctorId,
      desde,
      hasta,
      input.excluirCitaId ?? null
    );
    const solapeDoctor = citasDoctor.some((c) => {
      const cFin = new Date(new Date(c.fechaHoraInicio).getTime() + (c.duracionMinutos || 30) * 60 * 1000);
      return tramosSeSolapan(inicio, fin, new Date(c.fechaHoraInicio), cFin);
    });
    if (solapeDoctor) {
      return {
        permitida: false,
        motivoBloqueo: 'El profesional ya tiene otra cita en ese tramo horario.',
      };
    }
  }

  return { permitida: true };
}

/**
 * REGLA 3 (parte A): ¿está WhatsApp pausado por un cierre para esa fecha/clínica?
 */
export function estaWhatsappPausadoPorCierre(
  cierres: CierreRango[],
  fecha: Date,
  clinicaId: string | null
): boolean {
  return cierres.some(
    (c) =>
      c.pausaWhatsapp &&
      cierreAfectaClinica(c, clinicaId) &&
      diaEnRango(fecha, c.fechaInicio, c.fechaFin)
  );
}

/**
 * REGLA 3 (completa): ¿debe crearse recordatorio de WhatsApp para esta cita?
 */
export function debeCrearRecordatorioWhatsapp(params: {
  aceptaWhatsappPaciente: boolean;
  fechaCita: Date;
  clinicaId: string | null;
  cierres: CierreRango[];
}): { crear: boolean; motivo?: string } {
  if (!params.aceptaWhatsappPaciente) {
    return { crear: false, motivo: 'El paciente no acepta WhatsApp.' };
  }
  if (estaWhatsappPausadoPorCierre(params.cierres, params.fechaCita, params.clinicaId)) {
    return { crear: false, motivo: 'WhatsApp pausado por cierre de empresa en esas fechas.' };
  }
  return { crear: true };
}

/** Estados de cita que dejan libre un tramo (no cuentan para solapes). */
export function estadoLiberaSitio(estado: EstadoCita): boolean {
  return ESTADOS_QUE_LIBERAN_SITIO.includes(estado);
}

/** Normaliza un teléfono español a dígitos con prefijo +34 (para WhatsApp). */
export function normalizarTelefonoWa(telefono: string): string | null {
  const digitos = telefono.replace(/[^0-9]/g, '');
  if (digitos.length < 8) return null;
  return digitos.startsWith('34') ? digitos : `34${digitos}`;
}

/** Construye un enlace wa.me listo para que recepción pulse y envíe. */
export function construirEnlaceWaMe(telefono: string, mensaje: string): string | null {
  const normalizado = normalizarTelefonoWa(telefono);
  if (!normalizado) return null;
  return `https://wa.me/${normalizado}?text=${encodeURIComponent(mensaje)}`;
}

/** Plantilla del recordatorio de la clínica. */
export function plantillaRecordatorioCita(params: {
  nombrePaciente: string;
  fechaHoraInicio: Date;
  clinicaNombre: string;
}): string {
  const fecha = params.fechaHoraInicio.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
  const hora = params.fechaHoraInicio.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Hola ${params.nombrePaciente}, le recordamos su cita en ${params.clinicaNombre} el ${fecha} a las ${hora}. Si no puede asistir, respóndanos para cambiarla. ¡Gracias!`;
}
