'use client';

import React, { useEffect, useState } from 'react';

interface CitaItem {
  id: string;
  fechaHoraInicio: string;
  duracionMinutos: number;
  motivo: string;
  estado: string;
  paciente?: {
    nombre?: string;
    apellidos?: string;
  } | null;
  doctor?: {
    nombre?: string;
    apellidos?: string;
  } | null;
  sillon?: {
    nombre?: string;
  } | null;
}

export default function AgendaPage() {
  const [citas, setCitas] = useState<CitaItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    async function cargarCitas() {
      setCargando(true);
      setError(null);
      try {
        const res = await fetch('/api/citas');
        const data = await res.json();
        if (!cancelado) {
          if (res.ok && data?.ok) {
            setCitas(Array.isArray(data.citas) ? data.citas : []);
          } else {
            setError(data?.error || 'No se pudieron cargar las citas.');
          }
        }
      } catch {
        if (!cancelado) {
          setError('Error de conexión al cargar /api/citas.');
        }
      } finally {
        if (!cancelado) {
          setCargando(false);
        }
      }
    }

    cargarCitas();

    return () => {
      cancelado = true;
    };
  }, []);

  return (
    <div>
      <h1>Agenda</h1>
      <p>Vista base estable de pruebas — Clínica Dental Dr. Pablo Murillo</p>

      <section>
        <h2>Estado de carga</h2>
        {cargando && <p>Cargando citas...</p>}
        {!cargando && error && <p style={{ color: '#b91c1c' }}>{error}</p>}
        {!cargando && !error && (
          <p>Conexión correcta. Citas recibidas: {citas.length}</p>
        )}
      </section>

      {!cargando && !error && (
        <section>
          <h2>Listado de citas</h2>
          {citas.length === 0 ? (
            <p>No hay citas registradas por el momento.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Fecha / Hora</th>
                  <th>Paciente</th>
                  <th>Motivo</th>
                  <th>Estado</th>
                  <th>Doctor / Sillón</th>
                </tr>
              </thead>
              <tbody>
                {citas.map((c) => (
                  <tr key={c.id}>
                    <td>{c.fechaHoraInicio}</td>
                    <td>
                      {c.paciente
                        ? `${c.paciente.nombre || ''} ${c.paciente.apellidos || ''}`.trim()
                        : '—'}
                    </td>
                    <td>{c.motivo}</td>
                    <td>{c.estado}</td>
                    <td>
                      {[
                        c.doctor
                          ? `${c.doctor.nombre || ''} ${c.doctor.apellidos || ''}`.trim()
                          : '',
                        c.sillon?.nombre || '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
