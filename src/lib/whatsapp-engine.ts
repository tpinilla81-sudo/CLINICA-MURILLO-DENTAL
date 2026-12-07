import { PrismaClient } from "@prisma/client";
import { estaWhatsappPausadoPorCierre } from "./calendar-guard";

export interface PrepararRecordatorioInput {
  citaId: string;
  horasAntes?: number;
  tipoEnvio?: string;
}

export interface RecordatorioPreparado {
  ok: boolean;
  pausado: boolean;
  telefono: string | null;
  mensaje: string;
  programadoPara: Date;
}

export async function prepararRecordatorioCita(
  prisma: PrismaClient,
  input: PrepararRecordatorioInput
): Promise<RecordatorioPreparado> {
  const cita = await prisma.appointment.findUnique({
    where: { id: input.citaId },
    include: {
      patient: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      },
      doctor: {
        select: {
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  const horasAntes = input.horasAntes ?? 24;
  const inicioCita = cita ? new Date(cita.startAt) : new Date();
  const programadoPara = new Date(
    inicioCita.getTime() - horasAntes * 60 * 60 * 1000
  );

  const pausado = await estaWhatsappPausadoPorCierre(prisma, programadoPara);

  const nombrePaciente = cita?.patient
    ? `${cita.patient.firstName} ${cita.patient.lastName}`.trim()
    : "paciente";
  const fechaFormateada = cita
    ? new Date(cita.startAt).toLocaleString("es-ES", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "";
  const motivoTexto = cita?.quickNote ? ` (${cita.quickNote})` : "";

  const mensaje =
    input.tipoEnvio === "SEGUIMIENTO_TETOQUE"
      ? `Hola ${nombrePaciente}, desde Clínica Murillo Dental te recordamos tu revisión de control${motivoTexto} prevista para el ${fechaFormateada}.`
      : `Hola ${nombrePaciente}, desde Clínica Murillo Dental te recordamos tu cita${motivoTexto} el ${fechaFormateada}. Si necesitas cambiarla, avísanos.`;

  return {
    ok: Boolean(cita),
    pausado,
    telefono: cita?.patient?.phone ?? null,
    mensaje,
    programadoPara,
  };
}