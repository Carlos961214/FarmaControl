ALTER TABLE registro_ambiental
  DROP CONSTRAINT IF EXISTS registro_motivo_si_tardio,
  DROP COLUMN IF EXISTS motivo_tardio,
  DROP COLUMN IF EXISTS tardio,
  DROP COLUMN IF EXISTS registrado_en;
