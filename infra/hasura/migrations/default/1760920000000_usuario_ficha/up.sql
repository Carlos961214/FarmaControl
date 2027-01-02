-- FarmaControl · datos del carnet de cada persona (cédula, nacimiento, sangre, EPS, ARL, emergencia...).
-- Datos personales: solo los devuelve la lista de usuarios del administrador, nunca la sincronización.
ALTER TABLE usuario ADD COLUMN ficha jsonb;
