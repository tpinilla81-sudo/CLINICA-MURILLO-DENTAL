'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const BRAND = {
  primary: '#0e848d',
  surface: '#ffffff',
  border: '#d6e3e7',
  ink: '#1f2937',
  muted: '#6b7280',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/login');
  }, [router]);

  return (
    <div
      style={{
        fontFamily: BRAND.font,
        maxWidth: '520px',
        margin: '32px auto',
        padding: '20px 24px',
        backgroundColor: BRAND.surface,
        border: `1px solid ${BRAND.border}`,
        borderRadius: '8px',
        color: BRAND.ink,
      }}
    >
      <div
        style={{
          fontSize: '14px',
          fontWeight: 600,
          color: BRAND.primary,
          marginBottom: '4px',
        }}
      >
        Clínica Dental Dr. Pablo Murillo
      </div>
      <div style={{ fontSize: '12px', color: BRAND.muted }}>
        Redirigiendo a la pantalla de entrada y selección de clínica...
      </div>
    </div>
  );
}
