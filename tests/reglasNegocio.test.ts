import { describe, expect, it } from 'vitest';
import {
  CierreRango,
  DependenciasReglas,
  TramoOcupado,
  construirEnlaceWaMe,
  debeCrearRecordatorioWhatsapp,
  diaEnRango,
  estaWhatsappPausadoPorCierre,
  tramosSeSolapan,
  validarDisponibilidadCita,
} from '../src/lib/reglasNegocio';

function cierre(overrides: Partial<CierreRango> = {}): CierreRango {
  return {
    id: 'c-1',
    titulo: 'Vacaciones de verano',
    fechaInicio: new Date('2026-08-01T00:00:00'),
    fechaFin: new Date('2026-08-31T00:00:00'),
    bloqueaAgenda: true,
    pausaWhatsapp: true,
    clinicaId: null,
    ...overrides,
  };
}

function depsFijas(opciones: {
  cierres?: CierreRango[];
  ausencias?: { estado: string; tipo?: string; fechaInicio: Date; fechaFin: Date }[];
  citasSillon?: TramoOcupado[];
  citasDoctor?: TramoOcupado[];
} = {}): DependenciasReglas {
  return {
    leerCierres: async () => opciones.cierres ?? [],
    leerAusenciasDoctor: async () =>
      (opciones.ausencias ?? []).map((a, i) => ({
        id: `a-${i}`,
        usuarioId: 'doc-1',
        tipo: a.tipo,
        fechaInicio: a.fechaInicio,
        fechaFin: a.fechaFin,
        estado: a.estado,
      })),
    leerCitasDeSillon: async () => opciones.citasSillon ?? [],
    leerCitasDeDoctor: async () => opciones.citasDoctor ?? [],
  };
}

describe('reglas de negocio de agenda', () => {
  it('bloquea la cita si cae en un CierreEmpresa con bloqueaAgenda (Pilar 07)', async () => {
    const resultado = await validarDisponibilidadCita(depsFijas({ cierres: [cierre()] }), {
      fechaHoraInicio: new Date('2026-08-15T10:00:00'),
      duracionMinutos: 30,
      clinicaId: 'clinica-zgm',
      doctorId: 'doc-1',
      sillonId: 's-1',
    });

    expect(resultado.permitida).toBe(false);
    expect(resultado.motivoBloqueo).toContain('Vacaciones de verano');
  });

  it('permite la cita si el cierre no bloquea la agenda', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({ cierres: [cierre({ bloqueaAgenda: false })] }),
      {
        fechaHoraInicio: new Date('2026-08-15T10:00:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(true);
  });

  it('respeta cierres con ámbito solo a la clínica indicada', async () => {
    const cierres = [cierre({ clinicaId: 'clinica-crt' })];
    const deps = depsFijas({ cierres });

    const enOtraClinica = await validarDisponibilidadCita(deps, {
      fechaHoraInicio: new Date('2026-08-15T10:00:00'),
      duracionMinutos: 30,
      clinicaId: 'clinica-zgm',
      doctorId: 'doc-1',
      sillonId: 's-1',
    });
    const enClinicaAfectada = await validarDisponibilidadCita(deps, {
      fechaHoraInicio: new Date('2026-08-15T10:00:00'),
      duracionMinutos: 30,
      clinicaId: 'clinica-crt',
      doctorId: 'doc-1',
      sillonId: 's-1',
    });

    expect(enOtraClinica.permitida).toBe(true);
    expect(enClinicaAfectada.permitida).toBe(false);
  });

  it('bloquea la cita si el doctor tiene una AusenciaPersonal APROBADA', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        ausencias: [
          {
            estado: 'APROBADA',
            fechaInicio: new Date('2026-08-10T00:00:00'),
            fechaFin: new Date('2026-08-20T00:00:00'),
          },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-08-15T10:00:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.motivoBloqueo).toContain('ausencia aprobada');
  });

  it('permite la cita si la ausencia del doctor está PENDIENTE', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        ausencias: [
          {
            estado: 'PENDIENTE',
            fechaInicio: new Date('2026-08-10T00:00:00'),
            fechaFin: new Date('2026-08-20T00:00:00'),
          },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-08-15T10:00:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(true);
  });

  it('permite la cita en ausencia aprobada si el usuario la confirma (aceptaAusenciaDoctor)', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        ausencias: [
          {
            estado: 'APROBADA',
            tipo: 'VACACIONES',
            fechaInicio: new Date('2026-08-10T00:00:00'),
            fechaFin: new Date('2026-08-20T00:00:00'),
          },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-08-15T10:00:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-1',
        aceptaAusenciaDoctor: true,
      }
    );

    expect(resultado.permitida).toBe(true);
  });

  it('marca la ausencia aprobada como bloqueo salvable con confirmación', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        ausencias: [
          {
            estado: 'APROBADA',
            tipo: 'VACACIONES',
            fechaInicio: new Date('2026-08-10T00:00:00'),
            fechaFin: new Date('2026-08-20T00:00:00'),
          },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-08-15T10:00:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.requiereConfirmacion).toBe('AUSENCIA_DOCTOR');
    expect(resultado.motivoBloqueo).toContain('ausencia aprobada');
  });

  it('bloquea el solapamiento en el mismo sillón', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        citasSillon: [
          { fechaHoraInicio: new Date('2026-09-10T10:00:00'), duracionMinutos: 60 },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-09-10T10:30:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: null,
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.motivoBloqueo).toContain('sillón');
  });

  it('bloquea el solapamiento del doctor en distinto sillón', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        citasDoctor: [
          { fechaHoraInicio: new Date('2026-09-10T10:00:00'), duracionMinutos: 30 },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-09-10T10:15:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: 'doc-1',
        sillonId: 's-2',
      }
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.motivoBloqueo).toContain('profesional ya tiene otra cita');
  });

  it('permite citas contiguas sin solape', async () => {
    const resultado = await validarDisponibilidadCita(
      depsFijas({
        citasSillon: [
          { fechaHoraInicio: new Date('2026-09-10T10:00:00'), duracionMinutos: 30 },
        ],
      }),
      {
        fechaHoraInicio: new Date('2026-09-10T10:30:00'),
        duracionMinutos: 30,
        clinicaId: 'clinica-zgm',
        doctorId: null,
        sillonId: 's-1',
      }
    );

    expect(resultado.permitida).toBe(true);
  });
});

