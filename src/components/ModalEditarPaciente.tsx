'use client';

import React, { useEffect, useState } from 'react';
import type { PacienteUI } from '@/components/SeccionPacientesPilar2';

/**
 * Modal de EDICIÓN de paciente (lápiz ✎ del padrón).
 *
 * Corrige cualquier dato mal introducido: identidad (nombre, apellidos, DNI,
 * fecha de nacimiento), contacto (móvil/WhatsApp, fijo, email), datos
 * clínicos (alergias, medicación) y los datos que se imprimen en los
 * consentimientos (dirección, población, tutor legal). Guarda con
 * PATCH /api/pacientes/[id]; el borrado (×) es aparte y solo GESTOR.
 */

interface Props {
  paciente: PacienteUI;
  onCerrar: () => void;
  /** Se llama tras guardar: el padre refresca el padrón y muestra el aviso. */
  onGuardado: (mensaje: string) => void;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
};

const etiqueta: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  fontSize: '11px',
  color: '#475569',
  fontWeight: 600,
};

const estiloSeccion: React.CSSProperties = {
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  padding: '10px',
  backgroundColor: '#f8fafc',
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '8px',
};

export default function ModalEditarPaciente({ paciente, onCerrar, onGuardado }: Props) {
  const [nombre, setNombre] = useState(paciente.nombre || '');
  const [apellidos, setApellidos] = useState(paciente.apellidos || '');
  const [dni, setDni] = useState(paciente.dni || '');
  const [fechaNacimiento, setFechaNacimiento] = useState(paciente.fechaNacimiento || '');
  const [telefono, setTelefono] = useState(paciente.telefono || '');
  const [telefonoFijo, setTelefonoFijo] = useState(paciente.telefonoFijo || '');
  const [email, setEmail] = useState(paciente.email || '');
  const [aceptaWhatsapp, setAceptaWhatsapp] = useState(paciente.aceptaWhatsapp);
  const [alergias, setAlergias] = useState(paciente.alergias || '');
  const [medicacion, setMedicacion] = useState(paciente.medicacion || '');
  const [direccion, setDireccion] = useState(paciente.direccion || '');
  const [poblacion, setPoblacion] = useState(paciente.poblacion || '');
  const [provincia, setProvincia] = useState(paciente.provincia || '');
  const [codigoPostal, setCodigoPostal] = useState(paciente.codigoPostal || '');
  const [seguroMedico, setSeguroMedico] = useState(paciente.seguroMedico || '');
  const [observaciones, setObservaciones] = useState(paciente.observaciones || '');
  const [reclamaciones, setReclamaciones] = useState(paciente.reclamaciones || '');
  const [antecedentesMed, setAntecedentesMed] = useState(paciente.antecedentesMed || '');
  const [tutorNombre, setTutorNombre] = useState(paciente.tutorNombre || '');
  const [tutorDni, setTutorDni] = useState(paciente.tutorDni || '');

  const [guardando, setGuardando] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  // Escape cierra el modal sin guardar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCerrar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setErrorLocal(null);
    if (!nombre.trim() || !apellidos.trim() || !telefono.trim()) {
      setErrorLocal('Nombre, apellidos y móvil son obligatorios.');
      return;
    }
    setGuardando(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(`/api/pacientes/${paciente.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nombre: nombre.trim(),
          apellidos: apellidos.trim(),
          dni: dni.trim(),
          fechaNacimiento: fechaNacimiento.trim(),
          telefono: telefono.trim(),
          telefonoFijo: telefonoFijo.trim(),
          email: email.trim(),
          aceptaWhatsapp,
          alergias: alergias.trim(),
          medicacion: medicacion.trim(),
          antecedentesMed: antecedentesMed.trim(),
          direccion: direccion.trim(),
          poblacion: poblacion.trim(),
          provincia: provincia.trim(),
          codigoPostal: codigoPostal.trim(),
          seguroMedico: seguroMedico.trim(),
          observaciones: observaciones.trim(),
          reclamaciones: reclamaciones.trim(),
          tutorNombre: tutorNombre.trim(),
          tutorDni: tutorDni.trim(),
        }),
      });
      if (!data.ok) {
        setErrorLocal(data.error || 'No se pudieron guardar los cambios.');
        return;
      }
      onGuardado(`Datos de ${nombre.trim()} ${apellidos.trim()} actualizados.`);
    } catch {
      setErrorLocal('No se pudo contactar con el servidor.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '24px 12px',
        overflowY: 'auto',
        zIndex: 60,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <form
        onSubmit={guardar}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
          width: '100%',
          maxWidth: '640px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.18)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '2px', color: '#0e848d' }}>
              EDITAR PACIENTE
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
              {paciente.nombre} {paciente.apellidos}
              {paciente.numHistoria ? (
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                  {' '}· {paciente.numHistoria}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            title="Cerrar sin guardar"
            style={{
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              borderRadius: '8px',
              width: '34px',
              height: '34px',
              cursor: 'pointer',
              color: '#475569',
              fontSize: '15px',
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>

        {errorLocal && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {errorLocal}
          </div>
        )}

        <div style={{ ...estiloSeccion }}>
          <label style={etiqueta}>
            Nombre *
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} autoFocus />
          </label>
          <label style={etiqueta}>
            Apellidos *
            <input value={apellidos} onChange={(e) => setApellidos(e.target.value)} style={inputStyle} />
          </label>
          <label style={etiqueta}>
            DNI / NIE
            <input
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              placeholder="00000000X"
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Fecha de nacimiento
            <input
              type="date"
              value={fechaNacimiento}
              onChange={(e) => setFechaNacimiento(e.target.value)}
              style={inputStyle}
              title="Se usa para saber si el consentimiento lo firma el paciente o su tutor legal"
            />
          </label>
        </div>

        <div style={{ ...estiloSeccion }}>
          <label style={etiqueta}>
            Móvil · WhatsApp *
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} style={inputStyle} />
          </label>
          <label style={etiqueta}>
            Teléfono fijo
            <input value={telefonoFijo} onChange={(e) => setTelefonoFijo(e.target.value)} style={inputStyle} />
          </label>
          <label style={etiqueta}>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
            />
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              color: '#15803d',
              fontWeight: 700,
            }}
          >
            <input
              type="checkbox"
              checked={aceptaWhatsapp}
              onChange={(e) => setAceptaWhatsapp(e.target.checked)}
            />
            Acepta recordatorios por WhatsApp
          </label>
        </div>

        <div style={{ ...estiloSeccion }}>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Alergias
            <input
              value={alergias}
              onChange={(e) => setAlergias(e.target.value)}
              placeholder="Ninguna"
              style={inputStyle}
            />
          </label>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Medicación
            <input
              value={medicacion}
              onChange={(e) => setMedicacion(e.target.value)}
              placeholder="Ninguna"
              style={inputStyle}
            />
          </label>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Antecedentes médicos
            <input
              value={antecedentesMed}
              onChange={(e) => setAntecedentesMed(e.target.value)}
              placeholder="Diabetes, hipertensión…"
              style={inputStyle}
            />
          </label>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Reclamaciones (notas de salud)
            <textarea
              rows={2}
              value={reclamaciones}
              onChange={(e) => setReclamaciones(e.target.value)}
              placeholder="Reclamaciones o quejas del paciente…"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </label>
        </div>

        <div style={{ ...estiloSeccion }}>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Dirección (se imprime en los consentimientos)
            <input
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Calle, número, piso"
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Población
            <input
              value={poblacion}
              onChange={(e) => setPoblacion(e.target.value)}
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Provincia
            <input
              value={provincia}
              onChange={(e) => setProvincia(e.target.value)}
              placeholder="Provincia"
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Código postal
            <input
              value={codigoPostal}
              onChange={(e) => setCodigoPostal(e.target.value)}
              placeholder="C.P."
              style={inputStyle}
            />
          </label>
          <label style={etiqueta}>
            Seguro médico
            <input
              value={seguroMedico}
              onChange={(e) => setSeguroMedico(e.target.value)}
              placeholder="Compañía / póliza o NO"
              style={inputStyle}
              title="Compañía y póliza si tiene seguro; NO si no tiene"
            />
          </label>
          <label style={{ ...etiqueta, gridColumn: 'span 2' }}>
            Observaciones
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Observaciones administrativas de la ficha…"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </label>
          <label style={etiqueta}>
            Tutor legal (nombre)
            <input
              value={tutorNombre}
              onChange={(e) => setTutorNombre(e.target.value)}
              style={inputStyle}
              title="Solo necesario si el paciente es menor de edad"
            />
          </label>
          <label style={etiqueta}>
            Tutor legal (DNI)
            <input
              value={tutorDni}
              onChange={(e) => setTutorDni(e.target.value)}
              style={inputStyle}
              title="DNI/NIE del tutor que firmará los consentimientos"
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onCerrar}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: guardando ? '#94a3b8' : '#0e848d',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
              cursor: guardando ? 'wait' : 'pointer',
            }}
          >
            {guardando ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
