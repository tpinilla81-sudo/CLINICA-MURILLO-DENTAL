/**
 * VISTA de auditoría (Pilar 06 — trazabilidad RGPD).
 *
 * Módulo PURO (sin Prisma, sin fetch) compartido por el servidor
 * (/api/auditoria) y el navegador (SeccionAuditoriaGestor):
 *   - Catálogo de acciones con etiqueta legible y categoría de color.
 *   - Construcción del CSV exportable (para entregárselo a un inspector).
 *   - Formateo de fechas para listado y exportación.
 */

export type CategoriaAccion =
  | 'sesion'
  | 'seguridad'
  | 'pacientes'
  | 'agenda'
  | 'economicos'
  | 'consentimientos'
  | 'administracion'
  | 'sistema'
  | 'auditoria';

export interface DefinicionAccion {
  etiqueta: string;
  categoria: CategoriaAccion;
}

export interface DefinicionCategoria {
  clave: CategoriaAccion;
  etiqueta: string;
  descripcion: string;
  fondo: string;
  texto: string;
  borde: string;
}

/**
 * Catálogo completo de acciones que la API registra en LogAuditoria.
 * Si aparece una acción desconocida (p. ej. de una versión antigua),
 * se muestra tal cual con la categoría «sistema».
 */
export const CATALOGO_ACCIONES: Record<string, DefinicionAccion> = {
  // --- Sesiones y control de acceso ---
  LOGIN_OK: { etiqueta: 'Inicio de sesión', categoria: 'sesion' },
  LOGIN_ERROR: { etiqueta: 'Intento de acceso fallido', categoria: 'seguridad' },
  LOGOUT: { etiqueta: 'Cierre de sesión', categoria: 'sesion' },
  BLOQUEO_INACTIVIDAD: { etiqueta: 'Bloqueo por inactividad', categoria: 'seguridad' },
  ACCESO_DENEGADO: { etiqueta: 'Acceso denegado por permisos', categoria: 'seguridad' },

  // --- Datos de pacientes ---
  PACIENTE_CREADO: { etiqueta: 'Paciente dado de alta', categoria: 'pacientes' },
  PACIENTE_EDITADO: { etiqueta: 'Datos del paciente editados', categoria: 'pacientes' },
  PACIENTE_CONTACTO: { etiqueta: 'Contacto del paciente editado', categoria: 'pacientes' },
  PACIENTE_ELIMINADO: { etiqueta: 'Paciente eliminado', categoria: 'pacientes' },
  PACIENTE_CLINICA_PRINCIPAL: { etiqueta: 'Clínica principal cambiada', categoria: 'pacientes' },
  FICHA_CONSULTADA: { etiqueta: 'Ficha del paciente consultada', categoria: 'pacientes' },
  ODONTOGRAMA_REGISTRADO: { etiqueta: 'Odontograma registrado', categoria: 'pacientes' },
  NOTA_CLINICA: { etiqueta: 'Nota clínica registrada', categoria: 'pacientes' },
  TETOQUE_REGISTRADO: { etiqueta: 'Tétoque registrado', categoria: 'pacientes' },
  TETOQUE_RESUELTO: { etiqueta: 'Tétoque resuelto', categoria: 'pacientes' },

  // --- Agenda y equipo ---
  CITA_CREADA: { etiqueta: 'Cita creada', categoria: 'agenda' },
  CITA_ESTADO: { etiqueta: 'Estado de cita actualizado', categoria: 'agenda' },
  AUSENCIA_CREADA: { etiqueta: 'Ausencia / vacaciones', categoria: 'agenda' },
  AUSENCIA_ELIMINADA: { etiqueta: 'Ausencia eliminada', categoria: 'agenda' },
  FESTIVO_CREADO: { etiqueta: 'Festivo creado', categoria: 'agenda' },
  FESTIVO_ELIMINADO: { etiqueta: 'Festivo eliminado', categoria: 'agenda' },

  // --- Económicos y operativa ---
  PRESUPUESTO_CREADO: { etiqueta: 'Presupuesto creado', categoria: 'economicos' },
  PRESUPUESTO_ESTADO: { etiqueta: 'Estado de presupuesto', categoria: 'economicos' },
  PRESUPUESTO_TRASPASADO: { etiqueta: 'Presupuesto traspasado', categoria: 'economicos' },
  COBRO_REGISTRADO: { etiqueta: 'Cobro registrado', categoria: 'economicos' },
  CIERRE_CREADO: { etiqueta: 'Cierre de caja', categoria: 'economicos' },
  STOCK_ACTUALIZADO: { etiqueta: 'Stock actualizado', categoria: 'economicos' },
  LAB_REGISTRADO: { etiqueta: 'Trabajo de laboratorio', categoria: 'economicos' },
  CATALOGO_CREADO: { etiqueta: 'Prestación de catálogo creada', categoria: 'economicos' },
  CATALOGO_ACTUALIZADO: { etiqueta: 'Prestación de catálogo editada', categoria: 'economicos' },
  CATALOGO_DESACTIVADO: { etiqueta: 'Prestación de catálogo desactivada', categoria: 'economicos' },
  INVENTARIO_CREADO: { etiqueta: 'Artículo de inventario creado', categoria: 'economicos' },
  INVENTARIO_ACTUALIZADO: { etiqueta: 'Artículo de inventario editado', categoria: 'economicos' },
  INVENTARIO_MOVIMIENTO: { etiqueta: 'Movimiento de inventario', categoria: 'economicos' },
  FACTURA_CREADA: { etiqueta: 'Factura creada', categoria: 'economicos' },
  FACTURA_ESTADO: { etiqueta: 'Estado de factura cambiado', categoria: 'economicos' },
  PROCESO_CREADO: { etiqueta: 'Proceso de tratamiento creado', categoria: 'pacientes' },
  PROCESO_ESTADO: { etiqueta: 'Estado de proceso cambiado', categoria: 'pacientes' },
  PROCESO_ITEM_REALIZADO: { etiqueta: 'Prestación realizada (proceso)', categoria: 'pacientes' },

  // --- Consentimientos informados ---
  CONSENT_PLANTILLA_CREADA: { etiqueta: 'Plantilla creada', categoria: 'consentimientos' },
  CONSENT_PLANTILLA_ACTUALIZADA: { etiqueta: 'Plantilla actualizada', categoria: 'consentimientos' },
  CONSENT_PLANTILLA_ELIMINADA: { etiqueta: 'Plantilla eliminada', categoria: 'consentimientos' },
  CONSENT_PLANTILLA_REPROCESADA: { etiqueta: 'Plantilla re-tratada', categoria: 'consentimientos' },
  CONSENT_SESION_CREADA: { etiqueta: 'Tanda de firmas preparada', categoria: 'consentimientos' },
  CONSENT_SESION_ANULADA: { etiqueta: 'Tanda de firmas anulada', categoria: 'consentimientos' },
  CONSENT_FIRMADO: { etiqueta: 'Documento firmado en tablet', categoria: 'consentimientos' },
  CONSENT_OMITIDO: { etiqueta: 'Documento omitido', categoria: 'consentimientos' },
  CONSENT_PDF_DESCARGADO: { etiqueta: 'PDF firmado descargado', categoria: 'consentimientos' },

  // --- Consentimientos — BD común de la empresa (sección aislada) ---
  CONSENT_BD_CREADO: { etiqueta: 'Consentimiento adaptado y guardado', categoria: 'consentimientos' },
  CONSENT_BD_ACTUALIZADO: { etiqueta: 'Consentimiento actualizado', categoria: 'consentimientos' },
  CONSENT_BD_ELIMINADO: {
    etiqueta: 'Consentimiento borrado (toda la cadena)',
    categoria: 'consentimientos',
  },
  CONSENT_BD_VERSION_CREADA: { etiqueta: 'Nueva versión de consentimiento', categoria: 'consentimientos' },
  CONSENT_BD_IDENTIDAD_ACTUALIZADA: {
    etiqueta: 'Identidad de la empresa actualizada',
    categoria: 'consentimientos',
  },
  CONSENT_BD_VINCULO_PREPARADO: {
    etiqueta: 'Vínculo preparado (paciente/cita)',
    categoria: 'consentimientos',
  },
  CONSENT_BD_ARCHIVO_DESCARGADO: { etiqueta: 'Original del consentimiento descargado', categoria: 'consentimientos' },

  // --- Administración de la organización ---
  USUARIO_CREADO: { etiqueta: 'Cuenta de profesional creada', categoria: 'administracion' },
  USUARIO_ACTUALIZADO: { etiqueta: 'Cuenta actualizada', categoria: 'administracion' },
  USUARIO_DESACTIVADO: { etiqueta: 'Cuenta desactivada', categoria: 'administracion' },
  USUARIO_ELIMINADO: { etiqueta: 'Cuenta eliminada definitivamente', categoria: 'administracion' },
  CLINICA_CREADA: { etiqueta: 'Clínica creada', categoria: 'administracion' },
  CLINICA_ACTUALIZADA: { etiqueta: 'Clínica actualizada', categoria: 'administracion' },
  CLINICA_ELIMINADA: { etiqueta: 'Clínica eliminada', categoria: 'administracion' },
  MIGRACION_APLICADA: { etiqueta: 'Migración de base de datos', categoria: 'administracion' },

  // --- Sistema ---
  RECORDATORIO_CRON: { etiqueta: 'Envío automático de recordatorios', categoria: 'sistema' },

  // --- Meta-auditoría: el propio registro también se audita ---
  AUDITORIA_CONSULTADA: { etiqueta: 'Consulta del registro de auditoría', categoria: 'auditoria' },
  AUDITORIA_EXPORTADA: { etiqueta: 'Exportación CSV de auditoría', categoria: 'auditoria' },
};

