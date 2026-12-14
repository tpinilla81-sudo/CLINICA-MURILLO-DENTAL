import { describe, expect, it } from 'vitest';
import {
  dentroDeHorario,
  horarioDeDia,
  minutosDesdeHHMM,
  rangoResumido,
  validarHorarioSemanal,
} from '../src/lib/horario';

describe('horario semanal (seguido / partido, 15 minutos)', () => {
  it('acepta jornada seguida y jornada partida', () => {
    const seguido = validarHorarioSemanal([
      { dia: 1, tramos: [{ desde: '09:00', hasta: '20:00' }] },
    ]);
    expect(seguido.ok).toBe(true);

    const partido = validarHorarioSemanal([
      {
        dia: 2,
        tramos: [
          { desde: '09:00', hasta: '14:00' },
          { desde: '16:00', hasta: '20:00' },
        ],
      },
    ]);
    expect(partido.ok).toBe(true);
    expect(partido.valor?.[0].tramos).toHaveLength(2);
  });

  it('acepta cuartos de hora', () => {
    const ok = validarHorarioSemanal([
      { dia: 3, tramos: [{ desde: '08:15', hasta: '14:45' }] },
    ]);
    expect(ok.ok).toBe(true);
  });

  it('admite días cerrados (sin tramos) y los mantiene', () => {
    const ok = validarHorarioSemanal([
      { dia: 1, tramos: [{ desde: '09:00', hasta: '14:00' }] },
      { dia: 0, tramos: [] },
    ]);
    expect(ok.ok).toBe(true);
    expect(ok.valor?.find((d) => d.dia === 0)?.tramos).toHaveLength(0);
  });

  it('rechaza horas que no son múltiplo de 15', () => {
    const r = validarHorarioSemanal([
      { dia: 1, tramos: [{ desde: '09:07', hasta: '14:00' }] },
    ]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/15 minutos/);
  });

  it('rechaza tramos con inicio igual o posterior al fin', () => {
    const r = validarHorarioSemanal([
      { dia: 1, tramos: [{ desde: '14:00', hasta: '14:00' }] },
    ]);
    expect(r.ok).toBe(false);
  });

  it('rechaza jornadas partidas que se solapan', () => {
    const r = validarHorarioSemanal([
      {
        dia: 1,
        tramos: [
          { desde: '09:00', hasta: '15:00' },
          { desde: '14:30', hasta: '20:00' },
        ],
      },
    ]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/solapan/i);
  });

  it('rechaza más de 2 tramos y días repetidos', () => {
    const tres = validarHorarioSemanal([
      {
        dia: 1,
        tramos: [
          { desde: '08:00', hasta: '10:00' },
          { desde: '11:00', hasta: '13:00' },
          { desde: '14:00', hasta: '20:00' },
        ],
      },
    ]);
    expect(tres.ok).toBe(false);
    expect(tres.error).toMatch(/2 tramos/);

    const repetido = validarHorarioSemanal([
      { dia: 1, tramos: [] },
      { dia: 1, tramos: [] },
    ]);
    expect(repetido.ok).toBe(false);
  });

  it('rechaza días fuera de rango y entradas que no son lista', () => {
    expect(validarHorarioSemanal({}).ok).toBe(false);
    expect(validarHorarioSemanal([{ dia: 7, tramos: [] }]).ok).toBe(false);
  });

  it('ordena los tramos al normalizar', () => {
    const r = validarHorarioSemanal([
      {
        dia: 4,
        tramos: [
          { desde: '16:00', hasta: '20:00' },
          { desde: '09:00', hasta: '14:00' },
        ],
      },
    ]);
    expect(r.ok).toBe(true);
    expect(r.valor?.[0].tramos[0].desde).toBe('09:00');
  });
});

describe('utilidades de horario', () => {
  it('convierte HH:MM a minutos', () => {
    expect(minutosDesdeHHMM('09:00')).toBe(540);
    expect(minutosDesdeHHMM('23:45')).toBe(1425);
    expect(minutosDesdeHHMM('9:00')).toBe(-1); // sin cero inicial no pasa el patrón
  });

  it('encuentra los tramos de una fecha por día de semana', () => {
    const horario = [
      { dia: 1, tramos: [{ desde: '09:00', hasta: '14:00' }] }, // lunes
      { dia: 0, tramos: [] }, // domingo cerrado
    ];
    expect(horarioDeDia(horario, '2026-12-06')).toHaveLength(0); // domingo: cerrado
    expect(horarioDeDia(horario, '2026-12-07')).toHaveLength(1); // lunes: 1 tramo
    expect(horarioDeDia(null, '2026-12-07')).toHaveLength(0);
  });

  it('comprueba si una hora cae dentro de los tramos', () => {
    const tramos = [
      { desde: '09:00', hasta: '14:00' },
      { desde: '16:00', hasta: '20:00' },
    ];
    expect(dentroDeHorario(tramos, '10:30')).toBe(true);
    expect(dentroDeHorario(tramos, '15:00')).toBe(false);
    expect(dentroDeHorario(tramos, '19:45')).toBe(true);
    expect(dentroDeHorario(tramos, '20:00')).toBe(false); // fin excluyente
  });

  it('resume el rango (horaInicio/horaFin coherentes)', () => {
    const r = rangoResumido([
      { dia: 1, tramos: [{ desde: '08:30', hasta: '14:00' }] },
      { dia: 2, tramos: [{ desde: '09:00', hasta: '19:45' }] },
    ]);
    expect(r).toEqual({ horaInicio: 8, horaFin: 20 });
    expect(rangoResumido([])).toBeNull();
  });
});
