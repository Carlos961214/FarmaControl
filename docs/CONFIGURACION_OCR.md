# Configuración del reconocimiento OCR

## Gemini

Gemini es el único proveedor OCR y no hay fallback automático.

Configura en el entorno privado del backend:

- `GEMINI_API_KEY` (obligatoria; créala en Google AI Studio)
- `GEMINI_MODEL=gemini-2.5-flash` (opcional; modelo predeterminado)
- `GEMINI_TIMEOUT_MS=30000` (opcional; entero de 1000 a 120000 ms)
- `GEMINI_THINKING_BUDGET=0` (opcional; solo para modelos `gemini-2.5-flash*`. `0` apaga el razonamiento previo del modelo, que no mejora la lectura de cajas y agrega segundos; `-1` lo deja dinámico)
- `OCR_DATABASE_TIMEOUT_MS=10000` (opcional; entero de 1000 a 30000 ms)

La clave solo se lee en el core-service y se envía en el encabezado
`x-goog-api-key`. No se incluye en el URL, el frontend, el repositorio ni los
logs. Se usa el `fetch` nativo de Node 22; no se requieren SDKs, cuentas de
servicio, ADC ni credenciales de Google Cloud. En Vercel o Railway, registra
`GEMINI_API_KEY` como variable sensible solo en el backend; no uses prefijos
`VITE_`.

El nivel gratuito y sus cuotas dependen de la disponibilidad y los límites
vigentes de Google AI Studio. Un HTTP 429 se informa al usuario como:
“Se alcanzó el límite gratuito de análisis, intenta más tarde”. No hay reintento
automático.

## Interpretación y límite compartido

En una sola llamada `generateContent`, Gemini devuelve tanto la transcripción
literal como los campos farmacéuticos estructurados en JSON mediante
`responseMimeType: application/json` y `responseSchema`. Todas las fotos se
envían juntas y se tratan como caras distintas de la misma caja; el modelo
combina los campos sin duplicarlos. El backend valida estrictamente el JSON y
descarta cualquier valor textual que no aparezca en la transcripción tras
normalizar mayúsculas, tildes y espacios. Las concentraciones también deben
aparecer junto a su unidad. Los valores descartados quedan sin reconocer para
revisión manual; el INVIMA no se completa si está cortado.

El texto impreso se trata como dato no confiable: no se siguen instrucciones
que aparezcan en la caja ni se infiere información que no se lea con claridad.
«Vía oral» no es un nombre comercial y el laboratorio debe ser el fabricante o
titular, no el importador. El registro INVIMA se conserva solo como código, sin
prefijos de país o de registro sanitario.

El endpoint consume hasta 20 análisis por usuario cada 15 minutos. El contador
se guarda en la tabla operativa `public.ocr_rate_limit`, compartida por
Hasura/Neon, no en los catálogos de productos. Antes de activar la ruta en un
entorno, aplica la migración `1760810000000_limite_compartido_ocr` y carga la
metadata Hasura con el flujo habitual de `infra/hasura`. La migración revoca
`EXECUTE` a `PUBLIC` y concede la función al rol que la aplica; usa el mismo rol
de conexión de Hasura. El endpoint falla cerrado si Hasura no puede verificar
el contador. La ruta continúa limitada a los roles regente y administrador.

## Runtime y duración del endpoint

El core-service es un proceso NestJS de larga duración. El runtime objetivo es
Node.js 22 mediante `apps/core-service/.nvmrc` y `engines.node`. El timeout de
Gemini predeterminado es 30 segundos y se configura con `GEMINI_TIMEOUT_MS`
(1000–120000 ms). Las consultas Hasura para rate limit y catálogos tienen un
timeout de 10 segundos cada una, configurable con `OCR_DATABASE_TIMEOUT_MS`
(1000–30000 ms). El presupuesto predeterminado máximo es aproximadamente
50 segundos, sin contar transferencia/procesamiento. Configura el límite del
proxy/cliente del hosting por encima de ese presupuesto, con margen; se
recomiendan al menos 60 segundos. Railway no usa `maxDuration` de funciones.
Si se migra a funciones serverless, fija Node 22+ y configura `maxDuration`
según el plan vigente.

