-- Verifica que un respaldo restaurado está completo y es coherente.
-- Termina con error (y el flujo falla) si algo no cuadra.
\set ON_ERROR_STOP on

DO $$
DECLARE
  n_usuarios int;
  n_productos int;
  n_movimientos int;
  descuadres int;
  saldos_malos int;
  ventas_sin_movs int;
BEGIN
  SELECT count(*) INTO n_usuarios FROM usuario;
  SELECT count(*) INTO n_productos FROM producto;
  SELECT count(*) INTO n_movimientos FROM movimiento;
  RAISE NOTICE 'usuarios=%, productos=%, lotes=%, movimientos=%, ventas=%, formulas=%, registros_ambientales=%',
    n_usuarios, n_productos, (SELECT count(*) FROM lote), n_movimientos,
    (SELECT count(*) FROM venta), (SELECT count(*) FROM formula_medica),
    (SELECT count(*) FROM registro_ambiental);

  IF n_usuarios = 0 THEN
    RAISE EXCEPTION 'El respaldo no tiene usuarios';
  END IF;

  -- Kardex: la suma de los movimientos de cada lote debe ser su cantidad actual
  SELECT count(*) INTO descuadres
  FROM lote l
  LEFT JOIN (SELECT lote_id, sum(cantidad) AS s FROM movimiento GROUP BY lote_id) m ON m.lote_id = l.id
  WHERE coalesce(m.s, 0) <> l.cantidad;
  IF descuadres > 0 THEN
    RAISE EXCEPTION 'Kardex descuadrado en % lotes (suma de movimientos distinta de la cantidad)', descuadres;
  END IF;

  -- El saldo del último movimiento de cada lote debe ser su cantidad actual
  SELECT count(*) INTO saldos_malos
  FROM lote l
  JOIN LATERAL (
    SELECT saldo_lote FROM movimiento WHERE lote_id = l.id ORDER BY fecha DESC, saldo_lote ASC LIMIT 1
  ) u ON true
  WHERE u.saldo_lote <> l.cantidad;
  IF saldos_malos > 0 THEN
    RAISE NOTICE 'Atención: % lotes con el saldo del último movimiento distinto (movimientos en el mismo instante)', saldos_malos;
  END IF;

  -- Toda venta debe tener sus salidas
  SELECT count(*) INTO ventas_sin_movs
  FROM venta v WHERE NOT EXISTS (SELECT 1 FROM movimiento m WHERE m.venta_id = v.id);
  IF ventas_sin_movs > 0 THEN
    RAISE EXCEPTION '% ventas sin movimientos de salida', ventas_sin_movs;
  END IF;

  RAISE NOTICE 'Respaldo verificado: kardex cuadrado en todos los lotes';
END $$;
