'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';

export const dynamic = 'force-dynamic';

function ContenidoPacienteDetalle() {
  const params = useParams<{ id?: string | string[] }>();
  const rawId = params?.id;
  const pacienteId =
    typeof rawId === 'string'
      ? decodeURIComponent(rawId)
      : Array.isArray(rawId) && rawId[0]
      ? decodeURIComponent(rawId[0])
      : undefined;

  return <SeccionPacientesPilar2 pacienteInicialId={pacienteId} />;
}

export default function PacienteDetallePage() {
  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f3f7f8' }}>
      <Suspense fallback={<div style={{ padding: '16px' }}>Cargando expediente...</div>}>
        <ContenidoPacienteDetalle />
      </Suspense>
    </main>
  );
}