export const CATEGORIAS_AUDITABLES: DefinicionCategoria[] = [
  {
    clave: 'seguridad',
    etiqueta: 'Control de acceso',
    descripcion: 'Intentos de acceso fallidos, permisos denegados y bloqueos.',
    fondo: '#fee2e2',
    texto: '#991b1b',
    borde: '#fecaca',
  },
  {
    clave: 'sesion',
    etiqueta: 'Sesiones',
    descripcion: 'Inicios y cierres de sesión del personal.',
    fondo: '#e0f2fe',
    texto: '#075985',
    borde: '#bae6fd',
  },
  {
    clave: 'pacientes',
    etiqueta: 'Datos de pacientes',
    descripcion: 'Consultas y cambios en fichas, odontogramas y notas.',
    fondo: '#ccfbf1',
    texto: '#0f766e',
    borde: '#99f6e4',
  },
  {
    clave: 'agenda',
    etiqueta: 'Agenda y equipo',
    descripcion: 'Citas, ausencias y festivos.',
    fondo: '#e0e7ff',
    texto: '#3730a3',
    borde: '#c7d2fe',
  },
  {
    clave: 'economicos',
    etiqueta: 'Económicos',
    descripcion: 'Presupuestos, cobros, caja, stock y laboratorio.',
    fondo: '#dcfce7',
    texto: '#166534',
    borde: '#bbf7d0',
  },
  {
    clave: 'consentimientos',
    etiqueta: 'Consentimientos',
    descripcion: 'Plantillas, tandas de firma y descargas de PDF.',
    fondo: '#fef3c7',
    texto: '#92400e',
    borde: '#fde68a',
  },
  {
    clave: 'administracion',
    etiqueta: 'Administración',
    descripcion: 'Cuentas, clínicas y estructura de la base de datos.',
    fondo: '#fce7f3',
    texto: '#9d174d',
    borde: '#fbcfe8',
  },
  {
    clave: 'sistema',
    etiqueta: 'Sistema',
    descripcion: 'Tareas automáticas y acciones sin usuario identificado.',
    fondo: '#e2e8f0',
    texto: '#475569',
    borde: '#cbd5e1',
  },
  {
    clave: 'auditoria',
    etiqueta: 'Auditoría',
    descripcion: 'Consultas y exportaciones del propio registro de auditoría.',
    fondo: '#f1f5f9',
    texto: '#0e848d',
    borde: '#cbd5e1',
  },
];

