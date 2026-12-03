// Detector de códigos de barras compartido por el escáner en vivo y la lectura desde fotos.
// Usa el BarcodeDetector nativo del navegador cuando existe (Chrome en Android) y, si no,
// el mismo detector compilado a WebAssembly (iPhone y otros).
import { BarcodeDetector as Ponyfill, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

// El .wasm se sirve desde la propia app, no desde un CDN
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
})

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

export interface Detector {
  detect(fuente: ImageBitmapSource | CanvasImageSource): Promise<{ rawValue: string; format: string }[]>
}

let detectorCompartido: Promise<Detector> | null = null

export function crearDetector(): Promise<Detector> {
  detectorCompartido ??= (async () => {
    const Nativo = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
    if (Nativo) {
      try {
        const soportados = await Nativo.getSupportedFormats()
        if (soportados.includes('ean_13')) return new Nativo({ formats: FORMATOS.filter((f) => soportados.includes(f)) })
      } catch {
        // se usa el detector en WebAssembly
      }
    }
    return new Ponyfill({ formats: FORMATOS as never }) as unknown as Detector
  })()
  return detectorCompartido
}

/** Dígito de control GS1: descarta lecturas parciales o borrosas de EAN/UPC. */
export function eanValido(codigo: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(codigo)) return false
  const d = codigo.split('').map(Number)
  const control = d.pop()!
  const suma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (suma % 10)) % 10 === control
}

/**
 * Busca un EAN/UPC válido en las fotos de la caja, en el propio celular.
 * Devuelve el primero con dígito de control correcto, o null si ninguna foto lo muestra legible.
 */
export async function leerCodigoEnFotos(fotos: readonly Blob[]): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null
  try {
    const detector = await crearDetector()
    for (const foto of fotos) {
      let imagen: ImageBitmap | null = null
      try {
        imagen = await createImageBitmap(foto)
        const codigos = await detector.detect(imagen)
        const valido = codigos.map((c) => c.rawValue.trim()).find((c) => eanValido(c))
        if (valido) return valido
      } catch {
        // foto ilegible para el detector: se prueba la siguiente
      } finally {
        imagen?.close()
      }
    }
  } catch {
    // sin detector disponible: el código se sigue pudiendo escanear o escribir
  }
  return null
}
