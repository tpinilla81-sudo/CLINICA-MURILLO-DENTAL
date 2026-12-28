import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';

/**
 * Edición de los DATOS del paciente (Pilar 02 + consentimientos):
 * - PATCH  { nombre?, apellidos?, dni?, fechaNacimiento?, telefono?,
 *            telefonoFijo?, email?, aceptaWhatsapp?, alergias?,
 *            medicacion?, direccion?, poblacion?, provincia?,
 *            codigoPostal?, seguroMedico?, observaciones?,
 *            reclamaciones?, tutorNombre?, tutorDni? }
 *   Cualquier usuario con acceso a la sección pacientes (y a la clínica del
 *   paciente) puede corregir datos mal introducidos. En los campos
 *   opcionales, cadena vacía = limpiar el valor. Auditoría: PACIENTE_EDITADO
 *   si cambia identidad/datos clínicos, PACIENTE_CONTACTO si solo contacto.
 *
 * - DELETE (solo GESTOR): elimina un paciente SIN historial real (sin
 *   cobros, presupuestos ni notas clínicas y sin citas COMPLETADA/EN
 *   GABINETE/EN_SALA_ESPERA). Pensado para dar de alta por error o pruebas:
 *   a un paciente con historial no se le puede borrar la pista RGPD.
 *   Sus citas canceladas/no presentado se borran en cascada.
 */

