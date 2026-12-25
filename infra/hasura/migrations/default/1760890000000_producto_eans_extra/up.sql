-- Códigos de barras adicionales de un mismo producto (el principal sigue en producto.ean)
ALTER TABLE producto ADD COLUMN IF NOT EXISTS eans_extra jsonb NOT NULL DEFAULT '[]'::jsonb;
