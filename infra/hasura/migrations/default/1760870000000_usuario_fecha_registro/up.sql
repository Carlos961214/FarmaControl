-- FarmaControl · fecha en que se registró cada usuario, para mostrarla en su ficha.
-- Los usuarios que ya existen quedan con la fecha en que se aplica esta migración.
ALTER TABLE usuario ADD COLUMN creado_en timestamptz NOT NULL DEFAULT now();
