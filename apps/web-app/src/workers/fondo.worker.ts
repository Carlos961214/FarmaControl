// Quita el fondo de una foto de producto y lo deja blanco. Todo ocurre en el celular: la foto
// no sale a ningún servicio. Va en un hilo aparte porque el análisis tarda unos segundos.
import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

const LADO_MODELO = 320
const LADO_FINAL = 600

ort.env.wasm.wasmPaths = { wasm: wasmUrl }
ort.env.wasm.numThreads = 1

let sesion: Promise<ort.InferenceSession> | null = null
function cargar() {
  sesion ??= ort.InferenceSession.create('/modelos/silueta.onnx', { executionProviders: ['wasm'] })
    .catch((e: unknown) => { sesion = null; throw e })
  return sesion
}

async function limpiar(foto: ImageBitmap): Promise<Blob | null> {
  const s = await cargar()
  const { width: w, height: h } = foto

  const chico = new OffscreenCanvas(LADO_MODELO, LADO_MODELO).getContext('2d', { willReadFrequently: true })!
  chico.drawImage(foto, 0, 0, LADO_MODELO, LADO_MODELO)
  const px = chico.getImageData(0, 0, LADO_MODELO, LADO_MODELO).data
  const n = LADO_MODELO * LADO_MODELO
  let max = 1
  for (let i = 0; i < n; i++) max = Math.max(max, px[i * 4], px[i * 4 + 1], px[i * 4 + 2])
  const entrada = new Float32Array(n * 3)
  const media = [0.485, 0.456, 0.406]
  const desv = [0.229, 0.224, 0.225]
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) entrada[c * n + i] = (px[i * 4 + c] / max - media[c]) / desv[c]

  const salidas = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', entrada, [1, 3, LADO_MODELO, LADO_MODELO]) })
  const y = salidas[s.outputNames[0]].data as Float32Array
  let bajo = Infinity
  let alto = -Infinity
  for (let i = 0; i < n; i++) { bajo = Math.min(bajo, y[i]); alto = Math.max(alto, y[i]) }

  // Máscara: lo dudoso se vuelve borde suave; lo claramente fondo desaparece
  const mascara = new ImageData(LADO_MODELO, LADO_MODELO)
  let x0 = LADO_MODELO, y0 = LADO_MODELO, x1 = -1, y1 = -1, dentro = 0
  for (let i = 0; i < n; i++) {
    const v = ((y[i] - bajo) / (alto - bajo || 1)) * 255
    mascara.data[i * 4 + 3] = v < 40 ? 0 : v > 210 ? 255 : (v - 40) * 1.5
    if (v > 128) {
      const x = i % LADO_MODELO
      const fila = (i / LADO_MODELO) | 0
      dentro++
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, fila); y1 = Math.max(y1, fila)
    }
  }
  // Si no se reconoce un producto, se deja la foto como está
  if (dentro < n * 0.04) return null

  const forma = new OffscreenCanvas(LADO_MODELO, LADO_MODELO)
  forma.getContext('2d')!.putImageData(mascara, 0, 0)
  const recorte = new OffscreenCanvas(w, h)
  const r = recorte.getContext('2d')!
  r.drawImage(foto, 0, 0)
  r.globalCompositeOperation = 'destination-in'
  r.imageSmoothingQuality = 'high'
  r.drawImage(forma, 0, 0, w, h)

  // El producto queda centrado en un cuadrado blanco, con un margen parejo
  const sx = (x0 / LADO_MODELO) * w
  const sy = (y0 / LADO_MODELO) * h
  const sw = ((x1 - x0 + 1) / LADO_MODELO) * w
  const sh = ((y1 - y0 + 1) / LADO_MODELO) * h
  const lado = Math.round(Math.min(LADO_FINAL, Math.max(sw, sh) * 1.12))
  const k = lado / (Math.max(sw, sh) * 1.12)
  const final = new OffscreenCanvas(lado, lado)
  const f = final.getContext('2d')!
  f.fillStyle = '#fff'
  f.fillRect(0, 0, lado, lado)
  f.imageSmoothingQuality = 'high'
  f.drawImage(recorte, sx, sy, sw, sh, (lado - sw * k) / 2, (lado - sh * k) / 2, sw * k, sh * k)
  return final.convertToBlob({ type: 'image/jpeg', quality: 0.88 })
}

self.onmessage = async (e: MessageEvent<{ id: number; foto: ImageBitmap }>) => {
  const { id, foto } = e.data
  try {
    self.postMessage({ id, blob: await limpiar(foto) })
  } catch (err) {
    self.postMessage({ id, error: String((err as Error).message ?? err) })
  } finally {
    foto.close()
  }
}