const MAPA_CATEGORIAS: Record<string, DefinicionCategoria> = Object.fromEntries(
  CATEGORIAS_AUDITABLES.map((c) => [c.clave, c])
);

export function definirAccion(codigo: string): DefinicionAccion {
  return (
    CATALOGO_ACCIONES[codigo] || { etiqueta: codigo, categoria: 'sistema' as CategoriaAccion }
  );
}

export function categoriaAuditable(clave: string): DefinicionCategoria {
  return MAPA_CATEGORIAS[clave] || MAPA_CATEGORIAS.sistema;
}

export function esCategoriaAuditable(clave: string): boolean {
  return Object.prototype.hasOwnProperty.call(MAPA_CATEGORIAS, clave);
}

/** Códigos de acción que pertenecen a una categoría (para filtrar en la API). */
export function accionesDeCategoria(clave: string): string[] {
  return Object.keys(CATALOGO_ACCIONES).filter((a) => CATALOGO_ACCIONES[a].categoria === clave);
}

/** Lista ordenada de acciones con su etiqueta (para el desplegable de filtro). */
export function catalogoOrdenado(): { codigo: string; def: DefinicionAccion }[] {
  return Object.entries(CATALOGO_ACCIONES)
    .map(([codigo, def]) => ({ codigo, def }))
    .sort((a, b) => a.def.categoria.localeCompare(b.def.categoria) || a.def.etiqueta.localeCompare(b.def.etiqueta));
}

// ---------------------------------------------------------------------------
// Fechas (UTC estable: la app muestra la hora del servidor de Vercel, igual
// que hace el resto de listados; así la exportación y la pantalla coinciden).
// ---------------------------------------------------------------------------

export function formatearFechaHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function formatearFecha(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export function claveDia(iso: string): string {
  return iso.slice(0, 10);
}

// ---------------------------------------------------------------------------
// CSV exportable (separador «;» y comillas dobles, compatible con Excel es-ES)
// ---------------------------------------------------------------------------

export interface FilaCsvAuditoria {
  fecha: string;
  usuario: string;
  accion: string;
  entidad: string;
  sujeto: string;
  detalle: string;
}

const CABECERA_CSV = ['Fecha', 'Usuario', 'Acción', 'Entidad', 'Sujeto', 'Detalle'];

function celda(valor: string): string {
  const limpio = (valor || '').replace(/\r/g, ' ').replace(/\n/g, ' ');
  if (/[";]/.test(limpio)) {
    return `"${limpio.replace(/"/g, '""')}"`;
  }
  return limpio;
}

export function construirCsvAuditoria(filas: FilaCsvAuditoria[]): string {
  const lineas = [CABECERA_CSV.join(';')];
  for (const fila of filas) {
    lineas.push(
      [fila.fecha, fila.usuario, fila.accion, fila.entidad, fila.sujeto, fila.detalle]
        .map(celda)
        .join(';')
    );
  }
  return lineas.join('\r\n');
}
