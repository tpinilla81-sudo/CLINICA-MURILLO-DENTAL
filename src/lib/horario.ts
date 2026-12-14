/**
 * Horario semanal de clínica — MÓDULO COMPARTIDO (cliente y servidor).
 *
 * Estructura canónica (la que se guarda en Clinica.horarioSemanal):
 *   [{ dia: 1, tramos: [{ desde: '09:00', hasta: '14:00' }, { desde: '16:00', hasta: '20:00' }] }, ...]
 *   - dia: 0 (domingo) a 6 (sábado), convención de Date#getDay().
 *   - tramos: 0 = cerrado, 1 = jornada seguida, 2 = jornada partida.
 *   - horas "HH:MM" en pasos de 15 minutos, desde < hasta, sin solaparse.
 *
 * La validación es la misma en el cliente (para avisar al gestor) y en el
 * servidor (para rechazar lo que no cumpla las reglas).
 */

export interface TramoHorario {
  desde: string;
  hasta: string;
}

export interface DiaHorario {
  dia: number;
  tramos: TramoHorario[];
}

export const DIAS_SEMANA = [
  { dia: 1, etiqueta: 'Lunes' },
  { dia: 2, etiqueta: 'Martes' },
  { dia: 3, etiqueta: 'Miércoles' },
  { dia: 4, etiqueta: 'Jueves' },
  { dia: 5, etiqueta: 'Viernes' },
  { dia: 6, etiqueta: 'Sábado' },
  { dia: 0, etiqueta: 'Domingo' },
] as const;

const PATRON_HHMM = /^([01]\d|2[0-3]):(00|15|30|45)$/;

