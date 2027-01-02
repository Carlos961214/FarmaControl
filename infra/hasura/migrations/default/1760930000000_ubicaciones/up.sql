-- FarmaControl · dónde queda cada producto: estante, nivel (contado desde abajo) y puesto (desde la izquierda).
CREATE TABLE estante (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre    text NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 40),
  niveles   smallint NOT NULL CHECK (niveles BETWEEN 1 AND 8),
  puestos   smallint NOT NULL CHECK (puestos BETWEEN 1 AND 8),
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX estante_nombre_unico ON estante (lower(trim(nombre)));

-- Al eliminar un estante sus productos quedan sin ubicación (y el cambio llega por updated_at).
ALTER TABLE producto
  ADD COLUMN estante_id uuid REFERENCES estante (id) ON DELETE SET NULL,
  ADD COLUMN nivel smallint,
  ADD COLUMN puesto smallint;
