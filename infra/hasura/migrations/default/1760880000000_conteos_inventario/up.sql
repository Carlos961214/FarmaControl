-- FarmaControl · conteos de inventario (cíclicos por rotación, generales y libres) con bandeja de aprobación.
CREATE TABLE conteo (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo             text NOT NULL CHECK (tipo IN ('ciclico', 'general', 'libre')),
  lote_id          uuid NOT NULL REFERENCES lote (id),
  estado           text NOT NULL DEFAULT 'pendiente'
                   CHECK (estado IN ('pendiente', 'recontar', 'por_aprobar', 'correcto', 'aprobado')),
  asignado         date NOT NULL DEFAULT CURRENT_DATE,
  primer_contado   integer CHECK (primer_contado >= 0),
  contado          integer CHECK (contado >= 0),
  sistema          integer CHECK (sistema >= 0),
  contado_por      uuid REFERENCES usuario (id),
  contado_en       timestamptz,
  resuelto_por     uuid REFERENCES usuario (id),
  resuelto_en      timestamptz,
  creado_en        timestamptz NOT NULL DEFAULT now()
);
-- Un lote solo puede tener un conteo abierto a la vez
CREATE UNIQUE INDEX conteo_abierto_por_lote ON conteo (lote_id) WHERE estado IN ('pendiente', 'recontar', 'por_aprobar');
CREATE INDEX conteo_lote_fecha ON conteo (lote_id, contado_en);

-- Personas (además de los administradores) que pueden aprobar conteos que no cuadran
CREATE TABLE conteo_aprobador (
  usuario_id  uuid PRIMARY KEY REFERENCES usuario (id)
);
