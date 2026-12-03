// Lector de códigos de barras en un hilo aparte: el análisis con WebAssembly no traba la
// cámara ni la pantalla mientras se escanea (iPhone y navegadores sin lector nativo).
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
  fireImmediately: true,
}).catch(() => {
  // si falla la descarga se reintenta en la primera lectura
})

// Solo los formatos de cajas de medicamentos: menos formatos = lectura más rápida
const OPCIONES: ReaderOptions = {
  formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128'],
  tryHarder: true,
  tryRotate: true,
  tryInvert: false,
  tryDownscale: true,
  maxNumberOfSymbols: 1,
}

export interface PedidoLectura { id: number; imagen: ImageData }
export interface RespuestaLectura { id: number; codigos: { texto: string; formato: string }[]; error?: boolean }

self.onmessage = async (e: MessageEvent<PedidoLectura | 'precalentar'>) => {
  if (e.data === 'precalentar') return
  const { id, imagen } = e.data
  try {
    const resultados = await readBarcodes(imagen, OPCIONES)
    const codigos = resultados.filter((r) => r.isValid && r.text).map((r) => ({ texto: r.text, formato: r.format }))
    self.postMessage({ id, codigos } satisfies RespuestaLectura)
  } catch {
    self.postMessage({ id, codigos: [], error: true } satisfies RespuestaLectura)
  }
}
