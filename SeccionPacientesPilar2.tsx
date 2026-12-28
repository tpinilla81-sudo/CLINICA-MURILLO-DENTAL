'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import OdontogramaFDI, {
  CaraDental,
  EstadoPiezaDental,
  RegistroPiezaGrafico,
} from '@/components/OdontogramaFDI';
import PestanaConsentimientos from '@/components/PestanaConsentimientos';
import ModalEditarPaciente from '@/components/ModalEditarPaciente';
import { useClinicaActiva } from '@/hooks/useClinicaActiva';
import { useSesion } from '@/hooks/useSesion';

/**
 * Pacientes (Pilar 02). Interfaz idéntica; los datos ya no viven en
 * localStorage sino en PostgreSQL (/api/pacientes y la ficha clínica
 * /api/pacientes/[id]/clinica con odontograma, notas y Tetoque reales).
 */

export interface PacienteUI {
  id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  telefonoFijo?: string;
  email?: string;
  dni?: string;
  clinicaId?: string;
  clinicaPrincipalId?: string;
  clinicasVisitadas?: string[];
  alergias?: string;
  medicacion?: string;
  antecedentesMed?: string;
  consentimientoFirmado: boolean;
  fechaAlta: string;
  numHistoria?: string;
  aceptaWhatsapp: boolean;
  fechaNacimiento?: string;
  direccion?: string;
  poblacion?: string;
  provincia?: string;
  codigoPostal?: string;
  seguroMedico?: string;
  observaciones?: string;
  reclamaciones?: string;
  tutorNombre?: string;
  tutorDni?: string;
}

interface NotaClinicaUI {
  id: string;
  fecha: string;
  profesional: string;
  motivo: string;
  evolucion: string;
}

interface SeguimientoTetoqueUI {
  id: string;
  fechaRegistro: string;
  piezaRef?: string;
  tratamientoRef: string;
  oclusionSensibilidad: string;
  observaciones: string;
  revisionProgramadaFecha?: string;
  recordatorioWhatsappProgramado: boolean;
  resuelto: boolean;
}

interface TratamientoRealizadoUI {
  tipo: 'cita' | 'proceso';
  fecha: string;
  horaInicio: string;
  horaFin: string;
  nombre: string;
  profesional: string | null;
  piezaDental?: number | null;
}

interface ItemPlanUI {
  id: string;
  nombre: string;
  codigo: string | null;
  piezaDental: number | null;
  estado: string;
  precio: number;
  fechaRealizacion: string | null;
}

interface ProcesoUI {
  id: string;
  codigo: string;
  titulo: string;
  estado: string;
  profesional: string | null;
  createdAt: string;
  items: ItemPlanUI[];
}

interface FichaClinica {
  clinicaId?: string | null;
  clinicaPrincipalId?: string | null;
  clinicasVisitadas?: string[];
  odontograma: {
    piezas: Record<string, EstadoPiezaDental>;
    graficos: Record<string, RegistroPiezaGrafico>;
  };
  notasClinicas: NotaClinicaUI[];
  revisionesTetoque: SeguimientoTetoqueUI[];
  // Panel «Últimos tratamientos» (Latest Procedures del software anterior)
  ultimosTratamientos?: TratamientoRealizadoUI[];
  // «Plan de tratamientos» del paciente (procesos de la sección PROCESO)
  procesos?: ProcesoUI[];
}

const inputStyle: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    cache: 'no-store',
  });
  return (await res.json()) as T;
}

