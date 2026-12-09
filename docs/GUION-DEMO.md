# Guion de demostración (5 minutos)

Recorrido corto para mostrar FarmaControl sin trabarse. Usa los datos de ejemplo
(`infra/hasura/seeds/default/1_datos_ejemplo.sql`). Contraseña de todos los usuarios: `Farma2026*`.

| Usuario | Rol | Para qué usarlo en la demo |
|---|---|---|
| `arueda` | Administrador | Todo: reportes, catálogo, usuarios |
| `cfonseca` | Regente | Cuarentena, control especial, temperatura |
| `apineda` | Auxiliar | Vender y recibir mercancía |

## Antes de empezar (1 minuto)

- Abre la app en el celular e instálala (menú del navegador → «Instalar»). Se abre como una app.
- Entra con `arueda`. La primera vez aparece una guía de 4 pasos; puedes saltarla.
- Si vas a mostrar la lectura con cámara, ten a mano una caja con lote y vencimiento impresos.

## Guion

1. **Inicio (30 s).** «Pendiente de hoy» reúne lo que necesita atención: lotes por separar,
   lecturas pendientes, faltantes y devoluciones. Abajo están las demás secciones.
2. **Vender en dos pasos (1 min).** Toca **Vender** (el botón verde del centro).
   Paso 1: busca «Analgesil» o escanea el código `07701234567897` y agrega 2 cajas.
   Paso 2: **Ir a pagar** → efectivo → escribe lo recibido → **Cobrar**.
   Resalta que sale primero el lote que vence antes (FEFO).
3. **Recibir mercancía (1 min).** **Entrada** → producto → lote y vencimiento
   (con la cámara, dictado por voz o escrito) → cantidad → revisión. El progreso queda fijo arriba.
4. **Sin internet (45 s).** Activa el modo avión y haz otra venta: queda guardada en el teléfono y el aviso
   «1 pendiente por enviar» aparece arriba. Apaga el modo avión: se envía sola.
5. **Inventario y exportar (30 s).** **Inventario** muestra los lotes en orden FEFO con colores por
   vencimiento. Toca **Excel** o **PDF** para descargarlo. Abre un producto para ver su foto y su kardex.
6. **Reportes (30 s).** **Más → Reportes**: ventas de hoy y de la semana, lo más vendido,
   próximos a vencer y stock bajo.
7. **Normativa (30 s).** **Cuarentena** (lotes a 30 días de vencer se bloquean y se devuelven),
   **Control especial** (libro oficial con fórmula médica, exportable a PDF) y
   **Temperatura y humedad** (planilla mensual en PDF).
8. **Detalles que se notan (20 s).** Menú del usuario: modo oscuro, vibración, guía de uso.

## Si algo falla en vivo

- **No lee el lote con la cámara:** acércate, enciende la linterna del lector o usa el micrófono o el
  teclado; el formulario sigue igual.
- **No carga algo:** menú del usuario → «Recargar datos del servidor».
- **Sin señal en el salón:** la app abre con la última copia guardada y vende normal.

## Frases clave para la sustentación

- Cumple con el flujo de una droguería colombiana: FEFO, cuarentena, control especial, temperatura y humedad.
- Funciona sin internet y se sincroniza sola.
- Los datos viven en el servidor (Neon + Hasura); el celular solo guarda una copia para trabajar sin señal.
