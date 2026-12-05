-- FarmaControl · lecturas tardías: una lectura que se olvidó tomar puede registrarse después,
-- quedando marcada como tardía, con su motivo y el momento real en que se registró.
ALTER TABLE registro_ambiental
  ADD COLUMN registrado_en timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN tardio        boolean     NOT NULL DEFAULT false,
  ADD COLUMN motivo_tardio text,
  ADD CONSTRAINT registro_motivo_si_tardio CHECK (NOT tardio OR length(trim(motivo_tardio)) > 0);
