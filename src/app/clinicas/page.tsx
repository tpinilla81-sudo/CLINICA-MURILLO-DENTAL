'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/AuthGuard';
import { GestorSesionInactividad } from '@/components/GestorSesionInactividad';
import { VisorAuditoriaGestor } from '@/components/VisorAuditoriaGestor';
import { PanelTransicionBackend } from '@/components/PanelTransicionBackend';
import {
  CLINICAS_INICIALES,
  ClinicaItem,
  STORAGE_CLINICAS_KEY,
  STORAGE_CLINICA_ACTIVA_KEY,
} from '@/components/ClinicasManager';
import { STORAGE_SESION_ACTIVA_KEY } from '@/components/LoginPortal';

function ClinicasContenido() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(CLINICAS_INICIALES);
  const [clinicaActivaId, setClinicaActivaId] = useState<string>(CLINICAS_INICIALES[0].id);
  const [usuarioNombre, setUsuarioNombre] = useState<string>('Gestor');
  const [rolUsuario, setRolUsuario] = useState<string>('GESTOR');

  useEffect(() => {
    try {
      const rawCli = localStorage.getItem(STORAGE_CLINICAS_KEY);
      const parsedCli: ClinicaItem[] = rawCli ? JSON.parse(rawCli) : CLINICAS_INICIALES;
      const listaCli = Array.isArray(parsedCli) && parsedCli.length ? parsedCli : CLINICAS_INICIALES;
      setClinicas(listaCli);

      const savedActive = localStorage.getItem(STORAGE_CLINICA_ACTIVA_KEY);
      if (savedActive && listaCli.some((c) => c.id === savedActive)) {
        setClinicaActivaId(savedActive);
      } else {
        setClinicaActivaId(listaCli[0].id);
      }

      const rawSes = localStorage.getItem(STORAGE_SESION_ACTIVA_KEY);
      if (rawSes) {
        const ses = JSON.parse(rawSes) as { nombre?: string; rol?: string; clinicaId?: string };
        if (ses.nombre) setUsuarioNombre(ses.nombre);
        if (ses.rol) setRolUsuario(ses.rol);
        if (ses.clinicaId && listaCli.some((c) => c.id === ses.clinicaId)) {
          setClinicaActivaId(ses.clinicaId);
        }
      }
    } catch {}
  }, []);

  function seleccionarClinica(id: string) {
    setClinicaActivaId(id);
    try {
      localStorage.setItem(STORAGE_CLINICA_ACTIVA_KEY, id);
      window.dispatchEvent(new Event('murillo-clinica-changed'));
    } catch {}
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <GestorSesionInactividad
        minutosInactividad={10}
        nombreUsuario={usuarioNombre}
        rolUsuario={rolUsuario}
      />

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-teal-700">
              ADMINISTRACIÓN MULTICLÍNICA
            </p>
            <h1 className="text-xl font-semibold text-slate-900">
              Gestión de clínicas y seguridad
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              Clínica activa: {clinicaActivaId}
            </span>
            <Link
              href="/profesionales"
              className="rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Gestionar profesionales
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {clinicas.map((cl) => {
            const activa = cl.id === clinicaActivaId;
            return (
              <div
                key={cl.id}
                className={`rounded-lg border p-4 ${
                  activa ? 'border-teal-700 bg-teal-50/40' : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">{cl.nombre}</strong>
                  <span className="text-xs font-semibold text-teal-800">{cl.codigo}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Horario base: {String(cl.horaInicio).padStart(2, '0')}:00–
                  {String(cl.horaFin).padStart(2, '0')}:00 · Gabinetes: {cl.despachos.length}
                </p>
                <button
                  type="button"
                  onClick={() => seleccionarClinica(cl.id)}
                  className="mt-3 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {activa ? 'Clínica activa' : 'Activar clínica'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <VisorAuditoriaGestor soloClinicaActivaId={clinicaActivaId} />

      <PanelTransicionBackend />
    </main>
  );
}

export default function ClinicasPage() {
  return (
    <AuthGuard rolRequerido="GESTOR" seccionRequerida="clinicas">
      <ClinicasContenido />
    </AuthGuard>
  );
}
