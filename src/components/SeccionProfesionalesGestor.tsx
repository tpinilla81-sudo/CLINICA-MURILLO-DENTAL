'use client';

import React, { useEffect, useState } from 'react';
import {
  CLINICAS_INICIALES,
  CUENTAS_INICIALES,
  ClinicaItem,
  CuentaAcceso,
  SeccionIndice,
  STORAGE_CLINICAS_KEY,
  STORAGE_CUENTAS_KEY,
} from '@/lib/datosClinica';

const SECCIONES_DISPONIBLES: { id: SeccionIndice; titulo: string }[] = [
  { id: 'agenda', titulo: 'Agenda' },
  { id: 'pacientes', titulo: 'Pacientes' },
  { id: 'presupuestos', titulo: 'Presupuestos' },
  { id: 'operativa', titulo: 'Operativa' },
  { id: 'clinicas', titulo: 'Clínicas' },
];

function obtenerClinicas(): ClinicaItem[] {
  if (typeof window === 'undefined') return CLINICAS_INICIALES;
  try {
    const raw = localStorage.getItem(STORAGE_CLINICAS_KEY);
    if (raw === null) return CLINICAS_INICIALES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : CLINICAS_INICIALES;
  } catch {
    return CLINICAS_INICIALES;
  }
}

function obtenerCuentas(): CuentaAcceso[] {
  if (typeof window === 'undefined') return CUENTAS_INICIALES;
  try {
    const raw = localStorage.getItem(STORAGE_CUENTAS_KEY);
    if (raw === null) {
      localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(CUENTAS_INICIALES));
      return CUENTAS_INICIALES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : CUENTAS_INICIALES;
  } catch {
    return CUENTAS_INICIALES;
  }
}

function guardarCuentasEnStorage(lista: CuentaAcceso[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CUENTAS_KEY, JSON.stringify(lista));
    window.dispatchEvent(new Event('murillo-sesion-changed'));
  } catch {}
}

