# Modelo de datos · FarmaControl

Entrega del 22 de octubre de 2026. Base de datos PostgreSQL (Neon), expuesta por Hasura GraphQL Engine v2 y consumida solo por el core-service (NestJS).

- Migración: [`infra/hasura/migrations/default/1760800000000_esquema_inicial/up.sql`](../infra/hasura/migrations/default/1760800000000_esquema_inicial/up.sql)
- Datos de ejemplo: [`infra/hasura/seeds/default/1_datos_ejemplo.sql`](../infra/hasura/seeds/default/1_datos_ejemplo.sql)
- Diccionario de datos: [`diccionario-datos.md`](diccionario-datos.md)
- Contrato REST: [`openapi.yaml`](openapi.yaml)

## Diagrama entidad-relación

```mermaid
erDiagram
    USUARIO ||--o{ VENTA : registra
    USUARIO ||--o{ MOVIMIENTO : responsable
    USUARIO ||--o{ DEVOLUCION : registra
    USUARIO ||--o{ FALTANTE : reporta
    USUARIO ||--o{ NOTIFICACION_LEIDA : lee

    PRODUCTO ||--|{ PRODUCTO_PRINCIPIO : contiene
    FORMA_FARMACEUTICA ||--o{ PRODUCTO : "es de"
    PRESENTACION ||--o{ PRODUCTO : "viene en"
    PRINCIPIO_ACTIVO ||--o{ PRODUCTO_PRINCIPIO : "está en"
    PRODUCTO ||--o{ LOTE : tiene
    PRODUCTO ||--o{ VENTA_DETALLE : "se vende en"

    LOTE ||--o{ MOVIMIENTO : "kardex"
    LOTE ||--o{ VENTA_DETALLE : "sale de"
    LOTE ||--o{ DEVOLUCION : "se devuelve"
    LOTE ||--o{ FALTANTE : "se reporta"
    LOTE ||--o| INCIDENTE : "vence en farmacia"

    VENTA ||--|{ VENTA_DETALLE : incluye
    VENTA ||--o{ MOVIMIENTO : genera
    DEVOLUCION ||--|| MOVIMIENTO : genera

    NOTIFICACION ||--o{ NOTIFICACION_LEIDA : "leída por"
    PRODUCTO ||--o{ NOTIFICACION : "sobre"
    LOTE ||--o{ NOTIFICACION : "sobre"

    USUARIO {
        uuid id PK
        text nombre
        text usuario UK
        text password_hash
        text rol "auxiliar | regente | administrador"
        boolean activo
        timestamptz ultimo_ingreso
    }
    CONFIGURACION {
        smallint id PK "siempre 1"
        int dias_aviso_vencimiento "90"
        int dias_cuarentena "30 fijo"
        int dias_plazo_separacion "1"
        int dias_escalar_admin "15"
        int stock_minimo_defecto "10"
    }
    FORMA_FARMACEUTICA {
        uuid id PK
        text nombre UK
        boolean activo
    }
    PRESENTACION {
        uuid id PK
        text nombre UK "Caja, Blíster, Frasco…"
        boolean activo
    }
    PRINCIPIO_ACTIVO {
        uuid id PK
        text nombre UK
    }
    PRODUCTO {
        uuid id PK
        text nombre_comercial
        uuid forma_farmaceutica_id FK
        uuid presentacion_id FK
        int contenido
        text contenido_unidad "und | ml | g"
        text laboratorio
        text registro_invima
        boolean invima_vigente
        varchar ean UK
        int stock_minimo
        numeric precio_venta
        boolean a_la_venta
        text motivo_apagado
        boolean activo
    }
    PRODUCTO_PRINCIPIO {
        uuid producto_id PK,FK
        uuid principio_activo_id PK,FK
        numeric concentracion
        text unidad
    }
    LOTE {
        uuid id PK
        uuid producto_id FK
        text codigo
        date fecha_vencimiento
        int cantidad "saldo en cajas"
        text estado "disponible | cuarentena | vencido | devuelto | agotado"
        date cuarentena_desde
        timestamptz separado_en
        boolean retenido
    }
    VENTA {
        uuid id PK
        int numero UK "comprobante interno"
        timestamptz fecha
        uuid usuario_id FK
        text medio_pago "efectivo | tarjeta | transferencia"
        numeric total
    }
    VENTA_DETALLE {
        uuid id PK
        uuid venta_id FK
        uuid producto_id FK
        uuid lote_id FK "asignado por FEFO"
        int cantidad
        numeric precio_unitario
        numeric subtotal
    }
    MOVIMIENTO {
        uuid id PK
        timestamptz fecha
        text tipo "entrada | salida | ajuste | devolucion"
        uuid lote_id FK
        int cantidad "con signo"
        int saldo_lote
        text documento
        text motivo
        uuid usuario_id FK
        uuid venta_id FK
        uuid devolucion_id FK
    }
    DEVOLUCION {
        uuid id PK
        uuid lote_id FK
        text destino "proveedor | bodega"
        text documento_soporte
        int cantidad
        uuid usuario_id FK
    }
    FALTANTE {
        uuid id PK
        uuid lote_id FK
        uuid reportado_por FK
        text estado "abierto | resuelto"
    }
    INCIDENTE {
        uuid id PK
        uuid lote_id FK,UK
        text estado "abierto | cerrado"
        text acta
    }
    NOTIFICACION {
        uuid id PK
        text tipo
        text rol_destino
        text titulo
        text detalle
        uuid producto_id FK
        uuid lote_id FK
        boolean resuelta
    }
    NOTIFICACION_LEIDA {
        uuid notificacion_id PK,FK
        uuid usuario_id PK,FK
        timestamptz leida_en
    }
```

## Decisiones de diseño

1. **El lote es la unidad de inventario.** El saldo vive en `lote.cantidad` y el stock de un producto se calcula en la vista `v_stock_producto` (solo cuentan como disponibles los lotes en estado `disponible` y no retenidos).
2. **Kardex inmutable.** Cada cambio de saldo inserta una fila en `movimiento` con el saldo del lote resultante. Un trigger impide `UPDATE` y `DELETE`; los errores se corrigen con un ajuste del regente.
3. **Un lote por producto y código.** `UNIQUE (producto_id, codigo)`: si llega el mismo lote con la misma fecha se suman cajas; si la fecha no coincide, el core rechaza la entrada.
4. **FEFO en el core-service.** La venta recibe solo el EAN; el core elige el lote `disponible`, no retenido y con `fecha_vencimiento` más próxima, y guarda ese lote en `venta_detalle`.
5. **Bloqueos de venta.** No se vende si `producto.a_la_venta = false`, si `invima_vigente = false` o si el producto no tiene lotes disponibles (por ejemplo, todos en cuarentena).
6. **Cuarentena automática.** Una tarea diaria del core pasa a `cuarentena` los lotes a 30 días o menos de vencer y a `vencido` los que llegan a su fecha, abriendo un `incidente`. Los avisos escalan según `configuracion`.
7. **Usuarios.** Se desactivan, nunca se borran. Solo puede haber un administrador activo (índice único parcial).
8. **Sin Prisma.** El esquema se versiona con migraciones de Hasura; el core consulta Hasura por GraphQL con el admin secret, que nunca llega al navegador.
9. **Formas y presentaciones editables.** `forma_farmaceutica` y `presentacion` son listas que el regente amplía desde el formulario de producto. La presentación se arma con el empaque más el contenido: «Caja x30», «Frasco x120 ml».
10. **Próximamente.** GS1 DataMatrix y factura electrónica DIAN no tienen tablas todavía; el comprobante interno es `venta.numero`.
