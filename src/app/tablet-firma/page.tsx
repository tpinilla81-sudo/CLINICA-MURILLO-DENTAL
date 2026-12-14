import { Suspense } from 'react';
import ModoTabletFirma from '@/components/tablet/ModoTabletFirma';

/**
 * TABLET DE FIRMA (kiosco público, sin menús ni login). La sesión se abre
 * con el enlace que genera recepción (?t=token) o tecleando el código corto.
 * Pública a propósito: la autenticación real es el token aleatorio de la
 * sesión, que caduca a las 24 h (ver /api/consentimientos/tablet).
 */

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Firma en tablet · Clínica Murillo Dental',
  description: 'Lectura y firma de consentimientos informados.',
  robots: { index: false, follow: false },
};

export default function TabletFirmaPage() {
  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f0f9fa' }}>
      <Suspense fallback={<div style={{ padding: '24px', fontFamily: 'inherit' }}>Cargando…</div>}>
        <ModoTabletFirma />
      </Suspense>
    </main>
  );
}