function recortar(valor: unknown, max = 120): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { seccionRequerida: 'pacientes' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;

    const paciente = await prisma.paciente.findUnique({
      where: { id },
      select: { id: true, nombre: true, apellidos: true, clinicaId: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente indicado no existe.' },
        { status: 404 }
      );
    }

    // Un profesional sin permiso en la clínica principal del paciente solo
    // puede tocar el contacto si el paciente fue atendido en una de sus
    // clínicas (misma regla multiclínica que la ficha clínica).
    if (auth.sesion.rol !== 'GESTOR' && auth.sesion.clinicasPermitidas.length > 0) {
      const atendido = await prisma.cita.findFirst({
        where: {
          pacienteId: id,
          clinicaId: { in: auth.sesion.clinicasPermitidas },
        },
        select: { id: true },
      });
      const principalOk = auth.sesion.clinicasPermitidas.includes(paciente.clinicaId || '');
      if (!atendido && !principalOk) {
        return NextResponse.json(
          { ok: false, error: 'No tienes permisos para editar a este paciente.' },
          { status: 403 }
        );
      }
    }

    const datos: {
      nombre?: string;
      apellidos?: string;
      dniNie?: string | null;
      telefonoMovil?: string;
      telefonoFijo?: string | null;
      email?: string | null;
      aceptaWhatsapp?: boolean;
      fechaNacimiento?: Date | null;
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
      tutorNombre?: string | null;
      tutorDni?: string | null;
    } = {};

    if ('nombre' in body) {
      const valor = recortar(body.nombre, 80);
      if (!valor) {
        return NextResponse.json(
          { ok: false, error: 'El nombre no puede quedar vacío.' },
          { status: 400 }
        );
      }
      datos.nombre = valor;
    }
    if ('apellidos' in body) {
      const valor = recortar(body.apellidos, 120);
      if (!valor) {
        return NextResponse.json(
          { ok: false, error: 'Los apellidos no pueden quedar vacíos.' },
          { status: 400 }
        );
      }
      datos.apellidos = valor;
    }
    if ('dni' in body) {
      // DNI/NIE opcional: cadena vacía lo limpia.
      datos.dniNie = recortar(body.dni, 24).toUpperCase() || null;
    }
    if ('fechaNacimiento' in body) {
      const bruto = typeof body.fechaNacimiento === 'string' ? body.fechaNacimiento.trim() : '';
      if (!bruto) {
        datos.fechaNacimiento = null;
      } else {
        const fecha = new Date(bruto);
        if (Number.isNaN(fecha.getTime())) {
          return NextResponse.json(
            { ok: false, error: 'La fecha de nacimiento no es válida.' },
            { status: 400 }
          );
        }
        datos.fechaNacimiento = fecha;
      }
    }
    if ('telefono' in body) {
      const movil = recortar(body.telefono);
      if (!movil) {
        return NextResponse.json(
          { ok: false, error: 'El móvil/WhatsApp no puede quedar vacío.' },
          { status: 400 }
        );
      }
      datos.telefonoMovil = movil;
    }
    if ('telefonoFijo' in body) {
      datos.telefonoFijo = recortar(body.telefonoFijo) || null;
    }
    if ('email' in body) {
      datos.email = recortar(body.email).toLowerCase() || null;
    }
    if (typeof body.aceptaWhatsapp === 'boolean') {
      datos.aceptaWhatsapp = body.aceptaWhatsapp;
    }
    // Datos clínicos relevantes para la seguridad del paciente.
    if ('alergias' in body) {
      datos.alergias = recortar(body.alergias, 300) || null;
    }
    if ('medicacion' in body) {
      datos.medicacion = recortar(body.medicacion, 300) || null;
    }
    if ('antecedentesMed' in body) {
      datos.antecedentesMed = recortar(body.antecedentesMed, 1000) || null;
    }
    // Datos que se imprimen en los consentimientos informados (dirección,
    // población y tutor/representante legal). Cadena vacía = limpiar.
    for (const campo of ['direccion', 'poblacion', 'provincia', 'tutorNombre', 'tutorDni'] as const) {
      if (campo in body) {
        datos[campo] = recortar(body[campo], campo === 'direccion' ? 200 : 120) || null;
      }
    }
    // Ficha del software anterior: código postal, seguro médico,
    // observaciones administrativas y reclamaciones (notas de salud).
    if ('codigoPostal' in body) {
      datos.codigoPostal = recortar(body.codigoPostal, 12) || null;
    }
    if ('seguroMedico' in body) {
      datos.seguroMedico = recortar(body.seguroMedico, 160) || null;
    }
    if ('observaciones' in body) {
      datos.observaciones = recortar(body.observaciones, 1000) || null;
    }
    if ('reclamaciones' in body) {
      datos.reclamaciones = recortar(body.reclamaciones, 2000) || null;
    }

    if (Object.keys(datos).length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Nada que actualizar.' },
        { status: 400 }
      );
    }

    const esEdicionDatos =
      datos.nombre !== undefined ||
      datos.apellidos !== undefined ||
      datos.dniNie !== undefined ||
      datos.fechaNacimiento !== undefined ||
      datos.alergias !== undefined ||
      datos.medicacion !== undefined ||
      datos.antecedentesMed !== undefined;

    const actualizado = await prisma.paciente.update({
      where: { id },
      data: datos,
    });

    const cambios: string[] = [];
    if (datos.nombre) cambios.push(`nombre → ${datos.nombre}`);
    if (datos.apellidos) cambios.push(`apellidos → ${datos.apellidos}`);
    if (datos.dniNie !== undefined) cambios.push(`DNI → ${datos.dniNie || 'vacío'}`);
    if (datos.fechaNacimiento !== undefined)
      cambios.push(`nacimiento → ${datos.fechaNacimiento ? datos.fechaNacimiento.toISOString().slice(0, 10) : 'vacía'}`);
    if (datos.alergias !== undefined) cambios.push(`alergias → ${datos.alergias || 'ninguna'}`);
    if (datos.medicacion !== undefined) cambios.push(`medicación → ${datos.medicacion || 'ninguna'}`);
    if (datos.antecedentesMed !== undefined) cambios.push('antecedentes');
    if (datos.telefonoMovil) cambios.push(`móvil ${datos.telefonoMovil}`);
    if (datos.telefonoFijo !== undefined) cambios.push(`fijo ${datos.telefonoFijo || 'vacío'}`);
    if (datos.email !== undefined) cambios.push(`email ${datos.email || 'vacío'}`);
    if (datos.aceptaWhatsapp !== undefined)
      cambios.push(`WhatsApp ${datos.aceptaWhatsapp ? 'sí' : 'no'}`);
    if (datos.direccion !== undefined) cambios.push(`dirección ${datos.direccion || 'vacía'}`);
    if (datos.poblacion !== undefined) cambios.push(`población ${datos.poblacion || 'vacía'}`);
    if (datos.provincia !== undefined) cambios.push(`provincia ${datos.provincia || 'vacía'}`);
    if (datos.codigoPostal !== undefined) cambios.push(`CP ${datos.codigoPostal || 'vacío'}`);
    if (datos.seguroMedico !== undefined) cambios.push(`seguro ${datos.seguroMedico || 'sin seguro'}`);
    if (datos.observaciones !== undefined) cambios.push('observaciones');
    if (datos.reclamaciones !== undefined) cambios.push('reclamaciones');
    if (datos.tutorNombre !== undefined) cambios.push(`tutor ${datos.tutorNombre || 'vacío'}`);
    if (datos.tutorDni !== undefined) cambios.push(`DNI tutor ${datos.tutorDni || 'vacío'}`);

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: esEdicionDatos ? 'PACIENTE_EDITADO' : 'PACIENTE_CONTACTO',
      entidad: 'Paciente',
      entidadId: id,
      detalle: `${esEdicionDatos ? 'Datos' : 'Contacto'} de ${actualizado.nombre} ${actualizado.apellidos} actualizados: ${cambios.join(' · ')}.`,
    });

    return NextResponse.json({
      ok: true,
      paciente: {
        id: actualizado.id,
        nombre: actualizado.nombre,
        apellidos: actualizado.apellidos,
        telefono: actualizado.telefonoMovil,
        telefonoFijo: actualizado.telefonoFijo || undefined,
        email: actualizado.email || undefined,
        aceptaWhatsapp: actualizado.aceptaWhatsapp,
      },
    });
  } catch (error) {
    console.error('PATCH /api/pacientes/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al actualizar los datos del paciente.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  if (!auth.ok) return auth.respuesta;

  try {
    const { id } = await params;

    const paciente = await prisma.paciente.findUnique({
      where: { id },
      select: { nombre: true, apellidos: true, numHistoria: true },
    });
    if (!paciente) {
      return NextResponse.json(
        { ok: false, error: 'El paciente indicado no existe.' },
        { status: 404 }
      );
    }

    const [cobros, presupuestos, notas] = await Promise.all([
      prisma.cobro.count({ where: { pacienteId: id } }),
      prisma.presupuesto.count({ where: { pacienteId: id } }),
      prisma.notaClinica.count({ where: { pacienteId: id } }),
    ]);
    const citasVivas = await prisma.cita.count({
      where: {
        pacienteId: id,
        estado: {
          in: [EstadoCita.COMPLETADA, EstadoCita.EN_GABINETE, EstadoCita.EN_SALA_ESPERA],
        },
      },
    });

    if (cobros > 0 || presupuestos > 0 || notas > 0 || citasVivas > 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'El paciente ya tiene historial (citas completadas, cobros, presupuestos o notas clínicas) y no se puede eliminar.',
        },
        { status: 409 }
      );
    }

    await prisma.paciente.delete({ where: { id } });

    await registrarEventoAuditoria(prisma, {
      usuarioId: auth.sesion.usuarioId,
      accion: 'PACIENTE_ELIMINADO',
      entidad: 'Paciente',
      entidadId: id,
      detalle: `Paciente ${paciente.nombre} ${paciente.apellidos} (${paciente.numHistoria || 'sin historia'}) eliminado del padrón (sin historial real).`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/pacientes/[id] error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al eliminar el paciente.' },
      { status: 500 }
    );
  }
}
