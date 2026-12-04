-- FarmaControl · regulatorio (control especial, fórmula médica, condiciones ambientales),
-- sincronización por cambios y límite de lecturas compartido.
-- Todo es aditivo: el código anterior sigue funcionando con esta migración aplicada.

-- ───────────── Sincronización por cambios ─────────────
-- La app pide solo lo que cambió desde su última consulta.
CREATE INDEX IF NOT EXISTS producto_updated_at ON producto (updated_at);
CREATE INDEX IF NOT EXISTS lote_updated_at ON lote (updated_at);
CREATE INDEX IF NOT EXISTS usuario_updated_at ON usuario (updated_at);
CREATE INDEX IF NOT EXISTS venta_fecha ON venta (fecha);
CREATE INDEX IF NOT EXISTS devolucion_fecha ON devolucion (fecha);

-- ───────────── Medicamentos con fórmula y de control especial ─────────────
ALTER TABLE producto
  ADD COLUMN requiere_formula boolean NOT NULL DEFAULT false,
  ADD COLUMN control_especial boolean NOT NULL DEFAULT false,
  -- Todo medicamento de control especial se vende con fórmula
  ADD CONSTRAINT producto_control_con_formula CHECK (NOT control_especial OR requiere_formula);

-- Fórmula médica presentada en una venta. Una por venta.
-- Control especial: todos los datos son obligatorios (Res. 1478 de 2006).
CREATE TABLE formula_medica (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id            uuid NOT NULL UNIQUE REFERENCES venta (id) ON DELETE CASCADE,
  tipo                text NOT NULL CHECK (tipo IN ('ordinaria', 'control_especial')),
  numero              text,
  fecha_formula       date,
  paciente_nombre     text,
  paciente_documento  text,
  medico_nombre       text,
  medico_registro     text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT formula_control_completa CHECK (
    tipo = 'ordinaria' OR (
      numero IS NOT NULL AND fecha_formula IS NOT NULL AND paciente_nombre IS NOT NULL AND
      paciente_documento IS NOT NULL AND medico_nombre IS NOT NULL AND medico_registro IS NOT NULL
    )
  )
);

-- ───────────── Condiciones ambientales ─────────────
ALTER TABLE configuracion
  ADD COLUMN temp_ambiente_min numeric(4,1) NOT NULL DEFAULT 15,
  ADD COLUMN temp_ambiente_max numeric(4,1) NOT NULL DEFAULT 30,
  ADD COLUMN humedad_min       numeric(4,1) NOT NULL DEFAULT 35,
  ADD COLUMN humedad_max       numeric(4,1) NOT NULL DEFAULT 70,
  ADD COLUMN usa_nevera        boolean      NOT NULL DEFAULT true,
  ADD COLUMN temp_nevera_min   numeric(4,1) NOT NULL DEFAULT 2,
  ADD COLUMN temp_nevera_max   numeric(4,1) NOT NULL DEFAULT 8,
  ADD CONSTRAINT configuracion_rangos_ambientales CHECK (
    temp_ambiente_min < temp_ambiente_max AND humedad_min < humedad_max AND temp_nevera_min < temp_nevera_max
  );

-- Lectura del termohigrómetro. Como el kardex, no se edita ni se borra.
CREATE TABLE registro_ambiental (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha              timestamptz NOT NULL DEFAULT now(),
  area               text NOT NULL CHECK (area IN ('ambiente', 'nevera')),
  temperatura        numeric(4,1) NOT NULL CHECK (temperatura BETWEEN -30 AND 60),
  humedad            numeric(4,1) CHECK (humedad BETWEEN 0 AND 100),
  fuera_rango        boolean NOT NULL,
  accion_correctiva  text,
  usuario_id         uuid NOT NULL REFERENCES usuario (id),
  CONSTRAINT registro_humedad_ambiente CHECK (area = 'nevera' OR humedad IS NOT NULL),
  CONSTRAINT registro_accion_si_fuera CHECK (NOT fuera_rango OR length(trim(accion_correctiva)) > 0)
);
CREATE INDEX registro_ambiental_fecha ON registro_ambiental (fecha DESC);
CREATE TRIGGER registro_ambiental_sin_cambios BEFORE UPDATE OR DELETE ON registro_ambiental
  FOR EACH ROW EXECUTE FUNCTION movimiento_inmutable();

-- Avisos nuevos: lectura fuera de rango y registro pendiente
ALTER TABLE notificacion DROP CONSTRAINT notificacion_tipo_check;
ALTER TABLE notificacion ADD CONSTRAINT notificacion_tipo_check CHECK (tipo IN (
  'vence_pronto', 'cuarentena', 'sin_separar', 'devolucion_pendiente', 'vencido', 'stock_bajo', 'sin_stock',
  'faltante', 'ambiente_fuera_rango'
));

-- ───────────── Límite compartido por tipo de uso ─────────────
-- Igual que ocr_rate_limit, pero con un cupo por «bolsa» (p. ej. lectura de lotes).
CREATE TABLE rate_limit (
  user_id            uuid NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
  bucket             text NOT NULL,
  window_started_at  timestamptz NOT NULL,
  request_count      integer NOT NULL CHECK (request_count > 0),
  allowed            boolean NOT NULL,
  PRIMARY KEY (user_id, bucket)
);
REVOKE ALL ON TABLE rate_limit FROM PUBLIC;

CREATE FUNCTION consume_rate_limit(
  p_user_id uuid,
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS SETOF rate_limit
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_limit < 1 OR p_window_seconds < 1 OR length(p_bucket) = 0 THEN
    RAISE EXCEPTION 'Rate limit parameters must be positive';
  END IF;

  RETURN QUERY
  INSERT INTO rate_limit AS actual (user_id, bucket, window_started_at, request_count, allowed)
  VALUES (p_user_id, p_bucket, v_now, 1, TRUE)
  ON CONFLICT (user_id, bucket) DO UPDATE
  SET
    window_started_at = CASE
      WHEN actual.window_started_at <= v_now - make_interval(secs => p_window_seconds) THEN v_now
      ELSE actual.window_started_at
    END,
    request_count = CASE
      WHEN actual.window_started_at <= v_now - make_interval(secs => p_window_seconds) THEN 1
      ELSE LEAST(actual.request_count + 1, p_limit + 1)
    END,
    allowed = CASE
      WHEN actual.window_started_at <= v_now - make_interval(secs => p_window_seconds) THEN TRUE
      ELSE actual.request_count < p_limit
    END
  RETURNING *;
END;
$$;
REVOKE ALL ON FUNCTION consume_rate_limit(uuid, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION consume_rate_limit(uuid, text, integer, integer) TO CURRENT_USER;