export function SeccionPacientesPilar2({
  pacienteInicialId,
}: {
  pacienteInicialId?: string;
}) {
  const { clinicas, clinicaActiva, clinicaActivaId, seleccionarClinica } =
    useClinicaActiva();
  const { sesion } = useSesion();

  const [pacientes, setPacientes] = useState<PacienteUI[]>([]);
  const [busqueda, setBusqueda] = useState('');
  // Paciente cuya ficha está abierta ('' = vista de padrón: alta + listado)
  const [pacienteSelId, setPacienteSelId] = useState<string>(pacienteInicialId || '');
  const [ficha, setFicha] = useState<FichaClinica | null>(null);

  // Filtros del listado del padrón (se combinan con la búsqueda del servidor)
  const [filtroClinicaId, setFiltroClinicaId] = useState<string>('todas');
  const [ambitoClinica, setAmbitoClinica] = useState<'todos' | 'principal' | 'atendidos'>(
    'todos'
  );
  const [orden, setOrden] = useState<'apellidos' | 'nombre' | 'alta'>('apellidos');

  // Alta en padrón
  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [telefono, setTelefono] = useState('');
  const [telefonoFijo, setTelefonoFijo] = useState('');
  const [emailPaciente, setEmailPaciente] = useState('');
  const [aceptaWhatsappAlta, setAceptaWhatsappAlta] = useState(true);
  const [dni, setDni] = useState('');
  const [alergias, setAlergias] = useState('');
  const [medicacion, setMedicacion] = useState('');
  const [direccionAlta, setDireccionAlta] = useState('');
  const [poblacionAlta, setPoblacionAlta] = useState('');
  const [provinciaAlta, setProvinciaAlta] = useState('');
  const [cpAlta, setCpAlta] = useState('');
  const [seguroAlta, setSeguroAlta] = useState('');
  const [consentimientoFirmado, setConsentimientoFirmado] = useState(true);
  const [clinicaPrincipalAlta, setClinicaPrincipalAlta] = useState<string>('');
  const [aviso, setAviso] = useState<string | null>(null);

  const [estadoPiezaActiva, setEstadoPiezaActiva] = useState<EstadoPiezaDental>('caries');
  const [piezaTetoque, setPiezaTetoque] = useState('16');
  const [guardandoOdonto, setGuardandoOdonto] = useState(false);

  // Edición de contacto del paciente seleccionado (ficha)
  const [contacto, setContacto] = useState({
    telefono: '',
    telefonoFijo: '',
    email: '',
    aceptaWhatsapp: true,
  });
  const [guardandoContacto, setGuardandoContacto] = useState(false);

  // Dirección y datos de la ficha (software anterior: dirección completa,
  // seguro médico y observaciones) — editable desde la propia ficha
  const [direccionFicha, setDireccionFicha] = useState({
    direccion: '',
    poblacion: '',
    provincia: '',
    codigoPostal: '',
    seguroMedico: '',
    observaciones: '',
  });
  const [guardandoDireccion, setGuardandoDireccion] = useState(false);

  // Notas de salud (software anterior: alergias, antecedentes, medicación y
  // reclamaciones) — editable desde la propia ficha
  const [notasSalud, setNotasSalud] = useState({
    alergias: '',
    antecedentesMed: '',
    medicacion: '',
    reclamaciones: '',
  });
  const [guardandoNotasSalud, setGuardandoNotasSalud] = useState(false);

  // Tetoque
  const [tratamientoTetoque, setTratamientoTetoque] = useState('Corona / Prótesis');
  const [tipoTetoque, setTipoTetoque] =
    useState<'toque_oclusal' | 'sensibilidad' | 'molestia_revision' | 'sin_molestias'>('toque_oclusal');
  const [obsTetoque, setObsTetoque] = useState('');
  const [fechaRevTetoque, setFechaRevTetoque] = useState('');
  const [waTetoque, setWaTetoque] = useState(true);

  // Notas
  const [motivoNota, setMotivoNota] = useState('Consulta clínica');
  const [textoNota, setTextoNota] = useState('');

  // Edición (lápiz ✎) y borrado (×) del paciente del padrón
  const [pacienteEditId, setPacienteEditId] = useState<string | null>(null);
  const [borrandoPaciente, setBorrandoPaciente] = useState(false);

  const esGestor = sesion?.rol === 'GESTOR';
  const pacienteEdit = useMemo(
    () => pacientes.find((p) => p.id === pacienteEditId) || null,
    [pacientes, pacienteEditId]
  );

  const cargarPacientes = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (busqueda.trim()) params.set('q', busqueda.trim());
      if (filtroClinicaId !== 'todas') {
        params.set('clinicaId', filtroClinicaId);
        params.set('ambito', ambitoClinica);
      }
      const data = await api<{ ok: boolean; pacientes?: PacienteUI[] }>(
        `/api/pacientes?${params.toString()}`
      );
      if (data.ok && data.pacientes) {
        setPacientes(data.pacientes);
      }
    } catch {
      // mantener listado actual
    }
  }, [busqueda, filtroClinicaId, ambitoClinica]);

  const cargarFicha = useCallback(async (pacienteId: string) => {
    if (!pacienteId) {
      setFicha(null);
      return;
    }
    try {
      const data = await api<{
        ok: boolean;
        ficha?: FichaClinica & {
          alergias?: string | null;
          medicacion?: string | null;
          antecedentesMed?: string | null;
          direccion?: string | null;
          poblacion?: string | null;
          provincia?: string | null;
          codigoPostal?: string | null;
          seguroMedico?: string | null;
          observaciones?: string | null;
          reclamaciones?: string | null;
        };
        error?: string;
      }>(`/api/pacientes/${pacienteId}/clinica`);
      if (data.ok && data.ficha) {
        setFicha({
          clinicaPrincipalId: data.ficha.clinicaPrincipalId ?? data.ficha.clinicaId,
          clinicasVisitadas: data.ficha.clinicasVisitadas || [],
          odontograma: data.ficha.odontograma,
          notasClinicas: data.ficha.notasClinicas,
          revisionesTetoque: data.ficha.revisionesTetoque,
          ultimosTratamientos: data.ficha.ultimosTratamientos || [],
          procesos: data.ficha.procesos || [],
        });
      } else {
        setFicha(null);
      }
    } catch {
      setFicha(null);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void cargarPacientes(), 250);
    return () => clearTimeout(t);
  }, [cargarPacientes]);

  useEffect(() => {
    void cargarFicha(pacienteSelId);
  }, [pacienteSelId, cargarFicha]);

  // Si llega un paciente concreto (botón «Ficha» de la agenda, enlace
  // /pacientes/[id]…), su expediente se abre directamente.
  useEffect(() => {
    if (pacienteInicialId) setPacienteSelId(pacienteInicialId);
  }, [pacienteInicialId]);

  const pacientesOrdenados = useMemo(() => {
    const lista = [...pacientes];
    if (orden === 'nombre') {
      lista.sort((a, b) =>
        `${a.nombre} ${a.apellidos}`.localeCompare(`${b.nombre} ${b.apellidos}`, 'es')
      );
    } else if (orden === 'alta') {
      lista.sort((a, b) => (b.fechaAlta || '').localeCompare(a.fechaAlta || ''));
    } else {
      lista.sort((a, b) =>
        `${a.apellidos} ${a.nombre}`.localeCompare(`${b.apellidos} ${b.nombre}`, 'es')
      );
    }
    return lista;
  }, [pacientes, orden]);

  const pacienteActual = useMemo(
    () => pacientes.find((p) => p.id === pacienteSelId) || null,
    [pacientes, pacienteSelId]
  );

  // El formulario de contacto siempre refleja los datos del paciente abierto
  useEffect(() => {
    if (pacienteActual) {
      setContacto({
        telefono: pacienteActual.telefono || '',
        telefonoFijo: pacienteActual.telefonoFijo || '',
        email: pacienteActual.email || '',
        aceptaWhatsapp: pacienteActual.aceptaWhatsapp,
      });
      setDireccionFicha({
        direccion: pacienteActual.direccion || '',
        poblacion: pacienteActual.poblacion || '',
        provincia: pacienteActual.provincia || '',
        codigoPostal: pacienteActual.codigoPostal || '',
        seguroMedico: pacienteActual.seguroMedico || '',
        observaciones: pacienteActual.observaciones || '',
      });
      setNotasSalud({
        alergias: pacienteActual.alergias || '',
        antecedentesMed: pacienteActual.antecedentesMed || '',
        medicacion: pacienteActual.medicacion || '',
        reclamaciones: pacienteActual.reclamaciones || '',
      });
    }
  }, [pacienteActual]);

  function cambiarClinica(nextId: string) {
    seleccionarClinica(nextId);
  }

  function nombreClinica(id: string): string {
    return clinicas.find((c) => c.id === id)?.nombre || '—';
  }

  function codigosClinicas(ids: string[]): string {
    return ids
      .map((id) => clinicas.find((c) => c.id === id)?.codigo || id)
      .join(', ');
  }

  async function cambiarClinicaPrincipal(pacienteId: string, nuevaPrincipal: string) {
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/pacientes/${pacienteId}/clinica`,
      {
        method: 'PATCH',
        body: JSON.stringify({ clinicaPrincipalId: nuevaPrincipal }),
      }
    );
    if (!data.ok) {
      setAviso(data.error || 'No se pudo cambiar la clínica principal.');
      return;
    }
    setAviso(`Clínica principal actualizada a «${nombreClinica(nuevaPrincipal)}».`);
    await Promise.all([cargarPacientes(), cargarFicha(pacienteId)]);
  }

  async function handleAltaPaciente(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (!nombre.trim() || !apellidos.trim() || !telefono.trim()) {
      setAviso('Completa nombre, apellidos y teléfono para registrar al paciente.');
      return;
    }

    const data = await api<{ ok: boolean; error?: string; paciente?: PacienteUI }>(
      '/api/pacientes',
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          apellidos: apellidos.trim(),
          telefono: telefono.trim(),
          telefonoFijo: telefonoFijo.trim(),
          email: emailPaciente.trim(),
          aceptaWhatsapp: aceptaWhatsappAlta,
          dni: dni.trim(),
          clinicaId: clinicaPrincipalAlta || clinicaActivaId,
          alergias: alergias.trim(),
          medicacion: medicacion.trim(),
          direccion: direccionAlta.trim(),
          poblacion: poblacionAlta.trim(),
          provincia: provinciaAlta.trim(),
          codigoPostal: cpAlta.trim(),
          seguroMedico: seguroAlta.trim(),
          consentimientoFirmado,
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo registrar al paciente.');
      return;
    }

    setNombre('');
    setApellidos('');
    setTelefono('');
    setTelefonoFijo('');
    setEmailPaciente('');
    setAceptaWhatsappAlta(true);
    setDni('');
    setAlergias('');
    setMedicacion('');
    setDireccionAlta('');
    setPoblacionAlta('');
    setProvinciaAlta('');
    setCpAlta('');
    setSeguroAlta('');
    setConsentimientoFirmado(true);
    setAviso(`Paciente registrado en padrón con nº de historia ${data.paciente?.numHistoria || '—'}. Se abre su expediente.`);
    // Limpiar la búsqueda para que el nuevo paciente siempre aparezca y su
    // expediente se abra sin depender del filtro que hubiera activo.
    setBusqueda('');
    await cargarPacientes();
    if (data.paciente?.id) setPacienteSelId(data.paciente.id);
  }

  async function guardarContacto() {
    if (!pacienteActual) return;
    if (!contacto.telefono.trim()) {
      setAviso('El móvil/WhatsApp del paciente no puede quedar vacío.');
      return;
    }
    setGuardandoContacto(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/pacientes/${pacienteActual.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            telefono: contacto.telefono.trim(),
            telefonoFijo: contacto.telefonoFijo.trim(),
            email: contacto.email.trim(),
            aceptaWhatsapp: contacto.aceptaWhatsapp,
          }),
        }
      );
      setAviso(
        data.ok
          ? `Contacto de ${pacienteActual.nombre} actualizado.`
          : data.error || 'No se pudo actualizar el contacto.'
      );
      if (data.ok) await cargarPacientes();
    } finally {
      setGuardandoContacto(false);
    }
  }

  // Dirección completa + seguro médico + observaciones (bloque de la ficha).
  async function guardarDireccionFicha() {
    if (!pacienteActual) return;
    setGuardandoDireccion(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/pacientes/${pacienteActual.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            direccion: direccionFicha.direccion.trim(),
            poblacion: direccionFicha.poblacion.trim(),
            provincia: direccionFicha.provincia.trim(),
            codigoPostal: direccionFicha.codigoPostal.trim(),
            seguroMedico: direccionFicha.seguroMedico.trim(),
            observaciones: direccionFicha.observaciones.trim(),
          }),
        }
      );
      setAviso(
        data.ok
          ? `Dirección y ficha de ${pacienteActual.nombre} actualizadas.`
          : data.error || 'No se pudo actualizar la dirección.'
      );
      if (data.ok) await cargarPacientes();
    } finally {
      setGuardandoDireccion(false);
    }
  }

  // Notas de salud: alergias, antecedentes, medicación y reclamaciones.
  async function guardarNotasSaludFicha() {
    if (!pacienteActual) return;
    setGuardandoNotasSalud(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(
        `/api/pacientes/${pacienteActual.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            alergias: notasSalud.alergias.trim(),
            antecedentesMed: notasSalud.antecedentesMed.trim(),
            medicacion: notasSalud.medicacion.trim(),
            reclamaciones: notasSalud.reclamaciones.trim(),
          }),
        }
      );
      setAviso(
        data.ok
          ? `Notas de salud de ${pacienteActual.nombre} actualizadas.`
          : data.error || 'No se pudieron actualizar las notas de salud.'
      );
      if (data.ok) await cargarPacientes();
    } finally {
      setGuardandoNotasSalud(false);
    }
  }

  // «Imprimir plan» (botón del software anterior): abre una ventana con el
  // plan de tratamientos del paciente listo para imprimir o guardar en PDF.
  function imprimirPlan() {
    if (!pacienteActual) return;
    const procesos = ficha?.procesos || [];
    const formatearFecha = (iso: string) =>
      new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const formatearHora = (iso: string) =>
      new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const filas = procesos
      .map((proc) => {
        const realizados = proc.items.filter((i) => i.estado === 'REALIZADO').length;
        const total = proc.items.reduce((suma, i) => suma + (i.precio || 0), 0);
        const items = proc.items
          .map(
            (it) => `<tr>
              <td>${it.nombre}${it.piezaDental ? ` (pieza ${it.piezaDental})` : ''}</td>
              <td class="cen">${it.codigo || '—'}</td>
              <td class="cen">${
                it.estado === 'REALIZADO'
                  ? `Realizado${it.fechaRealizacion ? ` (${formatearFecha(it.fechaRealizacion)})` : ''}`
                  : it.estado === 'EN_CURSO'
                    ? 'En curso'
                    : 'Pendiente'
              }</td>
              <td class="der">${it.precio.toFixed(2)} €</td>
            </tr>`
          )
          .join('');
        return `<h2>${proc.titulo} <span class="cod">(${proc.codigo})</span></h2>
          <p class="meta">Estado: <strong>${proc.estado}</strong> · Profesional: <strong>${
            proc.profesional || '—'
          }</strong> · Progreso: <strong>${realizados}/${proc.items.length}</strong> · Creado: ${formatearFecha(
            proc.createdAt + 'T12:00:00'
          )}</p>
          <table><thead><tr><th>Tratamiento</th><th class="cen">Código</th><th class="cen">Estado</th><th class="der">Precio</th></tr></thead>
          <tbody>${items || '<tr><td colspan="4" class="cen">Sin pasos todavía</td></tr>'}</tbody>
          <tfoot><tr><td colspan="3">Total estimado del proceso</td><td class="der">${total.toFixed(2)} €</td></tr></tfoot></table>`;
      })
      .join('<div class="salto"></div>');

    const ultimos = (ficha?.ultimosTratamientos || []).slice(0, 12);
    const historial = ultimos
      .map(
        (t) =>
          `<tr><td>${formatearFecha(t.fecha)}</td><td class="cen">${formatearHora(t.horaInicio)} - ${formatearHora(
            t.horaFin
          )}</td><td>${t.nombre}${t.piezaDental ? ` (pieza ${t.piezaDental})` : ''}</td></tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Plan de tratamientos — ${pacienteActual.nombre} ${pacienteActual.apellidos}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 32px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h2 { font-size: 15px; margin: 18px 0 2px; }
  .cod { color: #64748b; font-weight: 400; font-size: 12px; }
  .meta { font-size: 12px; color: #475569; margin: 0 0 8px; }
  .paciente { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; }
  .cen { text-align: center; } .der { text-align: right; }
  tfoot td { font-weight: 700; background: #f8fafc; }
  .salto { border-top: 2px solid #e2e8f0; margin: 14px 0; }
  .pie { margin-top: 24px; font-size: 11px; color: #64748b; }
  @media print { body { margin: 12mm; } }
</style></head><body>
<h1>Plan de tratamientos</h1>
<p class="meta">Clínica Dental — documento generado el ${new Date().toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}</p>
<div class="paciente">
  <strong>${pacienteActual.nombre} ${pacienteActual.apellidos}</strong>
  · Nº historia: ${pacienteActual.numHistoria || '—'}
  · DNI: ${pacienteActual.dni || '—'}<br>
  Nacimiento: ${pacienteActual.fechaNacimiento ? formatearFecha(pacienteActual.fechaNacimiento + 'T12:00:00') : '—'}
  · Teléfono: ${pacienteActual.telefono}
  · Alergias: <strong>${pacienteActual.alergias || 'ninguna'}</strong>
</div>
${procesos.length > 0 ? filas : '<p class="meta">Este paciente todavía no tiene procesos de tratamiento.</p>'}
${
      historial
        ? `<h2>Últimos tratamientos realizados</h2>
<table><thead><tr><th>Fecha</th><th class="cen">Horario</th><th>Tratamiento</th></tr></thead><tbody>${historial}</tbody></table>`
        : ''
    }
<p class="pie">Documento orientativo generado por el sistema de gestión de la clínica; los precios son los vigentes al crear cada paso del plan.</p>
<script>window.onload = function () { window.print(); };</script>
</body></html>`;

    const ventana = window.open('', '_blank', 'width=900,height=700');
    if (!ventana) {
      setAviso('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e inténtalo de nuevo.');
      return;
    }
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
  }

  // Borrado del padrón (solo GESTOR, sin historial real).
  async function eliminarPaciente(p: PacienteUI) {
    const confirmado = window.confirm(
      `¿Eliminar a ${p.nombre} ${p.apellidos} del padrón?\n\nSolo se puede borrar a pacientes sin historial real (sin citas completadas, cobros, presupuestos o notas clínicas).\nEsta acción no se puede deshacer.`
    );
    if (!confirmado || borrandoPaciente) return;
    setBorrandoPaciente(true);
    try {
      const data = await api<{ ok: boolean; error?: string }>(`/api/pacientes/${p.id}`, {
        method: 'DELETE',
      });
      if (!data.ok) {
        setAviso(data.error || 'No se pudo eliminar al paciente.');
        return;
      }
      setAviso(`${p.nombre} ${p.apellidos} eliminado del padrón.`);
      if (pacienteSelId === p.id) setPacienteSelId('');
      await cargarPacientes();
    } finally {
      setBorrandoPaciente(false);
    }
  }

  function abrirFicha(pacienteId: string) {
    setPacienteSelId(pacienteId);
  }

  function volverAlPadron() {
    setPacienteSelId('');
  }

  async function registrarOdontograma(
    pieza: string,
    caraDental: 'PIEZA_COMPLETA' | CaraDental,
    estadoHallazgo: EstadoPiezaDental
  ) {
    if (!pacienteActual || guardandoOdonto) return;
    setGuardandoOdonto(true);
    try {
      await api(`/api/pacientes/${pacienteActual.id}/clinica`, {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'ODONTOGRAMA',
          piezaDental: Number(pieza),
          caraDental,
          estadoHallazgo,
        }),
      });
      await cargarFicha(pacienteActual.id);
    } catch {
      // sin conexión: el estado actual sigue visible
    } finally {
      setGuardandoOdonto(false);
    }
  }

  function handleClickPiezaGrafica(pieza: string) {
    setPiezaTetoque(pieza);
    if (!pacienteActual) return;

    const estadoGeneral = ficha?.odontograma.piezas[pieza] || 'sano';

    if (estadoPiezaActiva === 'sano') {
      void registrarOdontograma(pieza, 'PIEZA_COMPLETA', 'sano');
      return;
    }
    if (
      estadoPiezaActiva === 'corona' ||
      estadoPiezaActiva === 'implante' ||
      estadoPiezaActiva === 'endodoncia' ||
      estadoPiezaActiva === 'ausente'
    ) {
      const siguiente: EstadoPiezaDental =
        estadoGeneral === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;
      void registrarOdontograma(pieza, 'PIEZA_COMPLETA', siguiente);
    }
  }

  function handleClickCaraGrafica(pieza: string, cara: CaraDental) {
    setPiezaTetoque(pieza);
    if (!pacienteActual) return;

    const prevReg = ficha?.odontograma.graficos[pieza] || { estadoGeneral: 'sano', caras: {} };
    const prevCaras = prevReg.caras || {};

    if (estadoPiezaActiva === 'sano') {
      if (prevCaras[cara]) {
        void registrarOdontograma(pieza, cara, 'sano');
      }
      return;
    }
    if (estadoPiezaActiva === 'caries' || estadoPiezaActiva === 'obturacion') {
      const nuevoEstado: EstadoPiezaDental =
        prevCaras[cara] === estadoPiezaActiva ? 'sano' : estadoPiezaActiva;
      void registrarOdontograma(pieza, cara, nuevoEstado);
    }
  }

  async function handleGuardarTetoque(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual) return;

    const piezaNum = Number(piezaTetoque.replace(/[^0-9]/g, ''));
    const data = await api<{ ok: boolean; error?: string }>(
      `/api/pacientes/${pacienteActual.id}/clinica`,
      {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'TETOQUE',
          tipo: tipoTetoque,
          piezaDental: Number.isInteger(piezaNum) && piezaNum > 0 ? piezaNum : null,
          descripcionSintoma:
            obsTetoque.trim() || 'Control de toque/oclusión, sensibilidad y revisión.',
          ajusteRealizado: tratamientoTetoque.trim() || 'Revisión',
          fechaCitaControl: fechaRevTetoque || null,
          requiereSeguimientoWa: waTetoque,
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo guardar el control Tetoque.');
      return;
    }
    setObsTetoque('');
    setFechaRevTetoque('');
    setAviso(
      fechaRevTetoque
        ? 'Control Tetoque guardado con cita de revisión creada en agenda.'
        : 'Control Tetoque guardado.'
    );
    await cargarFicha(pacienteActual.id);
  }

  async function handleToggleResueltoTetoque(id: string) {
    if (!pacienteActual) return;
    await api(`/api/pacientes/${pacienteActual.id}/clinica`, {
      method: 'PATCH',
      body: JSON.stringify({ tetoqueId: id }),
    });
    await cargarFicha(pacienteActual.id);
  }

  async function handleGuardarNota(e: React.FormEvent) {
    e.preventDefault();
    if (!pacienteActual || !textoNota.trim()) return;

    const data = await api<{ ok: boolean; error?: string }>(
      `/api/pacientes/${pacienteActual.id}/clinica`,
      {
        method: 'POST',
        body: JSON.stringify({
          tipoAccion: 'NOTA_CLINICA',
          titulo: motivoNota.trim() || 'Evolución clínica',
          evolucion: textoNota.trim(),
        }),
      }
    );

    if (!data.ok) {
      setAviso(data.error || 'No se pudo guardar la nota clínica.');
      return;
    }
    setTextoNota('');
    await cargarFicha(pacienteActual.id);
  }

  const piezasActuales = ficha?.odontograma.piezas || {};
  const registrosGraficosActuales = ficha?.odontograma.graficos || {};
  const tetoquesPaciente = ficha?.revisionesTetoque || [];
  const notasPaciente = ficha?.notasClinicas || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: '#0e848d',
              letterSpacing: '1.5px',
            }}
          >
            SECCIÓN PACIENTES · PILAR 02 (HISTORIA CLÍNICA, ODONTOGRAMA GRÁFICO &amp; TETOQUE)
          </div>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Alta de pacientes, padrón con filtros de búsqueda y expediente clínico del Pilar 02 ({clinicaActiva?.nombre || ''}).
          </div>
        </div>

        <label style={{ fontSize: '12px', fontWeight: 700 }}>
          Clínica:{' '}
          <select
            value={clinicaActivaId}
            onChange={(e) => cambiarClinica(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            {clinicas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>

      {aviso && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#eef7f9',
            border: '1px solid #bddbe2',
            color: '#09636a',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          {aviso}
        </div>
      )}

      {!pacienteActual && (
        <>
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d6e3e7',
          borderRadius: '12px',
          padding: '16px',
        }}
      >
        <h2 style={{ margin: '0 0 10px', fontSize: '17px' }}>Alta en padrón de pacientes</h2>
        <form
          onSubmit={handleAltaPaciente}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '8px',
          }}
        >
          <input
            placeholder="Nombre *"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Apellidos *"
            value={apellidos}
            onChange={(e) => setApellidos(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Móvil · WhatsApp *"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            style={inputStyle}
            title="Móvil del paciente: es el número que usan los recordatorios automáticos de WhatsApp"
          />
          <input
            placeholder="Teléfono fijo"
            value={telefonoFijo}
            onChange={(e) => setTelefonoFijo(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Email"
            value={emailPaciente}
            onChange={(e) => setEmailPaciente(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="DNI / NIE"
            value={dni}
            onChange={(e) => setDni(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Alergias"
            value={alergias}
            onChange={(e) => setAlergias(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Medicación"
            value={medicacion}
            onChange={(e) => setMedicacion(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Dirección"
            value={direccionAlta}
            onChange={(e) => setDireccionAlta(e.target.value)}
            style={inputStyle}
            title="Calle, número y piso (se imprime en los consentimientos)"
          />
          <input
            placeholder="Localidad"
            value={poblacionAlta}
            onChange={(e) => setPoblacionAlta(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Provincia"
            value={provinciaAlta}
            onChange={(e) => setProvinciaAlta(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Código postal"
            value={cpAlta}
            onChange={(e) => setCpAlta(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Seguro médico (compañía o NO)"
            value={seguroAlta}
            onChange={(e) => setSeguroAlta(e.target.value)}
            style={inputStyle}
            title="Compañía y póliza si tiene seguro; NO si no tiene"
          />
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 700 }}>
            Clínica principal
            <select
              value={clinicaPrincipalAlta || clinicaActivaId}
              onChange={(e) => setClinicaPrincipalAlta(e.target.value)}
              style={{ ...inputStyle, fontWeight: 400 }}
            >
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <input
              type="checkbox"
              checked={consentimientoFirmado}
              onChange={(e) => setConsentimientoFirmado(e.target.checked)}
            />
            Consentimiento clínico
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
            title="Los recordatorios automáticos de cita se envían a este número por WhatsApp"
          >
            <input
              type="checkbox"
              checked={aceptaWhatsappAlta}
              onChange={(e) => setAceptaWhatsappAlta(e.target.checked)}
            />
            Acepta recordatorios por WhatsApp
          </label>
          <button
            type="submit"
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0e848d',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Dar de alta paciente
          </button>
        </form>
      </div>

          {/* LISTADO DEL PADRÓN CON FILTROS DE BÚSQUEDA */}
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #d6e3e7',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '17px' }}>Listado de pacientes</h2>
              <span style={{ fontSize: '12px', color: '#475569', fontWeight: 700 }}>
                {pacientesOrdenados.length}{' '}
                {pacientesOrdenados.length === 1 ? 'paciente' : 'pacientes'}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '8px',
                alignItems: 'end',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#475569',
                }}
              >
                Buscar
                <input
                  placeholder="Nombre, móvil, DNI, nº historia, email..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  style={{ ...inputStyle, fontWeight: 400 }}
                />
              </label>
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#475569',
                }}
              >
                Clínica
                <select
                  value={filtroClinicaId}
                  onChange={(e) => setFiltroClinicaId(e.target.value)}
                  style={{ ...inputStyle, fontWeight: 400 }}
                >
                  <option value="todas">Todas las clínicas</option>
                  {clinicaActiva && (
                    <option value={clinicaActivaId}>
                      Clínica activa ({clinicaActiva.codigo || clinicaActiva.nombre})
                    </option>
                  )}
                  {clinicas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#475569',
                }}
                title="Cuando filtras por clínica: principal, atendidos o ambos"
              >
                Ámbito
                <select
                  value={ambitoClinica}
                  onChange={(e) =>
                    setAmbitoClinica(e.target.value as 'todos' | 'principal' | 'atendidos')
                  }
                  disabled={filtroClinicaId === 'todas'}
                  style={{ ...inputStyle, fontWeight: 400 }}
                >
                  <option value="todos">Principal o atendidos</option>
                  <option value="principal">Solo clínica principal</option>
                  <option value="atendidos">Solo atendidos en ella</option>
                </select>
              </label>
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#475569',
                }}
              >
                Orden
                <select
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as 'apellidos' | 'nombre' | 'alta')}
                  style={{ ...inputStyle, fontWeight: 400 }}
                >
                  <option value="apellidos">Apellidos A-Z</option>
                  <option value="nombre">Nombre A-Z</option>
                  <option value="alta">Alta más reciente</option>
                </select>
              </label>
            </div>

            <div style={{ fontSize: '11px', color: '#64748b' }}>
              Pincha en un paciente o en su botón «Entrar» para abrir sus datos, historial,
              consentimientos y odontograma. Con el lápiz corriges sus datos y con la X lo
              eliminas del padrón.
            </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {pacientesOrdenados.length === 0 && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '8px',
                  border: '1px dashed #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#64748b',
                  fontSize: '13px',
                  textAlign: 'center',
                }}
              >
                No hay pacientes que coincidan con la búsqueda o los filtros.
              </div>
            )}
            {pacientesOrdenados.map((p) => {
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    gap: '8px',
                    alignItems: 'center',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    padding: '8px 8px 8px 10px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => abrirFicha(p.id)}
                    title="Entrar: abrir la ficha completa del paciente"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: 'left',
                      border: 'none',
                      backgroundColor: 'transparent',
                      cursor: 'pointer',
                      fontSize: '13px',
                      padding: '2px 2px',
                    }}
                  >
                    <strong>
                      {p.nombre} {p.apellidos}
                    </strong>
                    <div style={{ fontSize: '12px', color: '#475569', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
                      <span>
                        Móvil: <strong>{p.telefono}</strong>
                        {p.aceptaWhatsapp ? (
                          <span
                            title="Acepta recordatorios automáticos por WhatsApp"
                            style={{
                              backgroundColor: '#25D366',
                              color: '#ffffff',
                              borderRadius: '4px',
                              padding: '0 4px',
                              fontSize: '9px',
                              fontWeight: 800,
                              marginLeft: '3px',
                            }}
                          >
                            WA
                          </span>
                        ) : null}
                      </span>
                      {p.telefonoFijo ? <span>· Fijo: {p.telefonoFijo}</span> : null}
                      {p.numHistoria ? <span>· {p.numHistoria}</span> : null}
                      {p.dni ? <span>· DNI: {p.dni}</span> : null}
                      {p.email ? <span>· {p.email}</span> : null}
                    </div>
                    <div style={{ fontSize: '11px', marginTop: '2px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      <span
                        style={{
                          backgroundColor: '#eef2ff',
                          color: '#3730a3',
                          borderRadius: '5px',
                          padding: '1px 5px',
                          fontWeight: 700,
                        }}
                      >
                        Principal: {p.clinicaPrincipalId ? nombreClinica(p.clinicaPrincipalId) : '—'}
                      </span>
                      {(p.clinicasVisitadas || []).length > 0 && (
                        <span
                          style={{
                            backgroundColor: '#f0fdfa',
                            color: '#0f766e',
                            borderRadius: '5px',
                            padding: '1px 5px',
                            fontWeight: 700,
                          }}
                        >
                          Atendido en: {codigosClinicas(p.clinicasVisitadas || [])}
                        </span>
                      )}
                    </div>
                  </button>
                  <div
                    style={{
                      display: 'flex',
                      gap: '4px',
                      justifyContent: 'center',
                      alignItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => abrirFicha(p.id)}
                      title="Entrar en la ficha del paciente (datos, historial, consentimientos...)"
                      aria-label={`Entrar en la ficha de ${p.nombre} ${p.apellidos}`}
                      style={{
                        height: '27px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '0 8px',
                        borderRadius: '6px',
                        border: '1px solid #0e848d',
                        backgroundColor: '#0e848d',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="13"
                        height="13"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                        <path d="M10 17l5-5-5-5" />
                        <path d="M15 12H3" />
                      </svg>
                      Entrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPacienteEditId(p.id)}
                      title="Editar los datos de este paciente"
                      aria-label={`Editar ${p.nombre} ${p.apellidos}`}
                      style={{
                        width: '27px',
                        height: '25px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#0e848d',
                        cursor: 'pointer',
                      }}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="13"
                        height="13"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                      </svg>
                    </button>
                    {esGestor && (
                      <button
                        type="button"
                        onClick={() => void eliminarPaciente(p)}
                        disabled={borrandoPaciente}
                        title="Eliminar a este paciente del padrón (solo sin historial real)"
                        aria-label={`Eliminar ${p.nombre} ${p.apellidos}`}
                        style={{
                          width: '27px',
                          height: '25px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#ffffff',
                          color: '#b91c1c',
                          cursor: borrandoPaciente ? 'wait' : 'pointer',
                          opacity: borrandoPaciente ? 0.5 : 1,
                        }}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          width="13"
                          height="13"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </>
      )}

      {pacienteActual && (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #d6e3e7',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
            <>
              <div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '10px',
                    marginBottom: '4px',
                  }}
                >
                  <button
                    type="button"
                    onClick={volverAlPadron}
                    title="Volver al listado de pacientes con filtros"
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0e848d',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    ← Volver al listado
                  </button>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                    Ficha abierta: contacto, dirección y notas de salud, últimos
                    tratamientos, plan con «Imprimir plan», consentimientos,
                    odontograma, Tetoque y notas clínicas.
                  </span>
                </div>
                <h2 style={{ margin: 0, fontSize: '18px' }}>
                  Expediente Pilar 02 · {pacienteActual.nombre} {pacienteActual.apellidos}
                </h2>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                  Alergias: <strong>{pacienteActual.alergias || 'Ninguna'}</strong> · Medicación:{' '}
                  <strong>{pacienteActual.medicacion || 'Ninguna'}</strong> · Seguro médico:{' '}
                  <strong>{pacienteActual.seguroMedico || 'NO'}</strong> · Consentimiento:{' '}
                  <strong>{pacienteActual.consentimientoFirmado ? 'Firmado' : 'Pendiente'}</strong>
                </div>
                {(pacienteActual.direccion ||
                  pacienteActual.poblacion ||
                  pacienteActual.provincia ||
                  pacienteActual.codigoPostal) && (
                  <div style={{ fontSize: '12px', color: '#475569' }}>
                    Dirección:{' '}
                    <strong>
                      {[
                        pacienteActual.direccion,
                        pacienteActual.poblacion,
                        pacienteActual.provincia,
                        pacienteActual.codigoPostal,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </strong>
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '8px',
                    marginTop: '6px',
                    fontSize: '12px',
                    color: '#475569',
                  }}
                >
                  <span>
                    Clínica principal:{' '}
                    <strong>
                      {ficha?.clinicaPrincipalId
                        ? nombreClinica(ficha.clinicaPrincipalId)
                        : pacienteActual.clinicaPrincipalId
                          ? nombreClinica(pacienteActual.clinicaPrincipalId)
                          : '—'}
                    </strong>
                  </span>
                  {sesion?.rol === 'GESTOR' ? (
                    <select
                      value={ficha?.clinicaPrincipalId || ''}
                      onChange={(e) =>
                        void cambiarClinicaPrincipal(pacienteActual.id, e.target.value)
                      }
                      style={{
                        padding: '4px 6px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px',
                      }}
                      title="Cambiar la clínica principal del paciente"
                    >
                      <option value="">— Sin clínica principal —</option>
                      {clinicas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {(ficha?.clinicasVisitadas || []).length > 0 && (
                    <span
                      style={{
                        backgroundColor: '#f0fdfa',
                        color: '#0f766e',
                        borderRadius: '5px',
                        padding: '2px 6px',
                        fontWeight: 700,
                      }}
                    >
                      Atendido en: {codigosClinicas(ficha?.clinicasVisitadas || [])}
                    </span>
                  )}
                </div>
              </div>

              {/* Datos de contacto: móvil/WhatsApp, fijo, email y permiso de recordatorios */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '12px', marginBottom: '8px', color: '#0f172a' }}>
                  Datos de contacto
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '8px',
                    alignItems: 'end',
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Móvil · WhatsApp
                    <input
                      value={contacto.telefono}
                      onChange={(e) => setContacto((c) => ({ ...c, telefono: e.target.value }))}
                      style={inputStyle}
                      title="Número al que se envían los recordatorios automáticos de cita"
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Teléfono fijo
                    <input
                      value={contacto.telefonoFijo}
                      onChange={(e) => setContacto((c) => ({ ...c, telefonoFijo: e.target.value }))}
                      style={inputStyle}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Email
                    <input
                      value={contacto.email}
                      onChange={(e) => setContacto((c) => ({ ...c, email: e.target.value }))}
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
                    title="Desmárcalo si el paciente no quiere recordatorios por WhatsApp"
                  >
                    <input
                      type="checkbox"
                      checked={contacto.aceptaWhatsapp}
                      onChange={(e) => setContacto((c) => ({ ...c, aceptaWhatsapp: e.target.checked }))}
                    />
                    Acepta recordatorios por WhatsApp
                  </label>
                  <button
                    type="button"
                    onClick={() => void guardarContacto()}
                    disabled={guardandoContacto}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#0e848d',
                      color: '#ffffff',
                      fontWeight: 700,
                      cursor: guardandoContacto ? 'wait' : 'pointer',
                      opacity: guardandoContacto ? 0.6 : 1,
                    }}
                  >
                    {guardandoContacto ? 'Guardando…' : 'Guardar contacto'}
                  </button>
                </div>
              </div>

              {/* Dirección y datos de la ficha (como en el software anterior):
                  dirección completa, seguro médico y observaciones */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '12px', marginBottom: '8px', color: '#0f172a' }}>
                  Dirección y datos de la ficha
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: '8px',
                    alignItems: 'end',
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Dirección
                    <input
                      value={direccionFicha.direccion}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, direccion: e.target.value }))}
                      placeholder="Calle, número, piso"
                      style={inputStyle}
                      title="Se imprime en los consentimientos informados"
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Localidad
                    <input
                      value={direccionFicha.poblacion}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, poblacion: e.target.value }))}
                      placeholder="Población"
                      style={inputStyle}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Provincia
                    <input
                      value={direccionFicha.provincia}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, provincia: e.target.value }))}
                      placeholder="Provincia"
                      style={inputStyle}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Código postal
                    <input
                      value={direccionFicha.codigoPostal}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, codigoPostal: e.target.value }))}
                      placeholder="C.P."
                      style={inputStyle}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#475569' }}>
                    Seguro médico
                    <input
                      value={direccionFicha.seguroMedico}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, seguroMedico: e.target.value }))}
                      placeholder="Compañía / póliza o NO"
                      style={inputStyle}
                      title="Compañía y póliza si el paciente tiene seguro; NO si no tiene"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void guardarDireccionFicha()}
                    disabled={guardandoDireccion}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#0e848d',
                      color: '#ffffff',
                      fontWeight: 700,
                      cursor: guardandoDireccion ? 'wait' : 'pointer',
                      opacity: guardandoDireccion ? 0.6 : 1,
                    }}
                  >
                    {guardandoDireccion ? 'Guardando…' : 'Guardar dirección'}
                  </button>
                  <label
                    style={{
                      gridColumn: '1 / -1',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                      fontSize: '11px',
                      color: '#475569',
                    }}
                  >
                    Observaciones
                    <textarea
                      rows={2}
                      value={direccionFicha.observaciones}
                      onChange={(e) => setDireccionFicha((d) => ({ ...d, observaciones: e.target.value }))}
                      placeholder="Observaciones administrativas de la ficha…"
                      style={{ ...inputStyle, resize: 'vertical' }}
                    />
                  </label>
                </div>
              </div>

              {/* Notas de salud (como en el software anterior): alergias,
                  antecedentes, medicación y reclamaciones */}
              <div
                style={{
                  border: '1px solid #fecaca',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  backgroundColor: '#fef2f2',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '12px', marginBottom: '8px', color: '#7f1d1d' }}>
                  Notas de salud
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '8px',
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#7f1d1d' }}>
                    Alergias
                    <textarea
                      rows={2}
                      value={notasSalud.alergias}
                      onChange={(e) => setNotasSalud((n) => ({ ...n, alergias: e.target.value }))}
                      placeholder="Penicilina, látex…"
                      style={{ ...inputStyle, backgroundColor: '#ffffff', resize: 'vertical' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#7f1d1d' }}>
                    Antecedentes médicos
                    <textarea
                      rows={2}
                      value={notasSalud.antecedentesMed}
                      onChange={(e) => setNotasSalud((n) => ({ ...n, antecedentesMed: e.target.value }))}
                      placeholder="Diabetes, hipertensión, cardiopatía…"
                      style={{ ...inputStyle, backgroundColor: '#ffffff', resize: 'vertical' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#7f1d1d' }}>
                    Medicación
                    <textarea
                      rows={2}
                      value={notasSalud.medicacion}
                      onChange={(e) => setNotasSalud((n) => ({ ...n, medicacion: e.target.value }))}
                      placeholder="Tratamiento habitual…"
                      style={{ ...inputStyle, backgroundColor: '#ffffff', resize: 'vertical' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#7f1d1d' }}>
                    Reclamaciones
                    <textarea
                      rows={2}
                      value={notasSalud.reclamaciones}
                      onChange={(e) => setNotasSalud((n) => ({ ...n, reclamaciones: e.target.value }))}
                      placeholder="Reclamaciones o quejas del paciente…"
                      style={{ ...inputStyle, backgroundColor: '#ffffff', resize: 'vertical' }}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void guardarNotasSaludFicha()}
                  disabled={guardandoNotasSalud}
                  style={{
                    marginTop: '8px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#b91c1c',
                    color: '#ffffff',
                    fontWeight: 700,
                    cursor: guardandoNotasSalud ? 'wait' : 'pointer',
                    opacity: guardandoNotasSalud ? 0.6 : 1,
                  }}
                >
                  {guardandoNotasSalud ? 'Guardando…' : 'Guardar notas de salud'}
                </button>
              </div>

              {/* Últimos tratamientos (panel «Latest Procedures» del software
                  anterior) + Plan de tratamientos con «Imprimir plan» */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#334155',
                    }}
                  >
                    ÚLTIMOS TRATAMIENTOS
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                      {(ficha?.ultimosTratamientos || []).length}
                    </span>
                  </div>
                  {(ficha?.ultimosTratamientos || []).length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Todavía no hay tratamientos realizados: se irán acumulando al completar citas y pasos de los procesos.
                    </div>
                  ) : (
                    (ficha?.ultimosTratamientos || []).map((t, indice) => (
                      <a
                        key={`${t.tipo}-${t.fecha}-${indice}`}
                        href={`#${t.tipo}`}
                        onClick={(e) => e.preventDefault()}
                        style={{
                          fontSize: '12px',
                          color: '#0369a1',
                          textDecoration: 'underline',
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '6px',
                          padding: '5px 8px',
                        }}
                        title={t.profesional || undefined}
                      >
                        {new Date(t.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}{' '}
                        ·{' '}
                        {new Date(t.horaInicio).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                        {' - '}
                        {new Date(t.horaFin).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}{' '}
                        =&gt; {t.nombre}
                        {t.piezaDental ? ` (pieza ${t.piezaDental})` : ''}
                      </a>
                    ))
                  )}
                </div>

                <div
                  style={{
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#14532d' }}>
                      PLAN DE TRATAMIENTOS
                    </div>
                    <button
                      type="button"
                      onClick={imprimirPlan}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #86efac',
                        backgroundColor: '#ffffff',
                        color: '#15803d',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                      title="Abre una ventana con el plan listo para imprimir o guardar en PDF"
                    >
                      🖨 Imprimir Plan
                    </button>
                  </div>
                  {(ficha?.procesos || []).length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#4d7c0f' }}>
                      Sin procesos todavía: créalos desde la sección <strong>Proceso</strong> eligiendo a{' '}
                      {pacienteActual.nombre} y verás aquí su plan con el progreso.
                    </div>
                  ) : (
                    (ficha?.procesos || []).map((proc) => {
                      const realizados = proc.items.filter((i) => i.estado === 'REALIZADO').length;
                      const porcentaje =
                        proc.items.length > 0 ? Math.round((realizados / proc.items.length) * 100) : 0;
                      const colorEstado: Record<string, string> = {
                        ACTIVO: '#15803d',
                        PAUSADO: '#b45309',
                        FINALIZADO: '#0369a1',
                        CANCELADO: '#b91c1c',
                      };
                      return (
                        <div
                          key={proc.id}
                          style={{
                            backgroundColor: '#ffffff',
                            border: '1px solid #dcfce7',
                            borderRadius: '8px',
                            padding: '8px 10px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'baseline',
                              gap: '6px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <strong style={{ fontSize: '12px' }}>{proc.titulo}</strong>
                            <span style={{ fontSize: '10px', color: '#64748b' }}>{proc.codigo}</span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#475569' }}>
                            <span
                              style={{
                                color: colorEstado[proc.estado] || '#475569',
                                fontWeight: 700,
                              }}
                            >
                              {proc.estado}
                            </span>
                            {proc.profesional ? ` · ${proc.profesional}` : ''} · {realizados}/{proc.items.length}{' '}
                            ({porcentaje} %)
                          </div>
                          <div style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${porcentaje}%`, height: '100%', backgroundColor: '#22c55e' }} />
                          </div>
                          {proc.items.map((it) => (
                            <div
                              key={it.id}
                              style={{
                                fontSize: '11px',
                                color: it.estado === 'REALIZADO' ? '#15803d' : '#475569',
                                fontWeight: it.estado === 'REALIZADO' ? 700 : 400,
                              }}
                            >
                              {it.estado === 'REALIZADO' ? '✓' : it.estado === 'EN_CURSO' ? '→' : '·'} {it.nombre}
                              {it.piezaDental ? ` (pieza ${it.piezaDental})` : ''}
                              {it.fechaRealizacion ? ` — ${it.fechaRealizacion}` : ''}
                            </div>
                          ))}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Consentimientos informados: historial + preparar tanda para la tablet */}
              <PestanaConsentimientos
                paciente={{
                  id: pacienteActual.id,
                  nombre: pacienteActual.nombre,
                  apellidos: pacienteActual.apellidos,
                  fechaNacimiento: pacienteActual.fechaNacimiento,
                  direccion: pacienteActual.direccion,
                  poblacion: pacienteActual.poblacion,
                  tutorNombre: pacienteActual.tutorNombre,
                  tutorDni: pacienteActual.tutorDni,
                }}
                clinicaId={clinicaActivaId}
                onAviso={setAviso}
              />
              <OdontogramaFDI
                piezas={piezasActuales}
                registrosGraficos={registrosGraficosActuales}
                estadoActivo={estadoPiezaActiva}
                piezaSeleccionada={piezaTetoque}
                onCambiarEstadoActivo={setEstadoPiezaActiva}
                onClickPieza={handleClickPiezaGrafica}
                onClickCara={handleClickCaraGrafica}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                  gap: '12px',
                }}
              >
                <form
                  onSubmit={handleGuardarTetoque}
                  style={{
                    backgroundColor: '#f0fdfa',
                    border: '1px solid #99f6e4',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#0d9488' }}>
                    PILAR TETOQUE (OCLUSIÓN / SENSIBILIDAD / REVISIÓN)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <input
                      placeholder="Pieza (ej. 16)"
                      value={piezaTetoque}
                      onChange={(e) => setPiezaTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                    <input
                      placeholder="Tratamiento"
                      value={tratamientoTetoque}
                      onChange={(e) => setTratamientoTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                    <select
                      value={tipoTetoque}
                      onChange={(e) =>
                        setTipoTetoque(
                          e.target.value as 'toque_oclusal' | 'sensibilidad' | 'molestia_revision' | 'sin_molestias'
                        )
                      }
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    >
                      <option value="toque_oclusal">Toque / oclusión</option>
                      <option value="sensibilidad">Sensibilidad</option>
                      <option value="molestia_revision">Molestia / revisión</option>
                      <option value="sin_molestias">Sin molestias</option>
                    </select>
                    <input
                      type="date"
                      value={fechaRevTetoque}
                      onChange={(e) => setFechaRevTetoque(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                  </div>
                  <input
                    placeholder="Observaciones de ajuste o revisión"
                    value={obsTetoque}
                    onChange={(e) => setObsTetoque(e.target.value)}
                    style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                  />
                  <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={waTetoque}
                      onChange={(e) => setWaTetoque(e.target.checked)}
                    />
                    Recordatorio automático WhatsApp
                  </label>
                  <button
                    type="submit"
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#0d9488',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Guardar control Tetoque
                  </button>

                  {tetoquesPaciente.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        fontSize: '12px',
                        backgroundColor: '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <strong>{t.tratamientoRef}</strong> {t.piezaRef ? `(P.${t.piezaRef})` : ''} ·{' '}
                        {t.oclusionSensibilidad} · {t.observaciones}
                        {t.revisionProgramadaFecha ? (
                          <span style={{ color: '#0d9488', fontWeight: 700 }}>
                            {' '}· Revisión: {t.revisionProgramadaFecha}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleResueltoTetoque(t.id)}
                        style={{
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid #99f6e4',
                          backgroundColor: t.resuelto ? '#d1fae5' : '#f8fafc',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {t.resuelto ? 'Resuelto' : 'Pendiente'}
                      </button>
                    </div>
                  ))}
                </form>

                <form
                  onSubmit={handleGuardarNota}
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                    NOTAS CLÍNICAS Y EVOLUCIÓN
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px' }}>
                    <input
                      value={sesion?.nombre || 'Profesional'}
                      readOnly
                      title="La nota queda firmada por tu cuenta de acceso"
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', color: '#64748b' }}
                    />
                    <input
                      placeholder="Motivo"
                      value={motivoNota}
                      onChange={(e) => setMotivoNota(e.target.value)}
                      style={{ padding: '7px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Evolución, diagnóstico o procedimiento realizado..."
                    value={textoNota}
                    onChange={(e) => setTextoNota(e.target.value)}
                    style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff' }}
                  />
                  <button
                    type="submit"
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#0e848d',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + Añadir nota clínica
                  </button>

                  {notasPaciente.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        fontSize: '12px',
                        backgroundColor: '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <strong>{n.fecha}</strong> · {n.profesional} ({n.motivo}): {n.evolucion}
                    </div>
                  ))}
                </form>
              </div>
            </>
        </div>
      )}

      {/* Modal de edición de paciente (lápiz ✎ del padrón) */}
      {pacienteEdit && (
        <ModalEditarPaciente
          paciente={pacienteEdit}
          onCerrar={() => setPacienteEditId(null)}
          onGuardado={(mensaje) => {
            setPacienteEditId(null);
            setAviso(mensaje);
            void cargarPacientes();
            if (pacienteEditId) void cargarFicha(pacienteEditId);
          }}
        />
      )}
    </div>
  );
}

export default SeccionPacientesPilar2;
