import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita, TipoTetoque } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Ficha clínica del paciente (Pilar 02): odontograma, notas clínicas y
 * Revisiones Tetoque. La versión anterior tenía las funciones de BD como
 * stubs que devolvían null / fingían éxito; ahora todo se persiste en
 * PostgreSQL y se registra en auditoría.
 */

export type TipoAccionClinica = 'ODONTOGRAMA' | 'TETOQUE' | 'NOTA_CLINICA';

const TIPO_TETOQUE_A_UI: Record<TipoTetoque, string> = {
  AJUSTE_OCLUSION: 'toque_oclusal',
  SENSIBILIDAD_POST: 'sensibilidad',
  MOLESTIA_LEVE: 'molestia_revision',
  CONTROL_PROTESIS: 'control_protesis',
  REVISION_CIRUGIA: 'revision_cirugia',
  SIN_MOLESTIAS: 'sin_molestias',
};

const TIPO_UI_A_TETOQUE: Record<string, TipoTetoque> = {
  toque_oclusal: 'AJUSTE_OCLUSION',
  sensibilidad: 'SENSIBILIDAD_POST',
  molestia_revision: 'MOLESTIA_LEVE',
  control_protesis: 'CONTROL_PROTESIS',
  revision_cirugia: 'REVISION_CIRUGIA',
  sin_molestias: 'SIN_MOLESTIAS',
};

interface RegistroPiezaGrafico {
  estadoGeneral: string;
  caras: Record<string, string>;
}

function recortar(valor: unknown, max = 2000): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

/** Reconstruye {piezas, graficos} (contrato del OdontogramaFDI) desde el histórico append-only. */
function derivarOdontograma(
  registros: {
    piezaDental: number;
    caraDental: string;
    estadoHallazgo: string;
    registradoAt: Date;
  }[]
): { piezas: Record<string, string>; graficos: Record<string, RegistroPiezaGrafico> } {
  const piezas: Record<string, string> = {};
  const graficos: Record<string, RegistroPiezaGrafico> = {};

  // Los registros llegan ordenados asc: el último manda.
  for (const r of registros) {
    const pieza = String(r.piezaDental);
    if (r.caraDental === 'PIEZA_COMPLETA') {
      piezas[pieza] = r.estadoHallazgo === 'sano' ? 'sano' : r.estadoHallazgo;
    } else {
      const actual = graficos[pieza] || { estadoGeneral: piezas[pieza] || 'sano', caras: {} };
      const caras = { ...actual.caras };
      if (r.estadoHallazgo === 'sano') {
        delete caras[r.caraDental];
      } else {
        caras[r.caraDental] = r.estadoHallazgo;
      }
      graficos[pieza] = { estadoGeneral: actual.estadoGeneral, caras };
    }
  }

  for (const [pieza, grafico] of Object.entries(graficos)) {
    const caras = Object.values(grafico.caras);
    if (caras.length > 0) {
      graficos[pieza] = {
        ...grafico,
        estadoGeneral: caras.includes('caries') ? 'caries' : 'obturacion',
      };
      piezas[pieza] = graficos[pieza].estadoGeneral;
    } else if (piezas[pieza] === 'caries' || piezas[pieza] === 'obturacion') {
      // Sin caras marcadas, caries/obturación a nivel de cara desaparecen.
      const base = 'sano';
      graficos[pieza] = { estadoGeneral: base, caras: {} };
      piezas[pieza] = base;
    }
  }

  for (const pieza of Object.keys(piezas)) {
    if (!graficos[pieza]) {
      graficos[pieza] = { estadoGeneral: piezas[pieza], caras: {} };
    }
  }

  return { piezas, graficos };
}

