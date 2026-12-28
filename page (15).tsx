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

  // Presupuestos y Operativa tienen página propia completa (las mismas que
  // usan los profesionales y a las que apunta el menú lateral del gestor):
  // estas pestañas del panel redirigen allí en vez de pintar un placeholder.
  useEffect(() => {
    if (seccionActiva === 'presupuestos') router.replace('/presupuestos');
    if (seccionActiva === 'operativa') router.replace('/operativa');
  }, [seccionActiva, router]);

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
      {/* presupuestos y operativa: redirigidos arriba a sus páginas reales */}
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