export function SeccionProfesionalesGestor() {
  const [clinicas, setClinicas] = useState<ClinicaItem[]>(() => obtenerClinicas());
  const [cuentas, setCuentas] = useState<CuentaAcceso[]>(() => obtenerCuentas());

  // Campos para dar de alta un nuevo profesional
  const [nombre, setNombre] = useState('');
  const [especialidadOrCargo, setEspecialidadOrCargo] = useState('Odontología General');
  const [rol, setRol] = useState<CuentaAcceso['rol']>('PROFESIONAL');
  const [password, setPassword] = useState('');
  const [clinicaId, setClinicaId] = useState<string>(
    () => obtenerClinicas()[0]?.id || 'clinica-1'
  );
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sincronizar = () => {
      const listaCli = obtenerClinicas();
      setClinicas(listaCli);
      setClinicaId((prev) =>
        listaCli.some((c) => c.id === prev) ? prev : listaCli[0]?.id || ''
      );
      setCuentas(obtenerCuentas());
    };
    window.addEventListener('storage', sincronizar);
    window.addEventListener('murillo-clinica-changed', sincronizar);
    window.addEventListener('murillo-sesion-changed', sincronizar);
    return () => {
      window.removeEventListener('storage', sincronizar);
      window.removeEventListener('murillo-clinica-changed', sincronizar);
      window.removeEventListener('murillo-sesion-changed', sincronizar);
    };
  }, []);

  function handleAltaProfesional(e: React.FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (!nombre.trim()) {
      setMensaje('Introduce el nombre del profesional para darlo de alta.');
      return;
    }

    const nuevaCuenta: CuentaAcceso = {
      id: `cuenta-${Date.now()}`,
      nombre: nombre.trim(),
      rol,
      especialidadOrCargo:
        especialidadOrCargo.trim() ||
        (rol === 'GESTOR' ? 'Gestor' : 'Profesional'),
      password: password.trim() || undefined,
      clinicasPermitidas: clinicaId ? [clinicaId] : clinicas.map((c) => c.id),
      seccionesPermitidas:
        rol === 'GESTOR'
          ? ['agenda', 'pacientes', 'presupuestos', 'operativa', 'clinicas']
          : ['agenda', 'pacientes'],
    };

    const actualizada = [...cuentas, nuevaCuenta];
    setCuentas(actualizada);
    guardarCuentasEnStorage(actualizada);
    setNombre('');
    setPassword('');
    setMensaje(`Profesional "${nuevaCuenta.nombre}" dado de alta.`);
  }

  function toggleClinica(cuentaId: string, cliId: string) {
    const actualizada = cuentas.map((cta) => {
      if (cta.id !== cuentaId) return cta;
      const actuales = Array.isArray(cta.clinicasPermitidas)
        ? cta.clinicasPermitidas
        : [];
      const existe = actuales.includes(cliId);
      const siguientes = existe
        ? actuales.filter((item) => item !== cliId)
        : [...actuales, cliId];
      return { ...cta, clinicasPermitidas: siguientes };
    });
    setCuentas(actualizada);
    guardarCuentasEnStorage(actualizada);
  }

  function toggleSeccion(cuentaId: string, sec: SeccionIndice) {
    const actualizada = cuentas.map((cta) => {
      if (cta.id !== cuentaId) return cta;
      const actuales = Array.isArray(cta.seccionesPermitidas)
        ? cta.seccionesPermitidas
        : [];
      const existe = actuales.includes(sec);
      const siguientes = existe
        ? actuales.filter((item) => item !== sec)
        : [...actuales, sec];
      return { ...cta, seccionesPermitidas: siguientes };
    });
    setCuentas(actualizada);
    guardarCuentasEnStorage(actualizada);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      {/* Alta de profesional */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#0e848d',
            letterSpacing: '1.5px',
          }}
        >
          PROFESIONALES · CUENTAS Y ALTA DE EQUIPO
        </div>
        <h2 style={{ margin: '4px 0 12px', fontSize: '17px', color: '#0f172a' }}>
          Dar de alta nuevo profesional
        </h2>

        {mensaje && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#eef7f9',
              border: '1px solid #bddbe2',
              color: '#09636a',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {mensaje}
          </div>
        )}

        <form
          onSubmit={handleAltaProfesional}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre y apellidos *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <input
            placeholder="Especialidad o cargo"
            value={especialidadOrCargo}
            onChange={(e) => setEspecialidadOrCargo(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value as CuentaAcceso['rol'])}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            <option value="PROFESIONAL">Profesional</option>
            <option value="GESTOR">Gestor</option>
          </select>
          <select
            value={clinicaId}
            onChange={(e) => setClinicaId(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            {clinicas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          <input
            type="password"
            placeholder="Contraseña (opcional)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
          <button
            type="submit"
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Alta profesional
          </button>
        </form>
      </div>

      {/* Listado de profesionales y cuentas */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>
          Profesionales dados de alta ({cuentas.length})
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '12px',
          }}
        >
          {cuentas.map((cta) => {
            const clis = Array.isArray(cta.clinicasPermitidas)
              ? cta.clinicasPermitidas
              : [];
            const secs = Array.isArray(cta.seccionesPermitidas)
              ? cta.seccionesPermitidas
              : [];

            return (
              <div
                key={cta.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div>
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>{cta.nombre}</strong>{' '}
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    · {cta.rol === 'GESTOR' ? 'Gestor' : cta.especialidadOrCargo}
                  </span>
                </div>

                <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                  Clínicas:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {clinicas.map((c) => {
                    const marcada = clis.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleClinica(cta.id, c.id)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: marcada ? '1.5px solid #0e848d' : '1px solid #cbd5e1',
                          backgroundColor: marcada ? '#eef7f9' : '#ffffff',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {c.nombre}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                  Secciones:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {SECCIONES_DISPONIBLES.map((s) => {
                    const activa = secs.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleSeccion(cta.id, s.id)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: activa ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                          backgroundColor: activa ? '#e0f2fe' : '#ffffff',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {s.titulo}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SeccionProfesionalesGestor;
