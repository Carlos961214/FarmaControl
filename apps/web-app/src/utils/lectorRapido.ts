// Motor del escáner de cámara.
// Cada imagen se copia sin bloquear (createImageBitmap) y se analiza en un Web Worker, para que
// la pantalla responda mientras se escanea. Si el navegador no permite eso, se analiza aquí mismo.
// Se alterna un recorte del centro del video (donde está el marco) con el cuadro entero: así se
// leen tanto los códigos pequeños como los que ocupan media pantalla.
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
    worker.onmessage = (e: MessageEvent<{ id: number; codigos: { texto: string; formato: string }[] }>) => {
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

/** ¿Se puede pasar la imagen al worker sin copiar sus píxeles en el hilo de la pantalla? */
const sinCopiar = () => typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function'

/** Carga el lector antes de abrir la cámara, para que el primer escaneo no espere descargas. */
export function precalentarLector(): void {
  const w = obtenerWorker()
  if (w) w.postMessage('precalentar')
  else void crearDetector().catch(() => {})
}

const lienzoCpu = typeof document !== 'undefined' ? document.createElement('canvas') : null
const ctxCpu = lienzoCpu?.getContext('2d', { willReadFrequently: true }) ?? null

/** Zona del video que se analiza y tamaño al que se reduce. */
function recorte(video: HTMLVideoElement, completo: boolean, maximo = 960) {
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
  return { sx, sy, sw, sh, dw: Math.round(sw * escala), dh: Math.round(sh * escala) }
}

function cuadro(video: HTMLVideoElement, completo: boolean, maximo = 960): HTMLCanvasElement | null {
  const lienzo = lienzoCpu
  const ctx = ctxCpu
  const r = recorte(video, completo, maximo)
  if (!lienzo || !ctx || !r) return null
  if (lienzo.width !== r.dw || lienzo.height !== r.dh) {
    lienzo.width = r.dw
    lienzo.height = r.dh
  }
  ctx.drawImage(video, r.sx, r.sy, r.sw, r.sh, 0, 0, r.dw, r.dh)
  return lienzo
}

/** La imagen para el worker. Sin createImageBitmap se copian los píxeles aquí (navegadores viejos). */
async function capturar(video: HTMLVideoElement, completo: boolean): Promise<ImageBitmap | ImageData | null> {
  const r = recorte(video, completo)
  if (!r) return null
  if (sinCopiar()) return createImageBitmap(video, r.sx, r.sy, r.sw, r.sh, { resizeWidth: r.dw, resizeHeight: r.dh, resizeQuality: 'medium' })
  const c = cuadro(video, completo)
  return c && ctxCpu ? ctxCpu.getImageData(0, 0, c.width, c.height) : null
}

async function lectorNativo(): Promise<Lector> {
  const detector: Detector = await crearDetector()
  return async (video, completo) => {
    const fuente = completo ? video : cuadro(video, false, 800) ?? video
    const r = await detector.detect(fuente)
    return r.map((c) => ({ codigo: c.rawValue, formato: c.format }))
  }
}

function lectorWorker(w: Worker): Lector {
  return async (video, completo) => {
    const imagen = await capturar(video, completo)
    if (!imagen) return []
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
      w.postMessage({ id, imagen }, [imagen instanceof ImageData ? imagen.data.buffer : imagen])
    })
  }
}

/** Devuelve el mejor lector disponible en este navegador. */
export async function crearLector(): Promise<Lector> {
  const w = obtenerWorker()
  if (!w) return lectorNativo()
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

/** Un código sirve si es EAN/UPC con dígito de control correcto, o Code 128 con contenido. */
export function codigoAceptable(l: Lectura): string | null {
  const codigo = l.codigo.trim()
  if (!codigo) return null
  if (/code.?128/i.test(l.formato)) return codigo
  return eanValido(codigo) ? codigo : null
}
