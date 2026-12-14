-- ============================================================================
-- 20261212190000_plantilla_mapeo_huecos
-- Consentimientos: RELLENAR LOS HUECOS DEL PDF CON LOS DATOS DEL PACIENTE.
--
-- PlantillaConsentimiento.mapeoHuecos (JSONB, nullable): posiciones dentro
-- del PDF de la plantilla donde la app estampa automáticamente los datos
-- del paciente (nombre, DNI, dirección...), los campos clínicos que rellena
-- recepción (piezas, motivo...), la fecha o la propia firma manuscrita.
-- Formato: [{ clave, pagina, x, y, tamano? }] en puntos PDF, origen abajo-
-- izquierda (y = línea base del texto / borde inferior de la firma).
--
-- Se marca visualmente en la sección del gestor («Consentimientos ·
-- Plantillas»); al reemplazar el PDF de la plantilla se limpia solo (las
-- coordenadas dejarían de corresponder al documento). Cambio aditivo.
-- ============================================================================

-- AlterTable
ALTER TABLE "PlantillaConsentimiento" ADD COLUMN     "mapeoHuecos" JSONB;
