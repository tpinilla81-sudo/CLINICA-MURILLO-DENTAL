import { NextRequest, NextResponse } from 'next/server';
import { EstadoCita, EstadoRecordatorio } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { autorizarPeticionApi } from '@/lib/autorizacionApi';
import { registrarEventoAuditoria } from '@/lib/auditoria';
import {
  estaWhatsappPausadoPorCierre,
  construirEnlaceWaMe,
  normalizarTelefonoWa,
  plantillaRecordatorioCita,
  type CierreRango,
} from '@/lib/reglasNegocio';

/**
 * RECORDATORIOS AUTOMÁTICOS DE CITA POR WHATSAPP (Pilar 01).
 *
 * Vercel Cron lo invoca cada día (vercel.json) con la cabecera
 * `Authorization: Bearer $CRON_SECRET`; también admite `?clave=…` y, como
 * alternativa, la sesión de un gestor (para lanzarlo a mano).
 *
 * Qué hace:
 *  1. Mira las citas vivas (PROGRAMADA / CONFIRMADA_WHATSAPP) que empiezan en
 *     las próximas 48 horas.
 *  2. Aplica la regla 3 (aceptaWhatsapp del paciente y pausaWhatsapp de los
 *     cierres de empresa) y crea el RecordatorioWhatsApp que falte (tipo
 *     RECORDATORIO_24H, como al crear una cita).
 *  3. Envía los recordatorios ya vencidos (programadoPara <= ahora):
 *     - Con credenciales de la API oficial (WHATSAPP_TOKEN +
 *       WHATSAPP_PHONE_NUMBER_ID en el entorno) los envía de verdad por
 *       WhatsApp Cloud API y los marca ENVIADO.
 *     - Sin credenciales los deja PENDIENTE y devuelve su enlace wa.me para
 *       que recepción los mande con UN CLIC desde la respuesta.
 *  4. Audita un resumen por ejecución (RECORDATORIO_CRON) y cada envío.
 *
 * Ejecutarlo más de una vez al día es seguro: los ENVIADO no se repiten.
 */

const VENTANA_HORAS = 48;

function fechaLegible(d: Date): string {
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  });
}

/** ¿La petición viene del cron de Vercel (o lleva la clave) o es un gestor? */
async function autorizarCron(req: NextRequest): Promise<boolean> {
  const secreto = process.env.CRON_SECRET || '';
  const bearer = req.headers.get('authorization') || '';
  const claveQuery = req.nextUrl.searchParams.get('clave') || '';
  if (secreto && (bearer === `Bearer ${secreto}` || claveQuery === secreto)) {
    return true;
  }
  const auth = await autorizarPeticionApi(req, { rolRequerido: 'GESTOR' });
  return auth.ok;
}

async function enviarPorMeta(
  telefonoWa: string,
  mensaje: string
): Promise<{ enviado: boolean; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  if (!token || !phoneId) return { enviado: false, error: 'sin credenciales' };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: telefonoWa,
        type: 'text',
        text: { body: mensaje },
      }),
    });
    if (!res.ok) {
      const detalle = (await res.text()).slice(0, 300);
      return { enviado: false, error: `Meta ${res.status}: ${detalle}` };
    }
    return { enviado: true };
  } catch (error) {
    return { enviado: false, error: (error as Error).message.slice(0, 300) };
  }
}

