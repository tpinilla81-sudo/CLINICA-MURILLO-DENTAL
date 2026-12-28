'use client';

import React from 'react';
import { SeccionConsentimientos } from '@/components/SeccionConsentimientos';

/**
 * Sección aislada «Consentimientos» (BD por clínica): conversor de
 * consentimientos con reemplazo de identidad, versionado, enlace por
 * tratamiento y trazabilidad. Se sirve dentro del menú único de la app
 * (mismo layout/sidebar) y el acceso la controla el permiso de sección
 * «consentimientos» (GuardiaPermisos en cliente + autorizarPeticionApi y
 * el middleware en servidor).
 */
export default function PaginaConsentimientos() {
  return <SeccionConsentimientos />;
}
