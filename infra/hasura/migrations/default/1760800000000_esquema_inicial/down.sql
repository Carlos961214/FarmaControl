DROP VIEW IF EXISTS v_stock_producto;
DROP TABLE IF EXISTS notificacion_leida, notificacion, movimiento, incidente, faltante, devolucion,
  venta_detalle, venta, lote, producto_principio, producto, presentacion, forma_farmaceutica, principio_activo, configuracion, usuario CASCADE;
DROP SEQUENCE IF EXISTS venta_numero_seq;
DROP FUNCTION IF EXISTS movimiento_inmutable();
DROP FUNCTION IF EXISTS set_updated_at();
