export interface PacienteLegacyRaw {
  Oid?: string | number;
  CodigoHistoria?: string;
  Nombre?: string;
  Apellidos?: string;
  Dni?: string;
  Telefono?: string;
  Movil?: string;
  Email?: string;
  Alergias?: string;
  Observaciones?: string;
}

export function normalizarTelefonoES(raw?: string | null): string {
  if (!raw) return "";
  const limpio = raw.replace(/[^\d+]/g, "");
  if (limpio.startsWith("+")) return limpio;
  if (limpio.startsWith("34") && limpio.length >= 11) return `+${limpio}`;
  if (limpio.length === 9) return `+34${limpio}`;
  return limpio;
}

export function mapearPacienteLegacy(raw: PacienteLegacyRaw) {
  const telefonoPrincipal = normalizarTelefonoES(raw.Movil || raw.Telefono);

  return {
    legacyId: raw.Oid !== undefined ? String(raw.Oid) : null,
    numHistoria: raw.CodigoHistoria?.trim() || null,
    nombre: (raw.Nombre || "Sin nombre").trim(),
    apellidos: (raw.Apellidos || "").trim(),
    dniNie: raw.Dni?.trim().toUpperCase() || null,
    telefonoMovil: telefonoPrincipal,
    aceptaWhatsapp: Boolean(telefonoPrincipal),
    email: raw.Email?.trim().toLowerCase() || null,
    alergias: raw.Alergias?.trim() || null,
    historialLegado: raw.Observaciones?.trim() || null,
  };
}
