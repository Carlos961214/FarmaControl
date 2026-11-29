-- FarmaControl · esquema inicial (MVP, una sede)
-- Los valores cerrados se validan con CHECK para que Hasura los exponga como String.
-- El kardex (movimiento) es de solo inserción: nada se edita ni se borra.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Mantiene updated_at al día
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ───────────── Usuarios y configuración ─────────────

CREATE TABLE usuario (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre          text        NOT NULL,
  usuario         text        NOT NULL UNIQUE,
  password_hash   text        NOT NULL,
  rol             text        NOT NULL CHECK (rol IN ('auxiliar', 'regente', 'administrador')),
  activo          boolean     NOT NULL DEFAULT true,
  debe_cambiar_password boolean NOT NULL DEFAULT true,
  ultimo_ingreso  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
-- Solo puede existir un administrador activo
CREATE UNIQUE INDEX usuario_un_administrador ON usuario (rol) WHERE rol = 'administrador' AND activo;
CREATE TRIGGER usuario_updated_at BEFORE UPDATE ON usuario FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Una sola fila (id = 1) con los parámetros de vencimiento y avisos
CREATE TABLE configuracion (
  id                       smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nombre_drogueria         text     NOT NULL DEFAULT 'Droguería San Rafael',
  dias_aviso_vencimiento   integer  NOT NULL DEFAULT 90 CHECK (dias_aviso_vencimiento > 30),
  dias_cuarentena          integer  NOT NULL DEFAULT 30 CHECK (dias_cuarentena = 30),
  dias_plazo_separacion    integer  NOT NULL DEFAULT 1  CHECK (dias_plazo_separacion >= 1),
  dias_escalar_admin       integer  NOT NULL DEFAULT 15 CHECK (dias_escalar_admin BETWEEN 1 AND 30),
  stock_minimo_defecto     integer  NOT NULL DEFAULT 10 CHECK (stock_minimo_defecto >= 0),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER configuracion_updated_at BEFORE UPDATE ON configuracion FOR EACH ROW EXECUTE FUNCTION set_updated_at();
INSERT INTO configuracion (id) VALUES (1);

-- ───────────── Catálogo ─────────────

CREATE TABLE principio_activo (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre  text NOT NULL UNIQUE
);

-- Listas que el regente amplía desde el formulario de producto
CREATE TABLE forma_farmaceutica (
  id      uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre  text    NOT NULL,
  activo  boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX forma_farmaceutica_nombre ON forma_farmaceutica (lower(nombre));

CREATE TABLE presentacion (
  id      uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre  text    NOT NULL,            -- empaque: Caja, Blíster, Frasco…
  activo  boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX presentacion_nombre ON presentacion (lower(nombre));

CREATE TABLE producto (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_comercial     text          NOT NULL,
  forma_farmaceutica_id uuid         NOT NULL REFERENCES forma_farmaceutica (id),
  presentacion_id      uuid          NOT NULL REFERENCES presentacion (id),
  contenido            integer       NOT NULL CHECK (contenido > 0),     -- cuánto trae el empaque
  contenido_unidad     text          NOT NULL DEFAULT 'und' CHECK (contenido_unidad IN ('und', 'ml', 'g')),
  laboratorio          text          NOT NULL,
  registro_invima      text          NOT NULL,
  invima_vigente       boolean       NOT NULL DEFAULT true,
  ean                  varchar(14)   NOT NULL UNIQUE CHECK (ean ~ '^[0-9]{8,14}$'),
  stock_minimo         integer       NOT NULL DEFAULT 10 CHECK (stock_minimo >= 0),
  precio_venta         numeric(12,2) NOT NULL CHECK (precio_venta > 0),  -- por caja, IVA incluido
  a_la_venta           boolean       NOT NULL DEFAULT true,
  motivo_apagado       text          CHECK (motivo_apagado IN ('retiro_laboratorio', 'alerta_sanitaria', 'revision_calidad', 'otro')),
  motivo_apagado_detalle text,
  imagen_url           text,
  activo               boolean       NOT NULL DEFAULT true,  -- con movimientos se desactiva, no se borra
  created_at           timestamptz   NOT NULL DEFAULT now(),
  updated_at           timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT producto_motivo_si_apagado CHECK (a_la_venta OR motivo_apagado IS NOT NULL)
);
CREATE TRIGGER producto_updated_at BEFORE UPDATE ON producto FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE producto_principio (
  producto_id          uuid NOT NULL REFERENCES producto (id) ON DELETE CASCADE,
  principio_activo_id  uuid NOT NULL REFERENCES principio_activo (id),
  concentracion        numeric(10,3) NOT NULL CHECK (concentracion > 0),
  unidad               text NOT NULL CHECK (unidad IN ('mg', 'g', 'mcg', 'ml', 'mg/5 ml', 'UI', '%')),
  PRIMARY KEY (producto_id, principio_activo_id)
);

-- ───────────── Lotes ─────────────

CREATE TABLE lote (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id        uuid    NOT NULL REFERENCES producto (id),
  codigo             text    NOT NULL,
  fecha_vencimiento  date    NOT NULL,
  cantidad           integer NOT NULL DEFAULT 0 CHECK (cantidad >= 0),   -- saldo actual en cajas
  estado             text    NOT NULL DEFAULT 'disponible'
                     CHECK (estado IN ('disponible', 'cuarentena', 'vencido', 'devuelto', 'agotado')),
  cuarentena_desde   date,
  separado_en        timestamptz,             -- el auxiliar confirmó la separación física
  separado_por       uuid REFERENCES usuario (id),
  retenido           boolean NOT NULL DEFAULT false,  -- faltante reportado: no sale por FEFO hasta el conteo
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (producto_id, codigo)
);
CREATE INDEX lote_fefo ON lote (producto_id, fecha_vencimiento) WHERE estado = 'disponible';
CREATE TRIGGER lote_updated_at BEFORE UPDATE ON lote FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ───────────── Ventas ─────────────

CREATE SEQUENCE venta_numero_seq START 1;

CREATE TABLE venta (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero      integer       NOT NULL UNIQUE DEFAULT nextval('venta_numero_seq'),  -- comprobante interno
  fecha       timestamptz   NOT NULL DEFAULT now(),
  usuario_id  uuid          NOT NULL REFERENCES usuario (id),
  medio_pago  text          NOT NULL CHECK (medio_pago IN ('efectivo', 'tarjeta', 'transferencia')),
  total       numeric(12,2) NOT NULL CHECK (total >= 0)
);

CREATE TABLE venta_detalle (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id         uuid          NOT NULL REFERENCES venta (id) ON DELETE CASCADE,
  producto_id      uuid          NOT NULL REFERENCES producto (id),
  lote_id          uuid          NOT NULL REFERENCES lote (id),
  cantidad         integer       NOT NULL CHECK (cantidad > 0),
  precio_unitario  numeric(12,2) NOT NULL CHECK (precio_unitario > 0),
  subtotal         numeric(12,2) NOT NULL CHECK (subtotal = cantidad * precio_unitario)
);
CREATE INDEX venta_detalle_venta ON venta_detalle (venta_id);

-- ───────────── Devoluciones, faltantes e incidentes ─────────────

CREATE TABLE devolucion (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id             uuid    NOT NULL REFERENCES lote (id),
  destino             text    NOT NULL CHECK (destino IN ('proveedor', 'bodega')),
  documento_soporte   text    NOT NULL,
  cantidad            integer NOT NULL CHECK (cantidad > 0),
  fecha               timestamptz NOT NULL DEFAULT now(),
  usuario_id          uuid    NOT NULL REFERENCES usuario (id)
);

CREATE TABLE faltante (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id        uuid NOT NULL REFERENCES lote (id),
  reportado_por  uuid NOT NULL REFERENCES usuario (id),
  reportado_en   timestamptz NOT NULL DEFAULT now(),
  estado         text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'resuelto')),
  resuelto_por   uuid REFERENCES usuario (id),
  resuelto_en    timestamptz
);

CREATE TABLE incidente (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id      uuid NOT NULL UNIQUE REFERENCES lote (id),   -- un lote vencido en la farmacia
  abierto_en   timestamptz NOT NULL DEFAULT now(),
  estado       text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
  acta         text,
  cerrado_por  uuid REFERENCES usuario (id),
  cerrado_en   timestamptz,
  CONSTRAINT incidente_cierre CHECK (estado = 'abierto' OR (acta IS NOT NULL AND cerrado_por IS NOT NULL))
);

-- ───────────── Kardex ─────────────

CREATE TABLE movimiento (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha           timestamptz NOT NULL DEFAULT now(),
  tipo            text    NOT NULL CHECK (tipo IN ('entrada', 'salida', 'ajuste', 'devolucion')),
  lote_id         uuid    NOT NULL REFERENCES lote (id),
  cantidad        integer NOT NULL CHECK (cantidad <> 0),   -- + entra, − sale
  saldo_lote      integer NOT NULL CHECK (saldo_lote >= 0), -- saldo del lote después del movimiento
  documento       text,                                     -- factura, acta, comprobante, nota
  motivo          text,
  usuario_id      uuid    NOT NULL REFERENCES usuario (id),
  venta_id        uuid    REFERENCES venta (id),
  devolucion_id   uuid    REFERENCES devolucion (id),
  CONSTRAINT movimiento_signo CHECK (
    (tipo = 'entrada' AND cantidad > 0) OR
    (tipo IN ('salida', 'devolucion') AND cantidad < 0) OR
    (tipo = 'ajuste' AND motivo IS NOT NULL)
  )
);
CREATE INDEX movimiento_lote_fecha ON movimiento (lote_id, fecha);
CREATE INDEX movimiento_fecha ON movimiento (fecha);

CREATE OR REPLACE FUNCTION movimiento_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'El kardex no se edita ni se borra: registra un ajuste';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER movimiento_sin_cambios BEFORE UPDATE OR DELETE ON movimiento
  FOR EACH ROW EXECUTE FUNCTION movimiento_inmutable();

-- ───────────── Avisos (campana) ─────────────

CREATE TABLE notificacion (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo         text NOT NULL CHECK (tipo IN ('vence_pronto', 'cuarentena', 'sin_separar', 'devolucion_pendiente',
                                             'vencido', 'stock_bajo', 'sin_stock', 'faltante')),
  rol_destino  text NOT NULL CHECK (rol_destino IN ('auxiliar', 'regente', 'administrador')),
  titulo       text NOT NULL,
  detalle      text NOT NULL,
  producto_id  uuid REFERENCES producto (id),
  lote_id      uuid REFERENCES lote (id),
  creada_en    timestamptz NOT NULL DEFAULT now(),
  resuelta     boolean NOT NULL DEFAULT false
);
CREATE INDEX notificacion_rol_abiertas ON notificacion (rol_destino, creada_en DESC) WHERE NOT resuelta;

CREATE TABLE notificacion_leida (
  notificacion_id  uuid NOT NULL REFERENCES notificacion (id) ON DELETE CASCADE,
  usuario_id       uuid NOT NULL REFERENCES usuario (id),
  leida_en         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notificacion_id, usuario_id)
);

-- ───────────── Vistas ─────────────

-- Existencias por producto: solo cuentan como disponibles los lotes que se pueden vender
CREATE VIEW v_stock_producto AS
SELECT p.id AS producto_id,
       COALESCE(SUM(l.cantidad) FILTER (WHERE l.estado = 'disponible' AND NOT l.retenido), 0)::integer AS disponibles,
       COALESCE(SUM(l.cantidad) FILTER (WHERE l.estado = 'cuarentena'), 0)::integer AS en_cuarentena,
       COALESCE(SUM(l.cantidad) FILTER (WHERE l.estado IN ('disponible', 'cuarentena', 'vencido')), 0)::integer AS total,
       p.stock_minimo
FROM producto p
LEFT JOIN lote l ON l.producto_id = p.id
GROUP BY p.id;
