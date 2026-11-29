# Configuración del reconocimiento OCR

## Gemini

Gemini es el único proveedor OCR y no hay fallback automático.

Configura en el entorno privado del backend:

- `GEMINI_API_KEY` (obligatoria; créala en Google AI Studio)
- `GEMINI_MODEL=gemini-2.5-flash` (opcional; modelo predeterminado)
- `GEMINI_TIMEOUT_MS=30000` (opcional; entero de 1000 a 120000 ms)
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

Gemini transcribe el texto visible de las fotos; no interpreta los campos
farmacéuticos. La transcripción se entrega al parser determinista existente.
El texto impreso se trata como dato no confiable: no se siguen instrucciones
que aparezcan en la caja ni se infiere información que no se lea con claridad.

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
logs. Cada foto debe ser JPEG o PNG, pesar como máximo 2 MiB y el conjunto no
debe superar 3 MiB. El análisis no crea ni modifica productos o catálogos. Los
campos quedan pendientes de revisión y el usuario debe confirmar antes de
guardar. Gemini no entrega confianza OCR ni coordenadas; esos valores quedan
`null`. La transcripción no constituye verificación farmacéutica. El texto
INVIMA no comprueba su vigencia: debe contrastarse con una fuente oficial antes
de marcarlo vigente. Las fechas de vencimiento pertenecen a los lotes, no al
producto.