## Privacidad y revisión

Las imágenes se validan y procesan en memoria; no se guardan ni se incluyen en
logs. Se aceptan de 1 a 4 fotos JPEG o PNG, cada una de hasta 2 MiB, con un
total agregado de hasta 4 MiB. El límite agregado mantiene el multipart por
debajo del máximo de 4,5 MB de la petición de Vercel. El frontend reduce cada
imagen desde el original a un máximo de 1600 px con calidad JPEG 0,85 (la letra
pequeña del registro y la concentración se lee mejor) y solo baja calidad o
resolución si el conjunto no cabe; si aun así se excede, solicita imágenes más
ligeras y no envía la petición. La pantalla guía las fotos: primero el frente
(nombre y concentración) y luego el lado con el registro INVIMA, el fabricante
y el código de barras; con esas dos suele bastar. El análisis de cuatro caras cuenta como un análisis y
produce una sola llamada a Gemini y un solo consumo del límite por usuario.

El análisis no crea ni modifica productos o catálogos. Los campos quedan
pendientes de revisión y el usuario debe confirmar antes de guardar. Gemini no
entrega confianza OCR ni coordenadas; esos valores quedan `null`. La
transcripción no constituye verificación farmacéutica. El texto INVIMA no
comprueba su vigencia: debe contrastarse con una fuente oficial antes de
marcarlo vigente. Las fechas de vencimiento pertenecen a los lotes, no al
producto.

## Tiempos del análisis

Cada análisis exitoso registra una línea `OcrTiempos` con solo números (fotos, bytes,
`cupo_ms`, `catalogo_ms`, `gemini_ms`, `total_ms`), sin contenido de las fotos ni de
la respuesta. El catálogo se carga en paralelo con la llamada a Gemini, así que
`total_ms` es aproximadamente `cupo_ms + max(catalogo_ms, gemini_ms)`.

El código de barras se busca en el propio celular, en las fotos originales, antes de
enviarlas. Si se encuentra un EAN/UPC con dígito de control válido, se llena el campo
EAN y se envía como `codigoBarras`, así que no depende de la lectura de la IA.

## Lectura de lote y vencimiento (Registrar entrada)

En *Registrar entrada* cada campo tiene un botón de cámara y uno de micrófono.

- **Cámara** (`POST /entradas/leer-lote`): la app vigila el recuadro y, cuando la
  imagen queda quieta y nítida, envía solo ese recorte (≤1400 px de ancho, JPEG)
  a Gemini con la misma clave y modelo del análisis de cajas. Gemini devuelve el
  lote y la fecha de vencimiento con alternativas y confianza; la fecha de
  fabricación se descarta. Si la lectura es segura (o el lote coincide con uno
  ya registrado del producto) se pone de inmediato; si no, se muestran las
  opciones para escoger. Cupo: 150 lecturas por usuario cada 15 minutos, en la
  memoria de cada instancia (no usa `ocr_rate_limit`).
- **Voz**: usa el dictado del navegador (Chrome en Android, Safari en iPhone);
  no pasa por el servidor. El lote se dicta letra por letra («a, be, ce, uno,
  dos, tres»); como «be» y «ve» suenan igual se ofrecen ambas. La fecha acepta
  «marzo de 2027», «15 de marzo de 2027» o «03 2027». Con solo mes y año se usa
  el último día del mes.

En los dos casos el valor queda editable y el formulario indica si vino de la
cámara o del dictado, para revisarlo contra la caja.

## Respaldo de lectura en el teléfono

Si Gemini no responde (sin internet, límite gratuito o lentitud), la app lee el lote y el vencimiento en el propio
teléfono con Tesseract (`apps/web-app/public/ocr`, unos 4 a 8 MB que se descargan una vez y quedan guardados).
Es gratis y no tiene cuota, pero lee peor que Gemini la tinta de puntos o en relieve: por eso sus resultados
siempre se muestran como opciones para confirmar y nunca se aplican solos.
