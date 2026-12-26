-- Datos de ejemplo que reproducen los mockups (Droguería San Rafael).
-- Las fechas son relativas a hoy para que los estados (aviso, cuarentena, vencido) se vean igual cualquier día.
-- Usuarios de prueba: arueda (administrador), cfonseca (regente), apineda (auxiliar).
-- Contraseña de prueba para todos: Farma2026*   (solo para desarrollo, cámbiala en producción)

TRUNCATE notificacion_leida, notificacion, movimiento, incidente, faltante, devolucion,
  venta_detalle, venta, lote, producto_principio, producto, presentacion, forma_farmaceutica, principio_activo, usuario CASCADE;

INSERT INTO usuario (id, nombre, usuario, password_hash, rol, activo, debe_cambiar_password, ultimo_ingreso) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Andrés Felipe Rueda',        'arueda',    '$2b$10$v4uTJFldQ6WsKr5.fqTdc.YIZ3syEyQ/M0XWgq28RVTkUelIWOxwi', 'administrador', true,  false, now() - interval '3 hours'),
  ('00000000-0000-0000-0000-000000000002', 'Carlos Andrés Fonseca Meza', 'cfonseca',  '$2b$10$v4uTJFldQ6WsKr5.fqTdc.YIZ3syEyQ/M0XWgq28RVTkUelIWOxwi', 'regente',       true,  false, now() - interval '2 hours'),
  ('00000000-0000-0000-0000-000000000003', 'Andrés Felipe Pineda',       'apineda',   '$2b$10$v4uTJFldQ6WsKr5.fqTdc.YIZ3syEyQ/M0XWgq28RVTkUelIWOxwi', 'auxiliar',      true,  false, now() - interval '2 hours'),
  ('00000000-0000-0000-0000-000000000004', 'Auxiliar de apoyo',          'auxiliar2', '$2b$10$v4uTJFldQ6WsKr5.fqTdc.YIZ3syEyQ/M0XWgq28RVTkUelIWOxwi', 'auxiliar',      false, false, now() - interval '18 days');

INSERT INTO principio_activo (id, nombre) VALUES
  ('10000000-0000-0000-0000-000000000001', 'acetaminofén'),
  ('10000000-0000-0000-0000-000000000002', 'losartán'),
  ('10000000-0000-0000-0000-000000000003', 'hidroclorotiazida'),
  ('10000000-0000-0000-0000-000000000004', 'ibuprofeno'),
  ('10000000-0000-0000-0000-000000000005', 'amoxicilina'),
  ('10000000-0000-0000-0000-000000000006', 'omeprazol'),
  ('10000000-0000-0000-0000-000000000007', 'loratadina');

INSERT INTO forma_farmaceutica (id, nombre) VALUES
  ('50000000-0000-0000-0000-000000000001', 'Tableta'),
  ('50000000-0000-0000-0000-000000000002', 'Cápsula'),
  ('50000000-0000-0000-0000-000000000003', 'Jarabe'),
  ('50000000-0000-0000-0000-000000000004', 'Suspensión'),
  ('50000000-0000-0000-0000-000000000005', 'Crema'),
  ('50000000-0000-0000-0000-000000000006', 'Solución inyectable');

INSERT INTO presentacion (id, nombre) VALUES
  ('60000000-0000-0000-0000-000000000001', 'Caja'),
  ('60000000-0000-0000-0000-000000000002', 'Blíster'),
  ('60000000-0000-0000-0000-000000000003', 'Frasco'),
  ('60000000-0000-0000-0000-000000000004', 'Sobre'),
  ('60000000-0000-0000-0000-000000000005', 'Tubo'),
  ('60000000-0000-0000-0000-000000000006', 'Ampolla');

