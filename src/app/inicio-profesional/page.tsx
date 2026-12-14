'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import SeccionAgendaCalendario from '@/components/SeccionAgendaCalendario';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';
import { useSesion } from '@/hooks/useSesion';

/**
 * Espacio del profesional. Mismas pestañas; los permisos ahora llegan de la
 * sesión verificada en servidor en lugar del localStorage editable.
 */

const SECCIONES_BASE: { id: string; titulo: string }[] = [
  { id: 'agenda', titulo: 'Agenda' },
  { id: 'pacientes', titulo: 'Pacientes (Pilar 02)' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
];

export default function InicioProfesionalPage() {
  const { sesion } = useSesion();
  const [seccionActiva, setSeccionActiva] = useState<string>('agenda');
  // Paciente abierto desde el botón «Ficha» de una cita de la agenda.
  const [pacienteDesdeAgenda, setPacienteDesdeAgenda] = useState<string | undefined>(
    undefined
  );

  const permitidas: string[] = useMemo(
    () => sesion?.seccionesPermitidas || ['agenda', 'pacientes'],
    [sesion?.seccionesPermitidas]
  );

  useEffect(() => {
    if (permitidas.length > 0 && !permitidas.includes(seccionActiva)) {
      setSeccionActiva(permitidas.includes('agenda') ? 'agenda' : permitidas[0]);
    }
  }, [permitidas, seccionActiva]);

  const seccionesVisibles = SECCIONES_BASE.filter((s) => permitidas.includes(s.id));

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f7f8' }}>
      <header
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #d6e3e7',
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <strong style={{ color: '#0b6d75', fontSize: '15px' }}>
            Consulta · {sesion?.nombre || 'Profesional'}
          </strong>

          <nav style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {seccionesVisibles.map((sec) => {
              const activa = seccionActiva === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSeccionActiva(sec.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: activa ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
                    backgroundColor: activa ? '#eef7f9' : '#ffffff',
                    color: activa ? '#09636a' : '#1f2937',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {sec.titulo}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={async () => {
            try {
              await fetch('/api/auth/logout', { method: 'POST' });
            } catch {
              // el middleware redirigirá si la cookie caduca
            }
            window.location.assign('/');
          }}
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#0e848d',
            textDecoration: 'none',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Cambiar sesión
        </button>
      </header>

      <main>
        {seccionActiva === 'agenda' && (
          <SeccionAgendaCalendario
            onAbrirPaciente={(pacienteId) => {
              if (permitidas.includes('pacientes')) {
                setPacienteDesdeAgenda(pacienteId);
                setSeccionActiva('pacientes');
              } else {
                window.location.assign(`/pacientes/${pacienteId}`);
              }
            }}
          />
        )}
        {seccionActiva === 'pacientes' && (
          <SeccionPacientesPilar2 pacienteInicialId={pacienteDesdeAgenda} />
        )}
        {seccionActiva !== 'agenda' && seccionActiva !== 'pacientes' && (
          <div style={{ padding: '24px' }}>
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #d6e3e7',
                borderRadius: '12px',
                padding: '20px',
                fontSize: '14px',
                color: '#334155',
              }}
            >
              Sección <strong>{seccionActiva}</strong> habilitada para tu perfil.{' '}
              <Link href={`/${seccionActiva}`} style={{ color: '#0e848d', fontWeight: 700 }}>
                Abrir sección completa →
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
