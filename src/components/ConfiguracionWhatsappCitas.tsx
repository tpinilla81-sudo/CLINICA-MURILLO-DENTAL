'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CitaAgenda,
  ClinicaItem,
  Paciente,
  STORAGE_CLINICA_ACTIVA_KEY,
  STORAGE_CLINICAS_KEY,
  leerCitas,
  leerPacientes,
} from '@/lib/datosClinica';
import {
  CONFIG_WHATSAPP_POR_DEFECTO,
  ConfigRecordatorioWhatsapp,
  RegistroEnvioWhatsapp,
  citaDentroDeVentanaRecordatorio,
  construirUrlWhatsapp,
  formatearMensajeCita,
  guardarConfigWhatsapp,
  guardarEnviosWhatsapp,
  leerConfigWhatsapp,
  leerEnviosWhatsapp,
} from '@/lib/recordatoriosWhatsapp';

const CLINICAS_FALLBACK: ClinicaItem[] =
  Array.isArray(CLINICAS_INICIALES) && CLINICAS_INICIALES.length > 0
    ? CLINICAS_INICIALES
    : [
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
          profesionales: [{ id: 'prof-pablo', nombre: 'Dr. Pablo Murillo' }],
          despachos: [{ id: 'gab-1', nombre: 'Gabinete 1' }],
        },
      ];

function obtenerClinicas(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_FALLBACK;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return CLINICAS_FALLBACK;
}

function obtenerClinicaActivaId(lista: ClinicaItem[]): string {
  if (typeof window === 'undefined') return lista[0].id;
  try {
    const saved = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
    const found = lista.find((c) => c.id === saved);
    if (found) return found.id;
  } catch {}
  return lista[0].id;
}

