DROP FUNCTION consume_rate_limit(uuid, text, integer, integer);
DROP TABLE rate_limit;
ALTER TABLE notificacion DROP CONSTRAINT notificacion_tipo_check;
DELETE FROM notificacion WHERE tipo = 'ambiente_fuera_rango';
ALTER TABLE notificacion ADD CONSTRAINT notificacion_tipo_check CHECK (tipo IN (
  'vence_pronto', 'cuarentena', 'sin_separar', 'devolucion_pendiente', 'vencido', 'stock_bajo', 'sin_stock', 'faltante'
));
DROP TABLE registro_ambiental;
ALTER TABLE configuracion
  DROP CONSTRAINT configuracion_rangos_ambientales,
  DROP COLUMN temp_ambiente_min, DROP COLUMN temp_ambiente_max, DROP COLUMN humedad_min, DROP COLUMN humedad_max,
  DROP COLUMN usa_nevera, DROP COLUMN temp_nevera_min, DROP COLUMN temp_nevera_max;
DROP TABLE formula_medica;
ALTER TABLE producto
  DROP CONSTRAINT producto_control_con_formula,
  DROP COLUMN control_especial,
  DROP COLUMN requiere_formula;
DROP INDEX IF EXISTS devolucion_fecha;
DROP INDEX IF EXISTS venta_fecha;
DROP INDEX IF EXISTS usuario_updated_at;
DROP INDEX IF EXISTS lote_updated_at;
DROP INDEX IF EXISTS producto_updated_at;
