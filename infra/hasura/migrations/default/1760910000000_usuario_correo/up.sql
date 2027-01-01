-- FarmaControl · datos opcionales de cada persona: correo de contacto (se ingresa con el usuario, no con el correo)
-- y foto de perfil pequeña (data URL de unos 20 KB).
ALTER TABLE usuario ADD COLUMN correo text;
ALTER TABLE usuario ADD COLUMN foto text;