export function ConfiguracionWhatsappCitas() {
  const [config, setConfig] = useState<ConfigRecordatorioWhatsapp>(() =>
    leerConfigWhatsapp()
  );
  const [envios, setEnvios] = useState<Record<string, RegistroEnvioWhatsapp>>(() =>
    leerEnviosWhatsapp()
  );
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => obtenerClinicas());
  const [clinicaId, setClinicaId] = useState<string>(() =>
    obtenerClinicaActivaId(obtenerClinicas())
  );
  const [citas, setCitas] = useState<CitaAgenda[]>(() => leerCitas());
  const [pacientes, setPacientes] = useState<Paciente[]>(() => leerPacientes());
  const [guardadoOk, setGuardadoOk] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const listaCli = obtenerClinicas();
      setClinicas(listaCli);
      setClinicaId(obtenerClinicaActivaId(listaCli));
      setCitas(leerCitas());
      setPacientes(leerPacientes());
      setConfig(leerConfigWhatsapp());
      setEnvios(leerEnviosWhatsapp());
    };
    window.addEventListener('storage', sync);
    window.addEventListener('murillo-clinica-changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('murillo-clinica-changed', sync);
    };
  }, []);

  const clinicaActual = useMemo(
    () => clinicas.find((c) => c.id === clinicaId) || clinicas[0],
    [clinicas, clinicaId]
  );

  const pacientesPorId = useMemo(() => {
    const map: Record<string, Paciente> = {};
    for (const p of pacientes) map[p.id] = p;
    return map;
  }, [pacientes]);

  const citasCandidatas = useMemo(() => {
    return citas.filter((c) => {
      if (c.clinicaId && c.clinicaId !== clinicaId) return false;
      return citaDentroDeVentanaRecordatorio(c, config.horasAntelacion);
    });
  }, [citas, clinicaId, config.horasAntelacion]);

  const citaEjemplo = useMemo<CitaAgenda>(() => {
    return (
      citasCandidatas[0] ||
      citas[0] || {
        id: 'ejemplo-cita',
        pacienteId: pacientes[0]?.id || '',
        clinicaId,
        fecha: new Date().toISOString().slice(0, 10),
        hora: '10:30',
        duracionMin: 30,
        profesional: clinicaActual?.profesionales?.[0]?.nombre || 'Dr. Pablo Murillo',
        sillon: clinicaActual?.despachos?.[0]?.nombre || 'Gabinete 1',
        tratamiento: 'Revisión y diagnóstico',
        estado: 'programada',
      }
    );
  }, [citasCandidatas, citas, pacientes, clinicaId, clinicaActual]);

  const mensajeVistaPrevia = useMemo(() => {
    const pac = pacientesPorId[citaEjemplo.pacienteId] || pacientes[0];
    return formatearMensajeCita(config, citaEjemplo, pac, clinicaActual);
  }, [config, citaEjemplo, pacientesPorId, pacientes, clinicaActual]);

  function actualizarCampo<K extends keyof ConfigRecordatorioWhatsapp>(
    campo: K,
    valor: ConfigRecordatorioWhatsapp[K]
  ) {
    setConfig((prev) => ({ ...prev, [campo]: valor }));
    setGuardadoOk(null);
  }

  function insertarVariable(variable: string) {
    setConfig((prev) => ({
      ...prev,
      plantilla: `${prev.plantilla} ${variable}`.trim(),
    }));
    setGuardadoOk(null);
  }

  function handleGuardarConfig(e: React.FormEvent) {
    e.preventDefault();
    guardarConfigWhatsapp(config);
    setGuardadoOk('Configuración de recordatorios WhatsApp guardada.');
  }

  function handleRestaurarDefecto() {
    setConfig(CONFIG_WHATSAPP_POR_DEFECTO);
    guardarConfigWhatsapp(CONFIG_WHATSAPP_POR_DEFECTO);
    setGuardadoOk('Plantilla y parámetros restaurados a valores por defecto.');
  }

  function marcarComoEnviado(cita: CitaAgenda, mensaje: string, telefono?: string) {
    const nextEnvios: Record<string, RegistroEnvioWhatsapp> = {
      ...envios,
      [cita.id]: {
        citaId: cita.id,
        enviadoEn: new Date().toISOString(),
        telefonoDestino: telefono || '',
        mensajeGenerado: mensaje,
        estado: 'enviado',
      },
    };
    setEnvios(nextEnvios);
    guardarEnviosWhatsapp(nextEnvios);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: '#0e848d',
              letterSpacing: '1.5px',
            }}
          >
            RECORDATORIOS AUTOMÁTICOS WHATSAPP · CITAS
          </div>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Configura antelación, horario de envío y plantilla de recordatorio para {clinicaActual?.nombre || 'la clínica'}.
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700 }}>
          <input
            type="checkbox"
            checked={config.activo}
            onChange={(e) => actualizarCampo('activo', e.target.checked)}
          />
          Recordatorios automáticos activos
        </label>
      </div>

      {guardadoOk && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#eef7f9',
            border: '1px solid #bddbe2',
            color: '#09636a',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          {guardadoOk}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {/* Formulario configurable */}
        <form
          onSubmit={handleGuardarConfig}
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '16px' }}>Reglas y plantilla configurables</h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Antelación (horas)
              <input
                type="number"
                min={1}
                max={168}
                value={config.horasAntelacion}
                onChange={(e) =>
                  actualizarCampo('horasAntelacion', Math.max(1, Number(e.target.value) || 24))
                }
                style={{
                  width: '100%',
                  marginTop: '4px',
                  padding: '7px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                }}
              />
            </label>

            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Desde hora
              <input
                type="time"
                value={config.horaInicioEnvio}
                onChange={(e) => actualizarCampo('horaInicioEnvio', e.target.value)}
                style={{
                  width: '100%',
                  marginTop: '4px',
                  padding: '7px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                }}
              />
            </label>

            <label style={{ fontSize: '12px', fontWeight: 700 }}>
              Hasta hora
              <input
                type="time"
                value={config.horaFinEnvio}
                onChange={(e) => actualizarCampo('horaFinEnvio', e.target.value)}
                style={{
                  width: '100%',
                  marginTop: '4px',
                  padding: '7px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="checkbox"
                checked={config.incluirTratamiento}
                onChange={(e) => actualizarCampo('incluirTratamiento', e.target.checked)}
              />
              Incluir tratamiento
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="checkbox"
                checked={config.incluirProfesional}
                onChange={(e) => actualizarCampo('incluirProfesional', e.target.checked)}
              />
              Incluir profesional
            </label>
          </div>

          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
              Insertar variable en plantilla:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                '{nombre}',
                '{paciente}',
                '{fecha}',
                '{hora}',
                '{clinica}',
                '{profesional}',
                '{gabinete}',
                '{tratamiento}',
                '{telefono_clinica}',
              ].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertarVariable(v)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <label style={{ fontSize: '12px', fontWeight: 700 }}>
            Mensaje de recordatorio
            <textarea
              rows={4}
              value={config.plantilla}
              onChange={(e) => actualizarCampo('plantilla', e.target.value)}
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '8px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
              }}
            />
          </label>

          <div
            style={{
              backgroundColor: '#f0fdfa',
              border: '1px solid #99f6e4',
              borderRadius: '8px',
              padding: '10px',
              fontSize: '12px',
              color: '#0f172a',
            }}
          >
            <div style={{ fontWeight: 800, color: '#0d9488', marginBottom: '4px' }}>
              VISTA PREVIA DEL MENSAJE
            </div>
            {mensajeVistaPrevia}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="submit"
              style={{
                padding: '9px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#0e848d',
                color: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Guardar configuración
            </button>
            <button
              type="button"
              onClick={handleRestaurarDefecto}
              style={{
                padding: '9px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Restaurar por defecto
            </button>
          </div>
        </form>

        {/* Cola de citas dentro de la antelación configurada */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '16px' }}>
            Citas en ventana de {config.horasAntelacion}h ({citasCandidatas.length})
          </h2>

          {!config.activo && (
            <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>
              Los recordatorios automáticos están desactivados en la configuración.
            </div>
          )}

          {citasCandidatas.length === 0 ? (
            <div style={{ fontSize: '13px', color: '#64748b' }}>
              No hay citas próximas pendientes dentro de las próximas {config.horasAntelacion} horas.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {citasCandidatas.map((ct) => {
                const pac = pacientesPorId[ct.pacienteId];
                const mensaje = formatearMensajeCita(config, ct, pac, clinicaActual);
                const urlWa = construirUrlWhatsapp(pac?.telefono, mensaje);
                const registroEnvio = envios[ct.id];

                return (
                  <div
                    key={ct.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '10px',
                      backgroundColor: '#f8fafc',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      fontSize: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <strong>
                        {pac ? `${pac.nombre} ${pac.apellidos}` : 'Paciente'} · {ct.fecha} {ct.hora}
                      </strong>
                      <span
                        style={{
                          fontWeight: 700,
                          color: registroEnvio?.estado === 'enviado' ? '#15803d' : '#0369a1',
                        }}
                      >
                        {registroEnvio?.estado === 'enviado' ? 'Recordado' : 'Pendiente'}
                      </span>
                    </div>

                    <div style={{ color: '#475569' }}>
                      Tel: {pac?.telefono || 'Sin teléfono'} · {ct.tratamiento}
                    </div>

                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        padding: '6px 8px',
                        color: '#1e293b',
                      }}
                    >
                      {mensaje}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <a
                        href={urlWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => marcarComoEnviado(ct, mensaje, pac?.telefono)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#16a34a',
                          color: '#ffffff',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        Abrir WhatsApp y marcar enviado
                      </a>

                      {registroEnvio?.estado !== 'enviado' && (
                        <button
                          type="button"
                          onClick={() => marcarComoEnviado(ct, mensaje, pac?.telefono)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#334155',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Marcar enviado
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ConfiguracionWhatsappCitas;
