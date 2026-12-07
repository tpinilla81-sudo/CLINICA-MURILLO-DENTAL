'use client';

import React from 'react';
import { AuthGuard } from '@/components/AuthGuard';
import { ClinicasManager } from '@/components/ClinicasManager';

export default function ClinicasPage() {
  return (
    <AuthGuard rolRequerido="GESTOR" seccionRequerida="clinicas">
      <ClinicasManager />
    </AuthGuard>
  );
}