INSERT INTO producto (id, nombre_comercial, forma_farmaceutica_id, presentacion_id, contenido, laboratorio, registro_invima, invima_vigente, ean, stock_minimo, precio_venta, a_la_venta, motivo_apagado) VALUES
  ('20000000-0000-0000-0000-000000000001', 'Analgesil 500',   '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 10, 'Laboratorio Andino',  '2019M-0012345', true,  '07701234567897', 10,  6500, true,  NULL),
  ('20000000-0000-0000-0000-000000000002', 'Presiocard Plus', '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 30, 'Cardiofarma',         '2020M-0045678', true,  '07702345678908', 5,  38900, false, 'retiro_laboratorio'),
  ('20000000-0000-0000-0000-000000000003', 'Ibufen 400',      '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 10, 'Laboratorio Andino',  '2018M-0098765', true,  '07703456789019', 10,  7800, true,  NULL),
  ('20000000-0000-0000-0000-000000000004', 'Amoxidal 500',    '50000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001', 12, 'Genéricos del Valle', '2017M-0076543', true,  '07704567890120', 10, 14200, true,  NULL),
  ('20000000-0000-0000-0000-000000000005', 'Gastrol 20',      '50000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001', 14, 'Genéricos del Valle', '2021M-0034567', true,  '07705678901231', 5,  12500, true,  NULL),
  ('20000000-0000-0000-0000-000000000006', 'Loratin 10',      '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 10, 'Alergia Pharma',      '2016M-0023456', false, '07706789012342', 5,   9300, true,  NULL);

INSERT INTO producto_principio (producto_id, principio_activo_id, concentracion, unidad) VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 500,  'mg'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 50,   'mg'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 12.5, 'mg'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', 400,  'mg'),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000005', 500,  'mg'),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000006', 20,   'mg'),
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000007', 10,   'mg');

INSERT INTO lote (id, producto_id, codigo, fecha_vencimiento, cantidad, estado, cuarentena_desde, separado_en, separado_por) VALUES
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'L2301', CURRENT_DATE + 167, 10, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'L2405', CURRENT_DATE + 350, 20, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'P550',  CURRENT_DATE + 309, 15, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000003', 'I330',  CURRENT_DATE + 87,  12, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000003', 'I402',  CURRENT_DATE + 258, 18, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000004', 'A118',  CURRENT_DATE + 51,   8, 'disponible', NULL, NULL, NULL),
  ('30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000005', 'G077',  CURRENT_DATE + 26,   6, 'cuarentena', CURRENT_DATE - 4, NULL, NULL),
  ('30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000006', 'LR09',  CURRENT_DATE - 3,    2, 'vencido',    CURRENT_DATE - 33, CURRENT_DATE - 3, '00000000-0000-0000-0000-000000000003');

-- Kardex: cada saldo de lote cuadra con lote.cantidad
-- Los movimientos de ejemplo son historia: conservan el saldo de su momento
ALTER TABLE movimiento DISABLE TRIGGER movimiento_saldo;
INSERT INTO movimiento (fecha, tipo, lote_id, cantidad, saldo_lote, documento, motivo, usuario_id) VALUES
  (now() - interval '16 days', 'entrada', '30000000-0000-0000-0000-000000000001', 13, 13, 'Factura FV-8761', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '13 days', 'entrada', '30000000-0000-0000-0000-000000000002', 20, 20, 'Factura FV-8790', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '6 days',  'ajuste',  '30000000-0000-0000-0000-000000000001', -1, 12, 'Foto y acta AC-014', 'Caja dañada en estante', '00000000-0000-0000-0000-000000000002'),
  (now() - interval '40 days', 'entrada', '30000000-0000-0000-0000-000000000003', 15, 15, 'Factura FV-8601', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '50 days', 'entrada', '30000000-0000-0000-0000-000000000004', 12, 12, 'Factura FV-8540', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '3 hours', 'entrada', '30000000-0000-0000-0000-000000000005', 18, 18, 'Factura FV-8812', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '60 days', 'entrada', '30000000-0000-0000-0000-000000000006', 8,  8,  'Factura FV-8455', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '70 days', 'entrada', '30000000-0000-0000-0000-000000000007', 6,  6,  'Factura FV-8390', 'Recepción', '00000000-0000-0000-0000-000000000003'),
  (now() - interval '90 days', 'entrada', '30000000-0000-0000-0000-000000000008', 2,  2,  'Factura FV-8211', 'Recepción', '00000000-0000-0000-0000-000000000003');

-- Una venta de hoy (2 cajas de Analgesil 500 del lote L2301 por FEFO)
INSERT INTO venta (id, numero, fecha, usuario_id, medio_pago, total) VALUES
  ('40000000-0000-0000-0000-000000000001', 1, now() - interval '1 hour', '00000000-0000-0000-0000-000000000003', 'efectivo', 13000);
INSERT INTO venta_detalle (venta_id, producto_id, lote_id, cantidad, precio_unitario, subtotal) VALUES
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 2, 6500, 13000);
INSERT INTO movimiento (fecha, tipo, lote_id, cantidad, saldo_lote, documento, motivo, usuario_id, venta_id) VALUES
  (now() - interval '1 hour', 'salida', '30000000-0000-0000-0000-000000000001', -2, 10, 'Comprobante 1', 'Dispensación', '00000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001');
ALTER TABLE movimiento ENABLE TRIGGER movimiento_saldo;
SELECT setval('venta_numero_seq', 1);

INSERT INTO incidente (lote_id, abierto_en) VALUES ('30000000-0000-0000-0000-000000000008', now() - interval '3 days');

INSERT INTO notificacion (tipo, rol_destino, titulo, detalle, producto_id, lote_id, creada_en) VALUES
  ('sin_separar', 'auxiliar', 'Gastrol 20 · G077 sigue sin separar', 'Pásalo al área de cuarentena. Lleva 3 días de retraso.', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000007', now() - interval '4 hours'),
  ('sin_stock',   'auxiliar', 'Gastrol 20 sin cajas disponibles', 'Las 6 cajas están en cuarentena. Avísale al regente si hay que pedir.', '20000000-0000-0000-0000-000000000005', NULL, now() - interval '4 hours'),
  ('stock_bajo',  'auxiliar', 'Por agotarse: Amoxidal 500', '8 cajas disponibles; el mínimo es 10.', '20000000-0000-0000-0000-000000000004', NULL, now() - interval '4 hours'),
  ('vence_pronto','auxiliar', '2 lotes vencen en 90 días o menos', 'Amoxidal A118 en 51 días · Ibufen I330 en 87 días.', NULL, NULL, now() - interval '4 hours'),
  ('vencido',     'regente',  'Incidente: Loratin 10 · LR09 vencido', 'Quedan 2 cajas. Ciérralo con la devolución y el acta.', '20000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000008', now() - interval '3 days'),
  ('sin_separar', 'regente',  'Gastrol 20 · G077 sin separar', '3 días de retraso. Debe devolverse a más tardar en 11 días.', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000007', now() - interval '4 hours'),
  ('stock_bajo',  'regente',  'Stock bajo en 2 productos', 'Gastrol 20 sin cajas disponibles · Amoxidal 500 con 8 de 10.', NULL, NULL, now() - interval '4 hours'),
  ('vencido',     'administrador', 'Escalado: Loratin 10 · LR09 vencido', 'El lote se venció en la farmacia. Falta cerrar el incidente.', '20000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000008', now() - interval '3 days'),
  ('stock_bajo',  'administrador', 'Stock bajo en 2 productos', 'Gastrol 20 sin cajas disponibles · Amoxidal 500 con 8 de 10.', NULL, NULL, now() - interval '4 hours');
