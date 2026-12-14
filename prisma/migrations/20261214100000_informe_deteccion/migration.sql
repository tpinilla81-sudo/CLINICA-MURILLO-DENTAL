-- Informe del análisis automático del PDF al subirlo (pre-procesado:
-- datos colocados/faltan, campos clínicos detectados, avisos de escaneo
-- o formulario aplanado). Solo informativo para el gestor.
ALTER TABLE "PlantillaConsentimiento" ADD COLUMN "informeDeteccion" JSONB;
