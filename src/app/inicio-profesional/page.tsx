'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import SeccionAgendaCalendario from '@/components/SeccionAgendaCalendario';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';
import { SeccionIndice, STORAGE_SESION_ACTIVA_KEY } from '@/lib/datosClinica';

const SECCIONES_BASE: { id: SeccionIndice; titulo: string }[] = [
  { id: 'agenda', titulo: 'Agenda' },
  { id: 'pacientes', titulo: 'Pacientes (Pilar 02)' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
];

export default function InicioProfesionalPage() {
  const [nombreUsuario, setNombreUsuario] = useState<string>('Profesional');
  const [permitidas, setPermitidas] = useState<SeccionIndice[]>(['agenda', 'pacientes']);
  const [seccionActiva, setSeccionActiva] = useState<SeccionIndice>('agenda');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw =
        localStorage.getItem(STORAGE_SESION_ACTIVA_KEY) ||
        localStorage.getItem('murillo_sesion_activa');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.nombre) setNombreUsuario(parsed.nombre);
        const listaSec: SeccionIndice[] = Array.isArray(parsed?.seccionesPermitidas)
          ? parsed.seccionesPermitidas
          : Array.isArray(parsed?.secciones)
          ? parsed.secciones
          : ['agenda', 'pacientes'];
        if (listaSec.length > 0) {
          setPermitidas(listaSec);
          setSeccionActiva(listaSec.includes('agenda') ? 'agenda' : listaSec[0]);
        }
      }
    } catch {}
  }, []);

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
            Consulta · {nombreUsuario}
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

        <Link
          href="/"
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#0e848d',
            textDecoration: 'none',
          }}
        >
          Cambiar sesión
        </Link>
      </header>

      <main>
        {seccionActiva === 'agenda' && <SeccionAgendaCalendario />}
        {seccionActiva === 'pacientes' && <SeccionPacientesPilar2 />}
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
              Sección <strong>{seccionActiva}</strong> habilitada para tu perfil.
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