export async function GET(req: NextRequest) {
  if (!(await autorizarCron(req))) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 });
  }

  try {
    const ahora = new Date();
    const hasta = new Date(ahora.getTime() + VENTANA_HORAS * 60 * 60 * 1000);
    const usandoApiOficial = Boolean(
      process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );

    const cierresRaw = await prisma.cierreEmpresa.findMany({
      where: { fechaFin: { gte: new Date(ahora.getTime() - 90 * 24 * 60 * 60 * 1000) } },
    });
    const cierres: CierreRango[] = cierresRaw.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      fechaInicio: c.fechaInicio,
      fechaFin: c.fechaFin,
      bloqueaAgenda: c.bloqueaAgenda,
      pausaWhatsapp: c.pausaWhatsapp,
      clinicaId: c.clinicaId,
    }));

    // 1. Citas vivas de las próximas 48 horas
    const citas = await prisma.cita.findMany({
      where: {
        fechaHoraInicio: { gte: ahora, lte: hasta },
        estado: { in: [EstadoCita.PROGRAMADA, EstadoCita.CONFIRMADA_WHATSAPP] },
      },
      include: {
        paciente: { select: { nombre: true, telefonoMovil: true, aceptaWhatsapp: true } },
        clinica: { select: { nombre: true } },
        recordatoriosWa: true,
      },
      orderBy: { fechaHoraInicio: 'asc' },
      take: 300,
    });

    const omitidos: { paciente: string; fechaCita: string; motivo: string }[] = [];
    const paraProcesar: {
      citaId: string;
      recordatorioId: string;
      telefono: string;
      mensaje: string;
      paciente: string;
      fechaCita: Date;
    }[] = [];

    // 2. Crear el recordatorio que falte (regla 3) y recoger los vencidos
    for (const cita of citas) {
      const yaExiste = cita.recordatoriosWa.length > 0;
      const omitidoPorPausa = estaWhatsappPausadoPorCierre(
        cierres,
        cita.fechaHoraInicio,
        cita.clinicaId
      );
      if (!cita.paciente.aceptaWhatsapp || omitidoPorPausa) {
        if (!yaExiste) {
          omitidos.push({
            paciente: cita.paciente.nombre,
            fechaCita: fechaLegible(cita.fechaHoraInicio),
            motivo: cita.paciente.aceptaWhatsapp
              ? 'WhatsApp pausado por cierre de empresa'
              : 'El paciente no acepta WhatsApp',
          });
        }
        continue;
      }

      let recordatorio = cita.recordatoriosWa.find(
        (r) =>
          r.estado === EstadoRecordatorio.PENDIENTE ||
          r.estado === EstadoRecordatorio.ERROR
      );
      if (!recordatorio) {
        const programadoPara = new Date(
          Math.min(cita.fechaHoraInicio.getTime() - 24 * 60 * 60 * 1000, ahora.getTime())
        );
        recordatorio = await prisma.recordatorioWhatsApp.create({
          data: {
            citaId: cita.id,
            tipoEnvio: 'RECORDATORIO_24H',
            mensajeEnviado: plantillaRecordatorioCita({
              nombrePaciente: cita.paciente.nombre,
              fechaHoraInicio: cita.fechaHoraInicio,
              clinicaNombre: cita.clinica?.nombre || 'la clínica',
            }),
            programadoPara,
            estado: EstadoRecordatorio.PENDIENTE,
          },
        });
      }

      const yaEnviado = cita.recordatoriosWa.some(
        (r) => r.estado === EstadoRecordatorio.ENVIADO
      );
      if (!yaEnviado && recordatorio.programadoPara <= ahora) {
        paraProcesar.push({
          citaId: cita.id,
          recordatorioId: recordatorio.id,
          telefono: cita.paciente.telefonoMovil,
          mensaje: recordatorio.mensajeEnviado,
          paciente: cita.paciente.nombre,
          fechaCita: cita.fechaHoraInicio,
        });
      }
    }

    // 3. Envío (o cola con enlace si no hay credenciales de Meta)
    const enviados: { paciente: string; fechaCita: string; telefono: string }[] = [];
    const pendientes: {
      paciente: string;
      fechaCita: string;
      telefono: string;
      enlace: string | null;
    }[] = [];
    const errores: { paciente: string; fechaCita: string; error: string }[] = [];

    for (const r of paraProcesar) {
      const telefonoWa = normalizarTelefonoWa(r.telefono);
      if (!telefonoWa) {
        errores.push({
          paciente: r.paciente,
          fechaCita: fechaLegible(r.fechaCita),
          error: 'Teléfono insuficiente para WhatsApp',
        });
        await prisma.recordatorioWhatsApp.update({
          where: { id: r.recordatorioId },
          data: { estado: EstadoRecordatorio.ERROR },
        });
        continue;
      }

      if (usandoApiOficial) {
        const resultado = await enviarPorMeta(telefonoWa, r.mensaje);
        if (resultado.enviado) {
          await prisma.recordatorioWhatsApp.update({
            where: { id: r.recordatorioId },
            data: { estado: EstadoRecordatorio.ENVIADO, enviadoAt: new Date() },
          });
          enviados.push({
            paciente: r.paciente,
            fechaCita: fechaLegible(r.fechaCita),
            telefono: telefonoWa,
          });
        } else {
          await prisma.recordatorioWhatsApp.update({
            where: { id: r.recordatorioId },
            data: { estado: EstadoRecordatorio.ERROR },
          });
          errores.push({
            paciente: r.paciente,
            fechaCita: fechaLegible(r.fechaCita),
            error: resultado.error || 'error de envío',
          });
        }
      } else {
        pendientes.push({
          paciente: r.paciente,
          fechaCita: fechaLegible(r.fechaCita),
          telefono: telefonoWa,
          enlace: construirEnlaceWaMe(r.telefono, r.mensaje),
        });
      }
    }

    // 4. Auditoría resumida de la ejecución
    if (enviados.length > 0 || errores.length > 0 || paraProcesar.length > 0) {
      await registrarEventoAuditoria(prisma, {
        usuarioId: null,
        accion: 'RECORDATORIO_CRON',
        entidad: 'RecordatorioWhatsApp',
        detalle:
          `Cron de recordatorios: ${citas.length} cita(s) en ${VENTANA_HORAS}h, ` +
          `${enviados.length} enviado(s), ${pendientes.length} en cola, ` +
          `${omitidos.length} sin WhatsApp, ${errores.length} error(es)` +
          (usandoApiOficial ? '.' : ' (sin API oficial: cola con enlace wa.me).'),
      });
    }

    return NextResponse.json({
      ok: true,
      ejecutadoAt: ahora.toISOString(),
      ventanaHoras: VENTANA_HORAS,
      citasEnVentana: citas.length,
      usandoApiOficial,
      enviados,
      pendientes,
      omitidos,
      errores,
    });
  } catch (error) {
    console.error('GET /api/cron/recordatorios error:', error);
    return NextResponse.json(
      { ok: false, error: 'Error al procesar los recordatorios.' },
      { status: 500 }
    );
  }
}
