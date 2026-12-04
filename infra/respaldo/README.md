# Respaldos de la base de datos

El flujo `.github/workflows/respaldo.yml` corre cada noche (3:17 a. m., hora Colombia) y también
a mano desde **Actions → Respaldo diario de la base de datos → Run workflow**:

1. Copia la base de producción con `pg_dump`.
2. La restaura en una base vacía.
3. Ejecuta `verificar.sql`: cuenta los registros y comprueba que en **cada lote** la suma de sus
   movimientos es igual a su cantidad (kardex cuadrado) y que toda venta tiene sus salidas.
   Si algo no cuadra, el flujo falla y GitHub avisa por correo.
4. Cifra la copia con AES-256 y la guarda como artefacto durante 30 días.

## Configuración (una sola vez)

En GitHub: **Settings → Secrets and variables → Actions → New repository secret**

| Secreto | Valor |
| --- | --- |
| `RESPALDO_DATABASE_URL` | La cadena de conexión de Neon (Dashboard → Connect), con `?sslmode=require`. Mejor un rol de solo lectura. |
| `RESPALDO_CLAVE` | Una frase larga para cifrar. **Guárdala fuera de GitHub**: sin ella la copia no se puede abrir. |

Luego ejecuta el flujo a mano una vez para confirmar que queda en verde.

## Restaurar una copia

```bash
# 1. Descarga el artefacto desde la ejecución en Actions y descomprime el .zip
gpg --decrypt farmacontrol-AAAAMMDD-HHMM.dump.gpg > respaldo.dump
# 2. Restaura en una base nueva (por ejemplo, una rama nueva en Neon)
pg_restore --no-owner --no-privileges --dbname="postgresql://…" respaldo.dump
# 3. Verifica
psql "postgresql://…" -f infra/respaldo/verificar.sql
```

Neon además guarda historial para restaurar a un momento anterior (*point-in-time restore*);
el respaldo diario cubre lo que ese historial no alcanza y queda fuera del proveedor.
