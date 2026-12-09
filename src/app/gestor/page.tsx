'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import SeccionAgendaCalendario from '@/components/SeccionAgendaCalendario';
import SeccionPacientesPilar2 from '@/components/SeccionPacientesPilar2';
import SeccionClinicasGestor from '@/components/SeccionClinicasGestor';
import SeccionProfesionalesGestor from '@/components/SeccionProfesionalesGestor';
import { STORAGE_SESION_ACTIVA_KEY } from '@/lib/datosClinica';

export const dynamic = 'force-dynamic';

type SeccionLateral =
  | 'clinicas'
  | 'profesionales'
  | 'agenda'
  | 'pacientes'
  | 'presupuestos'
  | 'operativa';

const INDICE_LATERAL: { id: SeccionLateral; titulo: string; badge?: string }[] = [
  { id: 'clinicas', titulo: 'Clínicas' },
  { id: 'profesionales', titulo: 'Profesionales' },
  { id: 'agenda', titulo: 'Agenda', badge: 'Citas' },
  { id: 'pacientes', titulo: 'Pacientes', badge: 'Pilar 02' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
];

function normalizarSeccion(raw: string | null): SeccionLateral {
  const valor = (raw || '').toLowerCase().trim();
  if (valor === 'profesionales') return 'profesionales';
  if (valor === 'agenda' || valor === 'citas') return 'agenda';
  if (valor === 'pacientes' || valor === 'pilar-02' || valor === 'pilar2') return 'pacientes';
  if (valor === 'presupuestos') return 'presupuestos';
  if (valor === 'operativa') return 'operativa';
  return 'clinicas';
}

function GestorConIndiceIzquierdo() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const seccionUrl = normalizarSeccion(searchParams?.get('tab') || null);

  const [seccionActiva, setSeccionActiva] = useState<SeccionLateral>(seccionUrl);
  const [nombreUsuario, setNombreUsuario] = useState<string>('Gestor General');

  useEffect(() => {
    setSeccionActiva(seccionUrl);
  }, [seccionUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw =
        localStorage.getItem(STORAGE_SESION_ACTIVA_KEY) ||
        localStorage.getItem('murillo_sesion_activa');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.nombre) setNombreUsuario(parsed.nombre);
      }
    } catch {}
  }, []);

  const irASeccion = useCallback(
    (next: SeccionLateral) => {
      setSeccionActiva(next);
      router.replace(`/gestor?tab=${next}`, { scroll: false });
    },
    [router]
  );

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f3f7f8',
        display: 'grid',
        gridTemplateColumns: '240px 1fr',
      }}
    >
      {/* Índice único a la izquierda */}
      <aside
        style={{
          backgroundColor: '#ffffff',
          borderRight: '1px solid #d6e3e7',
          padding: '16px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ padding: '4px 6px' }}>
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0b6d75' }}>
            PABLO MURILLO
          </div>
          <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
            {nombreUsuario}
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {INDICE_LATERAL.map((item) => {
            const activa = seccionActiva === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => irASeccion(item.id)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: activa ? '#0b6d75' : 'transparent',
                  color: activa ? '#ffffff' : '#1e293b',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  textAlign: 'left',
                }}
              >
                <span>{item.titulo}</span>
                {item.badge && (
                  <span
                    style={{
                      fontSize: '10px',
                      padding: '2px 6px',
                      borderRadius: '999px',
                      backgroundColor: activa ? 'rgba(255,255,255,0.2)' : '#eef7f9',
                      color: activa ? '#ffffff' : '#0b6d75',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', padding: '8px 6px' }}>
          <Link
            href="/"
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#0e848d',
              textDecoration: 'none',
            }}
          >
            ← Cambiar sesión
          </Link>
        </div>
      </aside>

      {/* Contenido exclusivo de la sección seleccionada */}
      <main style={{ minWidth: 0 }}>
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
    </div>
  );
}

export default function GestorPage() {
  return (
    <Suspense fallback={<div style={{ padding: '16px' }}>Cargando panel...</div>}>
      <GestorConIndiceIzquierdo />
    </Suspense>
  );
}