describe('reglas de WhatsApp (Pilar 01)', () => {
  const fecha = new Date('2026-08-15T10:00:00');

  it('no crea recordatorio si el paciente no acepta WhatsApp', () => {
    const decision = debeCrearRecordatorioWhatsapp({
      aceptaWhatsappPaciente: false,
      fechaCita: fecha,
      clinicaId: 'clinica-zgm',
      cierres: [],
    });
    expect(decision.crear).toBe(false);
    expect(decision.motivo).toContain('no acepta WhatsApp');
  });

  it('no crea recordatorio si hay cierre con pausaWhatsapp', () => {
    const decision = debeCrearRecordatorioWhatsapp({
      aceptaWhatsappPaciente: true,
      fechaCita: fecha,
      clinicaId: 'clinica-zgm',
      cierres: [cierre()],
    });
    expect(decision.crear).toBe(false);
    expect(decision.motivo).toContain('pausado por cierre');
  });

  it('crea recordatorio en condiciones normales', () => {
    const decision = debeCrearRecordatorioWhatsapp({
      aceptaWhatsappPaciente: true,
      fechaCita: new Date('2026-09-15T10:00:00'),
      clinicaId: 'clinica-zgm',
      cierres: [cierre()],
    });
    expect(decision.crear).toBe(true);
  });

  it('estaWhatsappPausadoPorCierre ignora cierres sin pausa', () => {
    expect(
      estaWhatsappPausadoPorCierre([cierre({ pausaWhatsapp: false })], fecha, 'clinica-zgm')
    ).toBe(false);
  });
});

describe('utilidades de rangos y enlaces', () => {
  it('diaEnRango compara por día natural (cierre 1-31 de agosto)', () => {
    const inicio = new Date('2026-08-01T00:00:00');
    const fin = new Date('2026-08-31T00:00:00');
    expect(diaEnRango(new Date('2026-08-31T23:30:00'), inicio, fin)).toBe(true);
    expect(diaEnRango(new Date('2026-09-01T00:30:00'), inicio, fin)).toBe(false);
  });

  it('tramosSeSolapan detecta intersección', () => {
    expect(
      tramosSeSolapan(
        new Date('2026-09-10T10:00:00'),
        new Date('2026-09-10T11:00:00'),
        new Date('2026-09-10T10:30:00'),
        new Date('2026-09-10T11:30:00')
      )
    ).toBe(true);
    expect(
      tramosSeSolapan(
        new Date('2026-09-10T09:00:00'),
        new Date('2026-09-10T10:00:00'),
        new Date('2026-09-10T10:00:00'),
        new Date('2026-09-10T11:00:00')
      )
    ).toBe(false);
  });

  it('construirEnlaceWaMe añade el prefijo +34 y codifica el texto', () => {
    const enlace = construirEnlaceWaMe('610 22 33 44', 'Hola, le recordamos su cita.');
    expect(enlace).toBe(
      'https://wa.me/34610223344?text=Hola%2C%20le%20recordamos%20su%20cita.'
    );
  });

  it('construirEnlaceWaMe devuelve null para teléfonos inválidos', () => {
    expect(construirEnlaceWaMe('abc', 'mensaje')).toBeNull();
  });
});
