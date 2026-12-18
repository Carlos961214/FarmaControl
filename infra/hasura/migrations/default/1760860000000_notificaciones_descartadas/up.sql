-- FarmaControl · cada persona puede quitar de su bandeja los avisos que ya revisó, sin afectar a las demás.
-- Columna opcional: las filas existentes quedan sin descartar.
ALTER TABLE notificacion_leida ADD COLUMN descartada_en timestamptz;
