// Lector de códigos de barras en un hilo aparte, para que analizar cada imagen no trabe la pantalla.
// Usa el lector nativo del celular cuando existe (Chrome en Android) y, si no, ZXing en WebAssembly.
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

export interface PedidoLectura { id: number; imagen: ImageBitmap | ImageData }
export interface RespuestaLectura { id: number; codigos: { texto: string; formato: string }[] }

interface Nativo {
  new (o: { formats: string[] }): { detect(f: ImageBitmap | ImageData): Promise<{ rawValue: string; format: string }[]> }
  getSupportedFormats(): Promise<string[]>
}

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']
// Solo los formatos de cajas de medicamentos: menos formatos = lectura más rápida
const OPCIONES: ReaderOptions = {
  formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128'],
  tryHarder: true,
  tryRotate: true,
  tryInvert: false,
  tryDownscale: true,
  maxNumberOfSymbols: 1,
}

/** El WebAssembly (casi 1 MB) solo se descarga en los celulares sin lector nativo. */
let zxing = false
function prepararZxing() {
  if (zxing) return
  zxing = true
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
    fireImmediately: true,
  }).catch(() => {
    // si falla la descarga se reintenta en la primera lectura
  })
}

let nativo: Promise<InstanceType<Nativo> | null> | null = null
function lectorNativo() {
  nativo ??= (async () => {
    const N = (self as unknown as { BarcodeDetector?: Nativo }).BarcodeDetector
    if (N) {
      try {
        const soportados = await N.getSupportedFormats()
        if (soportados.includes('ean_13')) return new N({ formats: FORMATOS.filter((f) => soportados.includes(f)) })
      } catch {
        // se usa ZXing
      }
    }
    prepararZxing()
    return null
  })()
  return nativo
}

let lienzo: OffscreenCanvasRenderingContext2D | null = null
function pixeles(imagen: ImageBitmap | ImageData): ImageData {
  if (imagen instanceof ImageData) return imagen
  const escala = Math.min(1, 960 / Math.max(imagen.width, imagen.height))
  const w = Math.round(imagen.width * escala)
  const h = Math.round(imagen.height * escala)
  lienzo ??= new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
  if (lienzo.canvas.width !== w || lienzo.canvas.height !== h) {
    lienzo.canvas.width = w
    lienzo.canvas.height = h
  }
  lienzo.drawImage(imagen, 0, 0, w, h)
  return lienzo.getImageData(0, 0, w, h)
}

async function leer(imagen: ImageBitmap | ImageData): Promise<RespuestaLectura['codigos']> {
  const detector = await lectorNativo()
  if (detector) {
    try {
      return (await detector.detect(imagen)).map((c) => ({ texto: c.rawValue, formato: c.format }))
    } catch {
      // el lector del sistema falló: de aquí en adelante se usa ZXing
      nativo = Promise.resolve(null)
      prepararZxing()
    }
  }
  const resultados = await readBarcodes(pixeles(imagen), OPCIONES)
  return resultados.filter((r) => r.isValid && r.text).map((r) => ({ texto: r.text, formato: r.format }))
}

self.onmessage = async (e: MessageEvent<PedidoLectura | 'precalentar'>) => {
  if (e.data === 'precalentar') return void lectorNativo()
  const { id, imagen } = e.data
  let codigos: RespuestaLectura['codigos'] = []
  try {
    codigos = await leer(imagen)
  } catch {
    // cuadro que no se pudo analizar: se responde vacío y se sigue con el siguiente
  } finally {
    if ('close' in imagen) imagen.close()
  }
  self.postMessage({ id, codigos } satisfies RespuestaLectura)
}
