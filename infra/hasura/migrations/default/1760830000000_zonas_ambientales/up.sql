-- FarmaControl · zonas de temperatura y humedad (varias neveras y áreas, cada una con nombre y rango).

CREATE TABLE zona_ambiental (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       text NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 60),
  tipo         text NOT NULL CHECK (tipo IN ('ambiente', 'nevera')),
  temp_min     numeric(4,1) NOT NULL,
  temp_max     numeric(4,1) NOT NULL,
  humedad_min  numeric(4,1),
  humedad_max  numeric(4,1),
  activa       boolean NOT NULL DEFAULT true,
  orden        integer NOT NULL DEFAULT 0,
  creada_en    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zona_rango_temp CHECK (temp_min < temp_max),
  CONSTRAINT zona_rango_humedad CHECK (
    tipo = 'nevera' OR (humedad_min IS NOT NULL AND humedad_max IS NOT NULL AND humedad_min < humedad_max)
  )
);
CREATE UNIQUE INDEX zona_ambiental_nombre_unico ON zona_ambiental (lower(trim(nombre)));

-- zona_id queda opcional para que el servicio anterior siga funcionando durante el despliegue.
ALTER TABLE registro_ambiental ADD COLUMN zona_id uuid REFERENCES zona_ambiental (id);
CREATE INDEX registro_ambiental_zona ON registro_ambiental (zona_id, fecha DESC);

-- Zonas iniciales a partir de la configuración actual
INSERT INTO zona_ambiental (nombre, tipo, temp_min, temp_max, humedad_min, humedad_max, activa, orden)
SELECT 'Área de almacenamiento', 'ambiente', temp_ambiente_min, temp_ambiente_max, humedad_min, humedad_max, true, 0
FROM configuracion LIMIT 1;

INSERT INTO zona_ambiental (nombre, tipo, temp_min, temp_max, activa, orden)
SELECT 'Nevera', 'nevera', temp_nevera_min, temp_nevera_max,
       (usa_nevera OR EXISTS (SELECT 1 FROM registro_ambiental WHERE area = 'nevera')), 1
FROM configuracion LIMIT 1;

-- Las lecturas ya guardadas se asignan a su zona (la tabla es inmutable: se suspende el bloqueo solo aquí)
ALTER TABLE registro_ambiental DISABLE TRIGGER registro_ambiental_sin_cambios;
UPDATE registro_ambiental r SET zona_id = z.id
FROM zona_ambiental z
WHERE r.zona_id IS NULL AND z.tipo = r.area AND z.orden = CASE r.area WHEN 'ambiente' THEN 0 ELSE 1 END;
ALTER TABLE registro_ambiental ENABLE TRIGGER registro_ambiental_sin_cambios;