export function minutosDesdeHHMM(hhmm: string): number {
  if (!PATRON_HHMM.test(hhmm)) return -1;
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

export interface ResultadoValidacionHorario {
  ok: boolean;
  error?: string;
  valor?: DiaHorario[];
}

/**
 * Valida y normaliza un horario semanal recibido como JSON desconocido.
 * - Acepta solo días 0-6 sin duplicar.
 * - Máximo 2 tramos por día (seguido o partido).
 * - Horas en pasos de 15 minutos, desde < hasta, ordenados sin solaparse.
 * Devuelve el valor normalizado (días ordenados, tramos ordenados).
 */
export function validarHorarioSemanal(entrada: unknown): ResultadoValidacionHorario {
  if (!Array.isArray(entrada)) {
    return { ok: false, error: 'El horario debe ser una lista de días.' };
  }
  if (entrada.length > 7) {
    return { ok: false, error: 'El horario no puede tener más de 7 días.' };
  }

  const vistos = new Set<number>();
  const resultado: DiaHorario[] = [];

  for (const item of entrada) {
    if (typeof item !== 'object' || item === null) {
      return { ok: false, error: 'Cada día del horario debe ser un objeto.' };
    }
    const { dia, tramos } = item as { dia?: unknown; tramos?: unknown };

    if (!Number.isInteger(dia) || (dia as number) < 0 || (dia as number) > 6) {
      return { ok: false, error: 'El día de la semana debe ir de 0 (domingo) a 6 (sábado).' };
    }
    if (vistos.has(dia as number)) {
      return { ok: false, error: 'Hay días de la semana repetidos en el horario.' };
    }
    vistos.add(dia as number);

    if (!Array.isArray(tramos)) {
      return { ok: false, error: 'Cada día necesita su lista de tramos (vacía si está cerrado).' };
    }
    if (tramos.length > 2) {
      return { ok: false, error: 'Cada día admite como máximo 2 tramos (seguido o partido).' };
    }

    const tramosValidados: TramoHorario[] = [];
    for (const tramo of tramos) {
      if (typeof tramo !== 'object' || tramo === null) {
        return { ok: false, error: 'Cada tramo debe indicar desde y hasta.' };
      }
      const { desde, hasta } = tramo as { desde?: unknown; hasta?: unknown };
      if (typeof desde !== 'string' || typeof hasta !== 'string') {
        return { ok: false, error: 'Las horas del tramo deben ser texto "HH:MM".' };
      }
      if (!PATRON_HHMM.test(desde) || !PATRON_HHMM.test(hasta)) {
        return { ok: false, error: 'Las horas deben estar en pasos de 15 minutos (ej. 09:00, 14:15).' };
      }
      if (minutosDesdeHHMM(desde) >= minutosDesdeHHMM(hasta)) {
        return { ok: false, error: 'En cada tramo la hora de inicio debe ser anterior a la de fin.' };
      }
      tramosValidados.push({ desde, hasta });
    }

    tramosValidados.sort((a, b) => minutosDesdeHHMM(a.desde) - minutosDesdeHHMM(b.desde));
    if (tramosValidados.length === 2 && minutosDesdeHHMM(tramosValidados[0].hasta) > minutosDesdeHHMM(tramosValidados[1].desde)) {
      return { ok: false, error: 'Los dos tramos del día se solapan: revisa la jornada partida.' };
    }

    resultado.push({ dia: dia as number, tramos: tramosValidados });
  }

  resultado.sort((a, b) => a.dia - b.dia);
  return { ok: true, valor: resultado };
}

/** Tramos de un día concreto (por fecha ISO "YYYY-MM-DD"); [] si no hay horario o está cerrado. */
export function horarioDeDia(horarioSemanal: unknown, fechaISO: string): TramoHorario[] {
  if (!Array.isArray(horarioSemanal)) return [];
  const dia = new Date(`${fechaISO}T12:00:00`).getDay();
  const entrada = horarioSemanal.find((d) => typeof d === 'object' && d !== null && (d as DiaHorario).dia === dia) as
    | DiaHorario
    | undefined;
  if (!entrada || !Array.isArray(entrada.tramos)) return [];
  return entrada.tramos.filter(
    (t) => typeof t?.desde === 'string' && typeof t?.hasta === 'string'
  );
}

/** Rango resumido (hora de inicio mínima y fin máxima) para compatibilidad con horaInicio/horaFin. */
export function rangoResumido(horarioSemanal: unknown): { horaInicio: number; horaFin: number } | null {
  if (!Array.isArray(horarioSemanal) || horarioSemanal.length === 0) return null;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const d of horarioSemanal as DiaHorario[]) {
    for (const t of d.tramos || []) {
      min = Math.min(min, minutosDesdeHHMM(t.desde));
      max = Math.max(max, minutosDesdeHHMM(t.hasta));
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return {
    horaInicio: Math.floor(min / 60),
    horaFin: Math.ceil(max / 60),
  };
}

/** ¿Un momento "HH:MM" cae dentro de algún tramo del día? */
export function dentroDeHorario(tramos: TramoHorario[], hhmm: string): boolean {
  const m = minutosDesdeHHMM(hhmm);
  if (m < 0) return false;
  return tramos.some((t) => m >= minutosDesdeHHMM(t.desde) && m < minutosDesdeHHMM(t.hasta));
}

/** Etiqueta compacta de un día para mostrar en listados: "09:00-14:00 y 16:00-20:00" / "Cerrado". */
export function etiquetaDiaHorario(dia: DiaHorario | undefined): string {
  if (!dia || !dia.tramos || dia.tramos.length === 0) return 'Cerrado';
  return dia.tramos.map((t) => `${t.desde} a ${t.hasta}`).join(' y ');
}

/** Opciones "HH:MM" en pasos de 15 minutos para los desplegables. */
export function opcionesCuartoHora(desdeMin = 0, hastaMin = 24 * 60): string[] {
  const lista: string[] = [];
  for (let m = desdeMin; m <= hastaMin; m += 15) {
    const h = Math.floor(m / 60);
    const mm = m % 60;
    lista.push(`${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  }
  return lista;
}
