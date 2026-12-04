# FarmaControl

Sistema de inventario y ventas para una droguería (una sede). Proyecto SENA.

## Arquitectura

```
React + Material UI (Vercel)  ->  NestJS core-service (Railway)  ->  Hasura GraphQL v2  ->  PostgreSQL (Neon)
```

- El frontend **solo** llama al core-service por REST.
- `HASURA_ADMIN_SECRET` vive únicamente en el backend.
- Sin Prisma: el esquema se maneja con migraciones de Hasura en `infra/hasura`.

## Estructura

```
apps/
  web-app/        React + Vite + Material UI
  core-service/   NestJS (API REST, reglas de negocio)
infra/
  hasura/         migrations, metadata, seeds
docs/             ER, diccionario de datos, OpenAPI
```

## Estado actual

- **web-app**: las pantallas usan REST del core-service; no consultan Hasura ni contienen secretos.
- **core-service**: API NestJS con autenticación y reglas de negocio. El único cliente GraphQL de Hasura vive en `apps/core-service`.
- **infra/hasura**: migración inicial, metadata y datos de ejemplo para PostgreSQL en Neon.

### Usuarios de prueba

Se crean al aplicar los datos de ejemplo:

| Usuario | Rol |
|---|---|
| `apineda` | Auxiliar |
| `cfonseca` | Regente |
| `arueda` | Administrador |

Contraseña de prueba para todos: `Farma2026*` (solo desarrollo).

## Conectar Neon, Hasura y la app

1. En Neon, crea la base de datos y copia su connection string. Conserva `sslmode=require`.
2. Configura Hasura para usar esa cadena como `HASURA_GRAPHQL_DATABASE_URL` y define `HASURA_GRAPHQL_ADMIN_SECRET` con un valor aleatorio privado. En Hasura Cloud, configura ambas variables en los ajustes del proyecto; para Hasura local, copia `infra/hasura/.env.example` a `infra/hasura/.env` y completa los valores antes de iniciar el motor.
3. En `apps/core-service/.env`, configura `HASURA_GRAPHQL_URL` como la URL GraphQL de Hasura más `/v1/graphql`, y `HASURA_ADMIN_SECRET` con el mismo valor de `HASURA_GRAPHQL_ADMIN_SECRET`. Define también un `JWT_SECRET` aleatorio y `CORS_ORIGIN` con el origen de la app. No compartas ni subas estos archivos `.env`.
4. En `apps/web-app/.env`, define `VITE_CORE_API_URL` como la URL REST del core-service, incluyendo `/api`. En producción, usa la URL desplegada del backend; nunca pongas la URL ni el secreto de Hasura en variables `VITE_*`.
5. Con el Hasura CLI configurado para apuntar a tu instancia y su secreto de administrador, aplica desde `infra/hasura`:

   ```powershell
   hasura migrate apply --database-name default
   hasura metadata apply
   hasura seeds apply --database-name default
   ```

   Esto crea el esquema en Neon, registra las tablas y relaciones en Hasura y carga los usuarios de prueba.

## Desarrollo local

Completa los archivos `.env` según los pasos anteriores y asegúrate de que el motor Hasura reciba sus variables de entorno y esté accesible en la URL configurada en `HASURA_GRAPHQL_URL`.

```powershell
Copy-Item infra\hasura\.env.example infra\hasura\.env
Copy-Item apps\core-service\.env.example apps\core-service\.env
Copy-Item apps\web-app\.env.example apps\web-app\.env
npm run install:all
npm run dev:core   # http://localhost:3000/api/health
npm run dev:web    # http://localhost:5173
```

La app sigue el flujo `web-app → core-service → Hasura → Neon`. Si la conexión está lista, inicia sesión con uno de los usuarios semilla; las pantallas cargarán los datos desde la base de datos.

## Actualizar una instalación existente

Cada cambio de base de datos viene como una migración nueva en `infra/hasura/migrations`. Antes de
desplegar una versión nueva, aplica desde `infra/hasura` (contra la instancia de producción):

```powershell
hasura migrate apply --database-name default
hasura metadata apply
```

Las migraciones son aditivas: se pueden aplicar antes de publicar el código nuevo.

## Funciones regulatorias

- **Fórmula médica**: en el catálogo cada producto puede marcarse como *venta bajo fórmula* o *control
  especial*. Al vender, la venta bajo fórmula pide confirmar que se vio la fórmula; el control especial
  exige número y fecha de la fórmula, paciente con documento, médico y registro profesional. El servidor
  lo valida: no se puede cobrar sin esos datos.
- **Control especial** (regente y administrador): libro oficial por medicamento con saldo anterior, cada
  entrada y dispensación con su fórmula, y saldo; informe mensual (saldo anterior, entradas, salidas, saldo
  final, fórmulas). Se descarga en CSV o se imprime.
- **Temperatura y humedad**: registro de mañana y tarde del área de almacenamiento y de la nevera, con
  rangos configurables en *Usuarios y ajustes*. Fuera de rango exige acción correctiva y avisa al regente y
  al administrador. Inicio recuerda las lecturas pendientes del día.

## Operación

- **Sesión**: «Mantener la sesión abierta en este equipo» deja la sesión 7 días (si no, 8 horas y se
  cierra con la pestaña). Desactivar a un usuario o cambiarle el rol cierra sus sesiones en menos de un minuto.
- **Respaldos**: copia diaria verificada y cifrada con GitHub Actions; ver `infra/respaldo/README.md`
  para configurar los secretos y restaurar.
- **Datos**: la app descarga solo lo reciente y luego únicamente los cambios; el historial y el kardex
  completos se consultan paginados en el servidor, así que la app no se vuelve lenta con los años.