async function cargarFicha(pacienteId: string) {
  const paciente = await prisma.paciente.findUnique({
    where: { id: pacienteId },
    include: {
      consentimientos: { select: { firmado: true } },
      registrosOdonto: {
        orderBy: { registradoAt: 'asc' },
        select: { piezaDental: true, caraDental: true, estadoHallazgo: true, registradoAt: true },
      },
      notasClinicas: {
        orderBy: { fechaRegistro: 'desc' },
        include: { autor: { select: { nombre: true, apellidos: true } } },
      },
      revisionesTetoque: {
        orderBy: { fechaRegistro: 'desc' },
        include: { citaControl: { select: { fechaHoraInicio: true } } },
      },
      citas: {
        select: { clinicaId: true },
        distinct: ['clinicaId'],
      },
      procesos: {
        orderBy: [{ estado: 'asc' }, { createdAt: 'desc' }],
        include: {
          profesional: { select: { nombre: true, apellidos: true } },
          items: { orderBy: { orden: 'asc' } },
        },
      },
    },
  });

  if (!paciente) return null;

  const odontograma = derivarOdontograma(paciente.registrosOdonto);

  // «Últimos tratamientos» (panel Latest Procedures del software anterior):
  // citas COMPLETADA del paciente con su horario y médico, más los pasos de
  // proceso marcados REALIZADO con su fecha real. Orden: lo más reciente arriba.
  const [citasRealizadas, itemsRealizados] = await Promise.all([
    prisma.cita.findMany({
      where: { pacienteId, estado: EstadoCita.COMPLETADA },
      orderBy: { fechaHoraInicio: 'desc' },
      take: 20,
      select: {
        fechaHoraInicio: true,
        duracionMinutos: true,
        motivo: true,
        doctor: { select: { nombre: true, apellidos: true } },
      },
    }),
    prisma.itemProceso.findMany({
      where: { estado: 'REALIZADO', proceso: { pacienteId } },
      orderBy: { fechaRealizacion: 'desc' },
      take: 20,
      select: {
        prestacionNombre: true,
        piezaDental: true,
        fechaRealizacion: true,
        proceso: { select: { codigo: true, titulo: true } },
      },
    }),
  ]);

  const ultimosTratamientos = [
    ...citasRealizadas.map((c) => ({
      tipo: 'cita' as const,
      fecha: c.fechaHoraInicio.toISOString(),
      horaInicio: c.fechaHoraInicio.toISOString(),
      horaFin: new Date(c.fechaHoraInicio.getTime() + c.duracionMinutos * 60000).toISOString(),
      nombre: c.motivo,
      profesional: c.doctor ? `${c.doctor.nombre} ${c.doctor.apellidos}`.trim() : null,
    })),
    ...itemsRealizados
      .filter((i) => i.fechaRealizacion)
      .map((i) => ({
        tipo: 'proceso' as const,
        fecha: i.fechaRealizacion!.toISOString(),
        horaInicio: i.fechaRealizacion!.toISOString(),
        horaFin: i.fechaRealizacion!.toISOString(),
        nombre: i.prestacionNombre,
        profesional: i.proceso.titulo,
        piezaDental: i.piezaDental,
      })),
  ]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, 25);

  return {
    id: paciente.id,
    clinicaId: paciente.clinicaId, // clínica principal
    clinicaPrincipalId: paciente.clinicaId,
    clinicasVisitadas: Array.from(
      new Set(paciente.citas.map((c) => c.clinicaId).filter((id): id is string => !!id))
    ),
    numHistoria: paciente.numHistoria,
    nombre: paciente.nombre,
    apellidos: paciente.apellidos,
    dniNie: paciente.dniNie,
    telefonoMovil: paciente.telefonoMovil,
    email: paciente.email,
    alergias: paciente.alergias,
    antecedentesMed: paciente.antecedentesMed,
    medicacion: paciente.medicacion,
    direccion: paciente.direccion,
    poblacion: paciente.poblacion,
    provincia: paciente.provincia,
    codigoPostal: paciente.codigoPostal,
    seguroMedico: paciente.seguroMedico,
    observaciones: paciente.observaciones,
    reclamaciones: paciente.reclamaciones,
    aceptaWhatsapp: paciente.aceptaWhatsapp,
    consentimientoFirmado: paciente.consentimientos.some((c) => c.firmado),
    odontograma,
    ultimosTratamientos,
    procesos: paciente.procesos.map((proc) => ({
      id: proc.id,
      codigo: proc.codigo,
      titulo: proc.titulo,
      estado: proc.estado,
      profesional: proc.profesional
        ? `${proc.profesional.nombre} ${proc.profesional.apellidos}`.trim()
        : null,
      createdAt: proc.createdAt.toISOString().slice(0, 10),
      items: proc.items.map((it) => ({
        id: it.id,
        nombre: it.prestacionNombre,
        codigo: it.prestacionCodigo,
        piezaDental: it.piezaDental,
        estado: it.estado,
        precio: Number(it.precioUnitario),
        fechaRealizacion: it.fechaRealizacion ? it.fechaRealizacion.toISOString().slice(0, 10) : null,
      })),
    })),
    notasClinicas: paciente.notasClinicas.map((n) => ({
      id: n.id,
      fecha: n.fechaRegistro.toISOString().slice(0, 10),
      profesional: n.autor ? `${n.autor.nombre} ${n.autor.apellidos}`.trim() : 'Profesional',
      motivo: n.titulo,
      evolucion: n.evolucion,
    })),
    revisionesTetoque: paciente.revisionesTetoque.map((t) => ({
      id: t.id,
      fechaRegistro: t.fechaRegistro.toISOString().slice(0, 10),
      piezaRef: t.piezaDental !== null ? String(t.piezaDental) : undefined,
      tratamientoRef: t.ajusteRealizado || 'Revisión',
      oclusionSensibilidad: TIPO_TETOQUE_A_UI[t.tipo] || 'toque_oclusal',
      observaciones: t.descripcionSintoma,
      revisionProgramadaFecha: t.citaControl
        ? t.citaControl.fechaHoraInicio.toISOString().slice(0, 10)
        : undefined,
      recordatorioWhatsappProgramado: t.requiereSeguimientoWa,
      resuelto: t.resuelto,
    })),
  };
}

