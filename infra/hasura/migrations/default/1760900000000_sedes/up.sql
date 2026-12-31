-- FarmaControl · varias sedes de una misma droguería y en cuáles puede trabajar cada persona.
-- Todo es aditivo: el código anterior sigue funcionando con esta migración aplicada.
CREATE TABLE sede (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre     text NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 60),
  activa     boolean NOT NULL DEFAULT true,
  creada_en  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sede_nombre_unico ON sede (lower(trim(nombre)));

-- La sede actual: a ella pertenece todo lo registrado hasta hoy
INSERT INTO sede (id, nombre) VALUES ('00000000-0000-4000-8000-000000000001', 'Sede principal');

CREATE TABLE usuario_sede (
  usuario_id  uuid NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
  sede_id     uuid NOT NULL REFERENCES sede (id) ON DELETE CASCADE,
  PRIMARY KEY (usuario_id, sede_id)
);
INSERT INTO usuario_sede (usuario_id, sede_id) SELECT id, '00000000-0000-4000-8000-000000000001' FROM usuario;
