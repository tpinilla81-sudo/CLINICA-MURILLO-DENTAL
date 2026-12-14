'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SeccionAgendaCalendario from '@/components/SeccionAgendaCalendario';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';
import SeccionClinicasGestor from '@/components/SeccionClinicasGestor';
import SeccionProfesionalesGestor from '@/components/SeccionProfesionalesGestor';
import SeccionCalendarioGestor from '@/components/SeccionCalendarioGestor';
import SeccionPlantillasGestor from '@/components/SeccionPlantillasGestor';
import SeccionAuditoriaGestor from '@/components/SeccionAuditoriaGestor';

export const dynamic = 'force-dynamic';

type SeccionGestor =
  | 'clinicas'
  | 'profesionales'
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa'
  | 'calendario'
  | 'plantillas'
  | 'auditoria';

function normalizarSeccion(raw: string | null): SeccionGestor {
  const valor = (raw || '').toLowerCase().trim();
  if (valor === 'profesionales') return 'profesionales';
  if (valor === 'agenda' || valor === 'citas') return 'agenda';
  if (valor === 'pacientes' || valor === 'pilar-02' || valor === 'pilar2') return 'pacientes';
  if (valor === 'presupuestos') return 'presupuestos';
  if (valor === 'operativa') return 'operativa';
  if (valor === 'calendario' || valor === 'festivos') return 'calendario';
  if (valor === 'plantillas' || valor === 'consentimientos' || valor === 'plantillas-consentimientos') {
    return 'plantillas';
  }
  if (valor === 'auditoria' || valor === 'accesos' || valor === 'auditoria-accesos') {
    return 'auditoria';
  }
  return 'clinicas';
}

function ContenidoGestorPorTab() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const seccionUrl = normalizarSeccion(searchParams?.get('tab') || null);
  // Paciente whose ficha opens directly when arriving from the agenda.
  const pacienteUrl = searchParams?.get('paciente') || undefined;
  const [seccionActiva, setSeccionActiva] = useState<SeccionGestor>(seccionUrl);

  useEffect(() => {
    setSeccionActiva(seccionUrl);
  }, [seccionUrl]);

  return (
    <main style={{ minHeight: '100vh', width: '100%', backgroundColor: '#f3f7f8' }}>
      {seccionActiva === 'clinicas' && <SeccionClinicasGestor />}
      {seccionActiva === 'profesionales' && <SeccionProfesionalesGestor />}
      {seccionActiva === 'agenda' && (
        <SeccionAgendaCalendario
          onAbrirPaciente={(pacienteId) =>
            router.push(
              `/gestor?tab=pacientes&paciente=${encodeURIComponent(pacienteId)}`
            )
          }
        />
      )}
      {seccionActiva === 'calendario' && <SeccionCalendarioGestor />}
      {seccionActiva === 'plantillas' && <SeccionPlantillasGestor />}
      {seccionActiva === 'auditoria' && <SeccionAuditoriaGestor />}
      {seccionActiva === 'pacientes' && (
        <SeccionPacientesPilar2 pacienteInicialId={pacienteUrl} />
      )}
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