/**
 * Regla multiclínica: un profesional puede abrir la ficha de un paciente si la
 * clínica PRINCIPAL del paciente es una de las suyas, o si el paciente ha sido
 * atendido (cita) en alguna de sus clínicas. El gestor accede a todo.
 */
async function tieneAccesoAClinicaPaciente(
  rol: 'GESTOR' | 'PROFESIONAL',
  clinicasPermitidas: string[],
  pacienteId: string,
  clinicaPrincipal: string | null
): Promise<boolean> {
  if (rol === 'GESTOR') return true;
  if (clinicasPermitidas.length === 0) return false;
  if (clinicaPrincipal && clinicasPermitidas.includes(clinicaPrincipal)) return true;
  const atendidoEnMisClinicas = await prisma.cita.findFirst({
    where: { pacienteId, clinicaId: { in: clinicasPermitidas } },
    select: { id: true },
  });
  return !!atendidoEnMisClinicas;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await context.params;
    const pacienteId = String(id || '').trim();
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Identificador de paciente no válido.' },
        { status: 400 }
      );
    }

    const ficha = await cargarFicha(pacienteId);
    if (!ficha) {
      return NextResponse.json(
        { ok: false, error: 'Paciente no encontrado.' },
        { status: 404 }
      );
    }

    if (!(await tieneAccesoAClinicaPaciente(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      pacienteId,
      ficha.clinicaId
    ))) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Acceso denegado: este paciente no pertenece a tus clínicas ni ha sido atendido en ellas.',
        },
        { status: 403 }
      );
    }

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'FICHA_CONSULTADA',
      entidad: 'Paciente',
      entidadId: pacienteId,
      detalle: `Ficha de ${ficha.nombre} ${ficha.apellidos} consultada.`,
    });

    return NextResponse.json({
      ok: true,
      clinicaId: ficha.clinicaId,
      ficha,
    });
  } catch (error) {
    console.error('GET /api/pacientes/[id]/clinica error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al cargar la ficha del paciente.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await context.params;
    const pacienteId = String(id || '').trim();
    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Identificador de paciente no válido.' },
        { status: 400 }
      );
    }

    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, clinicaId: true, nombre: true, apellidos: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'Paciente no encontrado.' },
        { status: 404 }
      );
    }
    if (!(await tieneAccesoAClinicaPaciente(
      auth.sesion.rol,
      auth.sesion.clinicasPermitidas,
      paciente.id,
      paciente.clinicaId
    ))) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Acceso denegado: este paciente no pertenece a tus clínicas ni ha sido atendido en ellas.',
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const tipoAccion = recortar(body.tipoAccion, 40);

    if (tipoAccion === 'ODONTOGRAMA') {
      const piezaDental = Number(body.piezaDental);
      const caraDental = recortar(body.caraDental, 20).toUpperCase();
      const estadoHallazgo = recortar(body.estadoHallazgo, 30);

      if (!Number.isInteger(piezaDental) || piezaDental <= 0) {
        return NextResponse.json(
          { ok: false, error: 'La pieza dental debe ser un número entero válido.' },
          { status: 400 }
        );
      }
      if (!caraDental || !estadoHallazgo) {
        return NextResponse.json(
          { ok: false, error: 'Indica la cara dental y el estado o hallazgo.' },
          { status: 400 }
        );
      }

      const registro = await prisma.registroOdontograma.create({
        data: {
          pacienteId,
          piezaDental,
          caraDental,
          estadoHallazgo,
          notas: recortar(body.notas) || null,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'ODONTOGRAMA_REGISTRADO',
        entidad: 'Paciente',
        entidadId: pacienteId,
        detalle: `Pieza ${piezaDental} (${caraDental}) → ${estadoHallazgo}.`,
      });

      return NextResponse.json({
        ok: true,
        clinicaId: paciente.clinicaId,
        tipoAccion,
        registroId: registro.id,
      });
    }

    if (tipoAccion === 'TETOQUE') {
      const tipoUi = recortar(body.tipo, 40);
      const descripcionSintoma = recortar(body.descripcionSintoma);
      const tipoTetoque = TIPO_UI_A_TETOQUE[tipoUi] ?? (Object.values(TipoTetoque).includes(tipoUi as TipoTetoque) ? (tipoUi as TipoTetoque) : null);

      if (!tipoTetoque || !descripcionSintoma) {
        return NextResponse.json(
          { ok: false, error: 'Indica el tipo de revisión Tetoque y el síntoma o motivo.' },
          { status: 400 }
        );
      }

      const piezaNum =
        body.piezaDental === null || body.piezaDental === undefined || body.piezaDental === ''
          ? null
          : Number(body.piezaDental);
      if (piezaNum !== null && (!Number.isInteger(piezaNum) || piezaNum <= 0)) {
        return NextResponse.json(
          { ok: false, error: 'La pieza dental de Tetoque no es válida.' },
          { status: 400 }
        );
      }

      const fechaControlRaw = recortar(body.fechaCitaControl, 30);
      let citaControlId: string | null = null;
      if (fechaControlRaw) {
        const fechaControl = new Date(`${fechaControlRaw}T10:00:00`);
        if (!Number.isNaN(fechaControl.getTime())) {
          const citaControl = await prisma.cita.create({
            data: {
              pacienteId,
              doctorId: auth.sesion.usuarioId,
              clinicaId: paciente.clinicaId,
              fechaHoraInicio: fechaControl,
              duracionMinutos: 30,
              motivo: `Revisión Tetoque (${recortar(body.ajusteRealizado, 80) || 'control'})`,
              estado: EstadoCita.PROGRAMADA,
              esRevisionTetoque: true,
            },
            select: { id: true },
          });
          citaControlId = citaControl.id;
        }
      }

      const revision = await prisma.revisionTetoque.create({
        data: {
          pacienteId,
          doctorId: auth.sesion.usuarioId,
          citaControlId,
          tipo: tipoTetoque,
          piezaDental: piezaNum,
          descripcionSintoma,
          ajusteRealizado: recortar(body.ajusteRealizado) || null,
          requiereSeguimientoWa: body.requiereSeguimientoWa !== false,
          resuelto: false,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'TETOQUE_REGISTRADO',
        entidad: 'Paciente',
        entidadId: pacienteId,
        detalle: `Control Tetoque (${tipoUi}) registrado${citaControlId ? ' con cita de revisión.' : '.'}`,
      });

      return NextResponse.json({
        ok: true,
        clinicaId: paciente.clinicaId,
        tipoAccion,
        registroId: revision.id,
        citaControlId,
      });
    }

    if (tipoAccion === 'NOTA_CLINICA') {
      const titulo = recortar(body.titulo, 160);
      const evolucion = recortar(body.evolucion);
      if (!titulo || !evolucion) {
        return NextResponse.json(
          { ok: false, error: 'Indica el título y el detalle de la nota clínica.' },
          { status: 400 }
        );
      }

      const nota = await prisma.notaClinica.create({
        data: {
          pacienteId,
          autorId: auth.sesion.usuarioId,
          titulo,
          evolucion,
        },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'NOTA_CLINICA',
        entidad: 'Paciente',
        entidadId: pacienteId,
        detalle: `Nota clínica «${titulo}» registrada.`,
      });

      return NextResponse.json({
        ok: true,
        clinicaId: paciente.clinicaId,
        tipoAccion,
        registroId: nota.id,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'Tipo de acción clínica no permitido.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('POST /api/pacientes/[id]/clinica error:', error);
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar la actuación clínica.' },
      { status: 500 }
    );
  }
}

/**
 * PATCH con dos acciones:
 *  - { clinicaPrincipalId } → cambia la clínica PRINCIPAL del paciente
 *    (el paciente sigue pudiendo ser atendido en cualquier clínica).
 *  - { tetoqueId } → marca una revisión Tetoque como resuelta / pendiente.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await context.params;
    const pacienteId = String(id || '').trim();
    const body = (await req.json()) as Record<string, unknown>;

    if (!pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'Identificador de paciente no válido.' },
        { status: 400 }
      );
    }

    // ---- Acción: cambiar clínica principal ----
    if (body.clinicaPrincipalId !== undefined) {
      const nuevaPrincipalRaw = recortar(body.clinicaPrincipalId, 60);
      const paciente = await prisma.paciente.findUnique({
        where: { id: pacienteId },
        select: { id: true, clinicaId: true, nombre: true, apellidos: true },
      });
      if (!paciente) {
        return NextResponse.json(
          { ok: false, error: 'Paciente no encontrado.' },
          { status: 404 }
        );
      }

      // Vaciar la clínica principal solo lo hace un gestor.
      if (!nuevaPrincipalRaw && auth.sesion.rol !== 'GESTOR') {
        return NextResponse.json(
          { ok: false, error: 'Solo un gestor puede dejar la clínica principal vacía.' },
          { status: 403 }
        );
      }

      if (nuevaPrincipalRaw) {
        const clinica = await prisma.clinica.findUnique({
          where: { id: nuevaPrincipalRaw },
          select: { id: true, nombre: true, activa: true },
        });
        if (!clinica || !clinica.activa) {
          return NextResponse.json(
            { ok: false, error: 'La clínica indicada no existe o no está activa.' },
            { status: 400 }
          );
        }
        if (
          auth.sesion.rol !== 'GESTOR' &&
          !auth.sesion.clinicasPermitidas.includes(nuevaPrincipalRaw)
        ) {
          return NextResponse.json(
            { ok: false, error: 'No tienes permisos sobre la clínica indicada.' },
            { status: 403 }
          );
        }
      }

      await prisma.paciente.update({
        where: { id: pacienteId },
        data: { clinicaId: nuevaPrincipalRaw || null },
      });

      await registrarEventoAuditoria(prisma, {
        usuarioId: auth.sesion.usuarioId,
        accion: 'PACIENTE_CLINICA_PRINCIPAL',
        entidad: 'Paciente',
        entidadId: pacienteId,
        detalle: `Clínica principal de ${paciente.nombre} ${paciente.apellidos}: ${
          paciente.clinicaId || '—'
        } → ${nuevaPrincipalRaw || 'sin clínica'}.`,
      });

      return NextResponse.json({
        ok: true,
        clinicaPrincipalId: nuevaPrincipalRaw || null,
      });
    }

    // ---- Acción: resolver revisión Tetoque ----
    const tetoqueId = recortar(body.tetoqueId, 60);
    if (!tetoqueId) {
      return NextResponse.json(
        { ok: false, error: 'Indica la revisión Tetoque o la nueva clínica principal.' },
        { status: 400 }
      );
    }

    const revision = await prisma.revisionTetoque.findUnique({
      where: { id: tetoqueId },
      select: { id: true, pacienteId: true, resuelto: true },
    });
    if (!revision || revision.pacienteId !== pacienteId) {
      return NextResponse.json(
        { ok: false, error: 'La revisión Tetoque indicada no existe para ese paciente.' },
        { status: 404 }
      );
    }

    const nuevoResuelto = typeof body.resuelto === 'boolean' ? body.resuelto : !revision.resuelto;

    await prisma.revisionTetoque.update({
      where: { id: tetoqueId },
      data: { resuelto: nuevoResuelto },
    });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'TETOQUE_RESUELTO',
      entidad: 'RevisionTetoque',
      entidadId: tetoqueId,
      detalle: nuevoResuelto ? 'Marcada como resuelta.' : 'Vuelta a pendiente.',
    });

    return NextResponse.json({ ok: true, resuelto: nuevoResuelto });
  } catch (error) {
    console.error('PATCH /api/pacientes/[id]/clinica error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar la revisión Tetoque.' },
      { status: 500 }
    );
  }
}
