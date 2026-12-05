-- FarmaControl · droguerías que atienden las 24 horas toman la temperatura en tres jornadas (mañana, tarde y noche).
ALTER TABLE configuracion ADD COLUMN opera_24h boolean NOT NULL DEFAULT false;
