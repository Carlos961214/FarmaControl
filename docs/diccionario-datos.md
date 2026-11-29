# Diccionario de datos · FarmaControl

Convenciones: claves primarias `uuid` generadas con `gen_random_uuid()`; fechas con zona horaria (`timestamptz`); cantidades en **cajas** (enteros); precios en pesos colombianos con IVA incluido (`numeric(12,2)`). Los valores cerrados se validan con `CHECK`.

## usuario
Personas que ingresan a la aplicación. Se desactivan, no se borran.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| nombre | text | No | | Nombre completo |
| usuario | text | No | | Nombre de ingreso. Único |
| password_hash | text | No | | Contraseña cifrada con bcrypt |
| rol | text | No | | `auxiliar`, `regente` o `administrador`. Solo un administrador activo |
| activo | boolean | No | true | Falso = desactivado, no puede ingresar |
| debe_cambiar_password | boolean | No | true | Obliga a cambiar la contraseña temporal |
| ultimo_ingreso | timestamptz | Sí | | Último inicio de sesión |
| created_at / updated_at | timestamptz | No | now() | Auditoría |

## configuracion
Una sola fila (`id = 1`) con los parámetros que edita el administrador.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | smallint | No | 1 | Siempre 1 |
| nombre_drogueria | text | No | Droguería San Rafael | Se muestra en menú y comprobante |
| dias_aviso_vencimiento | integer | No | 90 | Días antes del vencimiento en que aparece el aviso (> 30) |
| dias_cuarentena | integer | No | 30 | Días antes del vencimiento en que el lote se bloquea. Fijo por regla INVIMA |
| dias_plazo_separacion | integer | No | 1 | Días que tiene el auxiliar para separar físicamente un lote en cuarentena |
| dias_escalar_admin | integer | No | 15 | Si faltan estos días y no se ha devuelto, se avisa al administrador |
| stock_minimo_defecto | integer | No | 10 | Stock mínimo sugerido para productos nuevos |
| updated_at | timestamptz | No | now() | Última modificación |

## principio_activo
| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| nombre | text | No | | Nombre genérico en minúscula (p. ej. `acetaminofén`). Único |

## forma_farmaceutica
Lista de formas farmacéuticas. El regente agrega nuevas desde el formulario de producto; no se borran, se desactivan.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| nombre | text | No | | Tableta, Cápsula, Jarabe… Único sin distinguir mayúsculas |
| activo | boolean | No | true | Falso = ya no aparece para productos nuevos |

## presentacion
Lista de empaques (Caja, Blíster, Frasco, Sobre, Tubo, Ampolla…). El regente agrega nuevos desde el formulario de producto.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| nombre | text | No | | Nombre del empaque. Único sin distinguir mayúsculas |
| activo | boolean | No | true | Falso = ya no aparece para productos nuevos |

## producto
Catálogo. Lo crea y edita el regente.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| nombre_comercial | text | No | | Nombre en la caja |
| forma_farmaceutica_id | uuid | No | | FK a `forma_farmaceutica` (Tableta, Cápsula, Jarabe…) |
| presentacion_id | uuid | No | | FK a `presentacion`: el empaque (Caja, Blíster, Frasco…) |
| contenido | integer | No | | Cuánto trae el empaque (> 0). Con `presentacion` forma «Caja x30» |
| contenido_unidad | text | No | und | `und` (unidades), `ml` o `g` |
| laboratorio | text | No | | Fabricante o titular |
| registro_invima | text | No | | Número del registro sanitario |
| invima_vigente | boolean | No | true | Interruptor «Registro INVIMA vigente». Falso bloquea la venta |
| ean | varchar(14) | No | | Código de barras de la caja (8 a 14 dígitos). Único |
| stock_minimo | integer | No | 10 | Por debajo se genera aviso de stock bajo |
| precio_venta | numeric(12,2) | No | | Precio por caja, IVA incluido (> 0) |
| a_la_venta | boolean | No | true | Interruptor «A la venta». Falso bloquea la venta |
| motivo_apagado | text | Sí | | Obligatorio si `a_la_venta` es falso: `retiro_laboratorio`, `alerta_sanitaria`, `revision_calidad`, `otro` |
| motivo_apagado_detalle | text | Sí | | Texto libre cuando el motivo es `otro` |
| imagen_url | text | Sí | | Foto de la caja |
| activo | boolean | No | true | Un producto con movimientos se desactiva, no se borra |
| created_at / updated_at | timestamptz | No | now() | Auditoría |

## producto_principio
Principios activos de cada producto (al menos uno).

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| producto_id | uuid | No | FK a `producto`. Parte de la PK |
| principio_activo_id | uuid | No | FK a `principio_activo`. Parte de la PK |
| concentracion | numeric(10,3) | No | Cantidad (> 0) |
| unidad | text | No | `mg`, `g`, `mcg`, `ml`, `mg/5 ml`, `UI`, `%` |

