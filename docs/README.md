# Documentación FarmaControl

| Entrega | Fecha | Artefactos |
|---|---|---|
| Modelo de datos y contratos REST | 22 oct 2026 | Diagrama ER, diccionario de datos, OpenAPI |
| Monorepo + Neon + Hasura | 29 oct 2026 | Repo, BD en Neon, Hasura conectado |
| Login y autorización | 5 nov 2026 | Roles auxiliar, regente, administrador |
| CRUD | 12 nov 2026 | Catálogo, lotes, inventario |
| Reglas de negocio | 19 nov 2026 | FEFO, cuarentena ≤30 días, bloqueos de venta |
| Entrega final | 17 dic 2026 | |

## Entrega 22 oct: modelo de datos y contratos REST

- [Modelo de datos y diagrama ER](modelo-datos.md)
- [Diccionario de datos](diccionario-datos.md)
- [Contrato OpenAPI del core-service](openapi.yaml) (ábrelo en https://editor.swagger.io o con `npx @redocly/cli preview-docs docs/openapi.yaml`)
- Migración y datos de ejemplo en `infra/hasura/`
