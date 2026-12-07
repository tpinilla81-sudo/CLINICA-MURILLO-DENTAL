'use client';

import { useEffect, useState } from 'react';

export interface ProfesionalItem {
  id: string;
  nombre: string;
  rol: 'GESTOR' | 'PROFESIONAL';
  clinicas_permitidas: string[];
  secciones_permitidas: string[];
  activo: boolean;
  creado_en?: string;
}

export default function ListaProfesionales() {
  const [profesionales, setProfesionales] = useState<ProfesionalItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function cargarProfesionales() {
    try {
      setCargando(true);
      setError(null);

      const res = await fetch('/api/profesionales', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'No se pudieron cargar los profesionales.');
        setProfesionales([]);
        return;
      }

      setProfesionales(Array.isArray(data.profesionales) ? data.profesionales : []);
    } catch {
      setError('Error de red al conectar con /api/profesionales.');
      setProfesionales([]);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarProfesionales();
  }, []);

  if (cargando) {
    return <p>Cargando profesionales...</p>;
  }

  if (error) {
    return (
      <div>
        <p>{error}</p>
        <button type="button" onClick={cargarProfesionales}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <section>
      <div>
        <h2>Equipo profesional ({profesionales.length})</h2>
        <button type="button" onClick={cargarProfesionales}>
          Actualizar lista
        </button>
      </div>

      {profesionales.length === 0 ? (
        <p>No hay profesionales registrados en la base de datos.</p>
      ) : (
        <ul>
          {profesionales.map((prof) => (
            <li key={prof.id}>
              <strong>{prof.nombre}</strong> — ID: <code>{prof.id}</code> —{' '}
              <span>{prof.activo ? 'Activo' : 'Inactivo'}</span>
              <div>
                Clínicas:{' '}
                {Array.isArray(prof.clinicas_permitidas) && prof.clinicas_permitidas.length > 0
                  ? prof.clinicas_permitidas.join(' | ')
                  : 'Sin clínicas asignadas'}
              </div>
              <div>
                Secciones:{' '}
                {Array.isArray(prof.secciones_permitidas) && prof.secciones_permitidas.length > 0
                  ? prof.secciones_permitidas.join(', ')
                  : 'Sin secciones asignadas'}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