## lote
Existencias de un producto con un mismo código de lote y fecha de vencimiento.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| producto_id | uuid | No | | FK a `producto` |
| codigo | text | No | | Código de lote impreso en la caja. Único por producto |
| fecha_vencimiento | date | No | | Fecha de vencimiento |
| cantidad | integer | No | 0 | Saldo actual en cajas (≥ 0) |
| estado | text | No | disponible | `disponible`, `cuarentena` (≤ 30 días), `vencido`, `devuelto`, `agotado` |
| cuarentena_desde | date | Sí | | Fecha en que entró en cuarentena |
| separado_en | timestamptz | Sí | | Cuándo el auxiliar confirmó la separación física |
| separado_por | uuid | Sí | | FK a `usuario` que separó |
| retenido | boolean | No | false | Faltante reportado: FEFO lo salta hasta el conteo del regente |
| created_at / updated_at | timestamptz | No | now() | Auditoría |

## venta
Cabecera de la venta y comprobante interno.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| numero | integer | No | secuencia | Número del comprobante interno. Único |
| fecha | timestamptz | No | now() | Fecha y hora |
| usuario_id | uuid | No | | FK a `usuario` que vendió |
| medio_pago | text | No | | `efectivo`, `tarjeta`, `transferencia` |
| total | numeric(12,2) | No | | Suma de subtotales |

## venta_detalle
| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | uuid | No | Identificador |
| venta_id | uuid | No | FK a `venta` |
| producto_id | uuid | No | FK a `producto` |
| lote_id | uuid | No | FK a `lote` asignado por FEFO |
| cantidad | integer | No | Cajas (> 0) |
| precio_unitario | numeric(12,2) | No | Precio por caja al momento de la venta |
| subtotal | numeric(12,2) | No | `cantidad × precio_unitario` (validado) |

## movimiento (kardex)
Registro inmutable de todo cambio de saldo. Un trigger impide editar o borrar.

| Campo | Tipo | Nulo | Por defecto | Descripción |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | Identificador |
| fecha | timestamptz | No | now() | Fecha y hora |
| tipo | text | No | | `entrada` (+), `salida` (−), `ajuste` (±, exige motivo), `devolucion` (−) |
| lote_id | uuid | No | | FK a `lote` |
| cantidad | integer | No | | Cajas con signo, distinta de 0 |
| saldo_lote | integer | No | | Saldo del lote después del movimiento |
| documento | text | Sí | | Factura, acta, comprobante o nota de soporte |
| motivo | text | Sí | | Recepción, Dispensación, Caja dañada, etc. |
| usuario_id | uuid | No | | FK a `usuario` responsable |
| venta_id | uuid | Sí | | FK a `venta` cuando es salida por venta |
| devolucion_id | uuid | Sí | | FK a `devolucion` cuando es devolución |

## devolucion
Salida de un lote en cuarentena o vencido hacia el proveedor o la bodega.

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | uuid | No | Identificador |
| lote_id | uuid | No | FK a `lote` |
| destino | text | No | `proveedor` o `bodega` |
| documento_soporte | text | No | Nota crédito, remisión, etc. |
| cantidad | integer | No | Cajas devueltas (> 0) |
| fecha | timestamptz | No | Fecha y hora (por defecto now()) |
| usuario_id | uuid | No | FK a `usuario` (regente) |

## faltante
Reporte del auxiliar cuando no encuentra cajas del lote que indica FEFO.

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | uuid | No | Identificador |
| lote_id | uuid | No | FK a `lote` |
| reportado_por | uuid | No | FK a `usuario` |
| reportado_en | timestamptz | No | Fecha y hora |
| estado | text | No | `abierto` o `resuelto` |
| resuelto_por | uuid | Sí | FK a `usuario` (regente que contó) |
| resuelto_en | timestamptz | Sí | Fecha del conteo |

## incidente
Se abre cuando un lote llega a su fecha de vencimiento dentro de la farmacia.

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | uuid | No | Identificador |
| lote_id | uuid | No | FK a `lote`. Único |
| abierto_en | timestamptz | No | Fecha de apertura |
| estado | text | No | `abierto` o `cerrado` |
| acta | text | Sí | Obligatoria para cerrar |
| cerrado_por | uuid | Sí | FK a `usuario` (administrador) |
| cerrado_en | timestamptz | Sí | Fecha de cierre |

## notificacion
Avisos de la campana, dirigidos a un rol.

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| id | uuid | No | Identificador |
| tipo | text | No | `vence_pronto`, `cuarentena`, `sin_separar`, `devolucion_pendiente`, `vencido`, `stock_bajo`, `sin_stock`, `faltante` |
| rol_destino | text | No | Rol que lo ve |
| titulo | text | No | Línea principal |
| detalle | text | No | Qué hacer |
| producto_id | uuid | Sí | FK a `producto` |
| lote_id | uuid | Sí | FK a `lote` |
| creada_en | timestamptz | No | Fecha de creación |
| resuelta | boolean | No | Deja de mostrarse cuando la causa se resuelve |

## notificacion_leida
| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| notificacion_id | uuid | No | FK a `notificacion`. Parte de la PK |
| usuario_id | uuid | No | FK a `usuario`. Parte de la PK |
| leida_en | timestamptz | No | Cuándo la marcó como leída |

## v_stock_producto (vista)
| Campo | Tipo | Descripción |
|---|---|---|
| producto_id | uuid | Producto |
| disponibles | integer | Cajas en lotes `disponible` y no retenidos (lo que se puede vender) |
| en_cuarentena | integer | Cajas en lotes `cuarentena` |
| total | integer | Cajas físicamente en la farmacia (disponible + cuarentena + vencido) |
| stock_minimo | integer | Copia de `producto.stock_minimo` para comparar |
