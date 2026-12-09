'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import SeccionAgendaCalendario from '@/components/SeccionAgendaCalendario';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';
import SeccionClinicasGestor from '@/components/SeccionClinicasGestor';
import SeccionProfesionalesGestor from '@/components/SeccionProfesionalesGestor';

export const dynamic = 'force-dynamic';

type SeccionGestor =
  | 'clinicas'
  | 'profesionales'
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa';

function normalizarSeccion(raw: string | null): SeccionGestor {
  const valor = (raw || '').toLowerCase().trim();
  if (valor === 'profesionales') return 'profesionales';
  if (valor === 'agenda' || valor === 'citas') return 'agenda';
  if (valor === 'pacientes' || valor === 'pilar-02' || valor === 'pilar2') return 'pacientes';
  if (valor === 'presupuestos') return 'presupuestos';
  if (valor === 'operativa') return 'operativa';
  return 'clinicas';
}

function ContenidoGestorPorTab() {
  const searchParams = useSearchParams();
  const seccionUrl = normalizarSeccion(searchParams?.get('tab') || null);
  const [seccionActiva, setSeccionActiva] = useState<SeccionGestor>(seccionUrl);

  useEffect(() => {
    setSeccionActiva(seccionUrl);
  }, [seccionUrl]);

  return (
    <main style={{ minHeight: '100vh', width: '100%', backgroundColor: '#f3f7f8' }}>
      {seccionActiva === 'clinicas' && <SeccionClinicasGestor />}
      {seccionActiva === 'profesionales' && <SeccionProfesionalesGestor />}
      {seccionActiva === 'agenda' && <SeccionAgendaCalendario />}
      {seccionActiva === 'pacientes' && <SeccionPacientesPilar2 />}
      {seccionActiva === 'presupuestos' && (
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
            Sección <strong>Presupuestos</strong>.
          </div>
        </div>
      )}
      {seccionActiva === 'operativa' && (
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
            Sección <strong>Operativa</strong>.
          </div>
        </div>
      )}
    </main>
  );
}

export default function GestorPage() {
  return (
    <Suspense fallback={<div style={{ padding: '16px' }}>Cargando sección...</div>}>
      <ContenidoGestorPorTab />
    </Suspense>
  );
}
