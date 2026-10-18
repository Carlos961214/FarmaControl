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

- **web-app**: las 13 pantallas de los mockups (Ingreso, Modo, Inicio, Vender, Entrada, Stickers, Catálogo, Nuevo producto, Inventario con kardex, Historial, Cuarentena, Ajustes, Usuarios) funcionando con un backend simulado en memoria (`src/api/store.ts`) que ya aplica las reglas: FEFO, bloqueos de venta, cuarentena, kardex inmutable. Al recargar la página los datos vuelven al ejemplo.
- **core-service**: esqueleto NestJS con `/api/health` y cliente Hasura. Falta implementar los endpoints de `docs/openapi.yaml`.
- **infra/hasura**: migración inicial, metadata y datos de ejemplo.

### Usuarios de prueba

| Usuario | Rol |
|---|---|
| `apineda` | Auxiliar |
| `cfonseca` | Regente |
| `arueda` | Administrador |

Contraseña de prueba para todos: `Farma2026*` (solo desarrollo).

## Cómo correrlo

```bash
npm run install:all
cp apps/core-service/.env.example apps/core-service/.env
cp apps/web-app/.env.example apps/web-app/.env
npm run dev:core   # http://localhost:3000/api/health
npm run dev:web    # http://localhost:5173
```
