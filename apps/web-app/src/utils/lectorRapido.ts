// Motor del escáner de cámara.
// - Con lector nativo (Chrome en Android) se usa ese: corre en el sistema y es el más rápido.
// - Sin él (iPhone y otros) se usa ZXing en un Web Worker, para no trabar la pantalla.
// En ambos casos se analiza un recorte del centro del video (donde está el marco) en
// resolución completa y, de forma alterna, el cuadro entero reducido: así se leen tanto los
// códigos pequeños como los que ocupan media pantalla.
import { crearDetector, eanValido, type Detector } from './codigoBarras'

export interface Lectura { codigo: string; formato: string }

type Lector = (video: HTMLVideoElement, completo: boolean) => Promise<Lectura[]>

let worker: Worker | null = null
let workerFallo = false
let siguienteId = 1
const pendientes = new Map<number, (r: Lectura[] | null) => void>()

function obtenerWorker(): Worker | null {
  if (workerFallo || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('../workers/lectorCodigos.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; codigos: { texto: string; formato: string }[]; error?: boolean }>) => {
      const resolver = pendientes.get(e.data.id)
      pendientes.delete(e.data.id)
      resolver?.(e.data.codigos.map((c) => ({ codigo: c.texto, formato: c.formato })))
    }
    worker.onerror = () => {
      workerFallo = true
      worker?.terminate()
      worker = null
      pendientes.forEach((r) => r(null))
      pendientes.clear()
    }
    return worker
  } catch {
    workerFallo = true
    return null
  }
}

function tieneNativo(): boolean {
  return typeof (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector === 'function'
}

/** Carga el lector antes de abrir la cámara, para que el primer escaneo no espere descargas. */
export function precalentarLector(): void {
  if (tieneNativo()) {
    void crearDetector().catch(() => {})
    return
  }
  obtenerWorker()?.postMessage('precalentar')
}

const lienzoCpu = typeof document !== 'undefined' ? document.createElement('canvas') : null
const ctxCpu = lienzoCpu?.getContext('2d', { willReadFrequently: true }) ?? null
// Para el lector nativo no hace falta leer píxeles en JS: un lienzo con aceleración evita copiar cada cuadro a la CPU
const lienzoNativo = typeof document !== 'undefined' ? document.createElement('canvas') : null
const ctxNativo = lienzoNativo?.getContext('2d') ?? null

/** Recorte del video: centro (zona del marco) a resolución real, o cuadro entero reducido. */
function cuadro(video: HTMLVideoElement, completo: boolean, nativo = false, maximo = 960): HTMLCanvasElement | null {
  const lienzo = nativo ? lienzoNativo : lienzoCpu
  const ctx = nativo ? ctxNativo : ctxCpu
  if (!lienzo || !ctx) return null
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) return null
  let sx = 0, sy = 0, sw = w, sh = h
  if (!completo) {
    // Cuadrado central del 70 % del lado corto: cabe un código horizontal o vertical
    const lado = Math.round(Math.min(w, h) * 0.7)
    sw = Math.min(w, Math.round(lado * 1.35))
    sh = lado
    sx = Math.round((w - sw) / 2)
    sy = Math.round((h - sh) / 2)
  }
  const escala = Math.min(1, maximo / Math.max(sw, sh))
  const dw = Math.round(sw * escala)
  const dh = Math.round(sh * escala)
  if (lienzo.width !== dw || lienzo.height !== dh) {
    lienzo.width = dw
    lienzo.height = dh
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh)
  return lienzo
}

async function lectorNativo(): Promise<Lector> {
  const detector: Detector = await crearDetector()
  return async (video, completo) => {
    const fuente = completo ? video : cuadro(video, false, true, 800) ?? video
    const r = await detector.detect(fuente)
    return r.map((c) => ({ codigo: c.rawValue, formato: c.format }))
  }
}

function lectorWorker(w: Worker): Lector {
  return (video, completo) => {
    const c = cuadro(video, completo)
    if (!c || !ctxCpu) return Promise.resolve([])
    const imagen = ctxCpu.getImageData(0, 0, c.width, c.height)
    const id = siguienteId++
    return new Promise<Lectura[]>((resolve, reject) => {
      const limite = window.setTimeout(() => {
        pendientes.delete(id)
        resolve([])
      }, 1500)
      pendientes.set(id, (r) => {
        window.clearTimeout(limite)
        if (r === null) reject(new Error('worker'))
        else resolve(r)
      })
      w.postMessage({ id, imagen }, [imagen.data.buffer])
    })
  }
}

/** Devuelve el mejor lector disponible en este navegador. */
export async function crearLector(): Promise<Lector> {
  if (tieneNativo()) {
    try {
      return await lectorNativo()
    } catch {
      // se usa ZXing
    }
  }
  const w = obtenerWorker()
  if (w) {
    const enWorker = lectorWorker(w)
    let respaldo: Lector | null = null
    // Si el worker deja de funcionar se cae al detector en el hilo principal
    return async (video, completo) => {
      if (!workerFallo) {
        try {
          return await enWorker(video, completo)
        } catch {
          // continúa con el respaldo
        }
      }
      respaldo ??= await lectorNativo()
      return respaldo(video, completo)
    }
  }
  return lectorNativo()
}

/** Un código sirve si es EAN/UPC con dígito de control correcto, o Code 128 con contenido. */
export function codigoAceptable(l: Lectura): string | null {
  const codigo = l.codigo.trim()
  if (!codigo) return null
  if (/code.?128/i.test(l.formato)) return codigo
  return eanValido(codigo) ? codigo : null
}
