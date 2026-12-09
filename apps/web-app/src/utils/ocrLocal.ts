// Lector de texto que corre en el teléfono (Tesseract). Es el respaldo cuando no hay internet o Gemini no responde:
// gratis, sin cuota y sin enviar la foto a ningún lado. Los archivos (~7 MB) se descargan una vez y quedan guardados.
import { interpretarTexto } from './lecturaLocal'
import type { LecturaLote } from '../api/types'

type Trabajador = {
  recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string } }>
  terminate: () => Promise<unknown>
}

let trabajador: Promise<Trabajador> | null = null
let ultimoUso = 0
let reposo = 0
let listo = false

const BASE = '/ocr'

function crear(): Promise<Trabajador> {
  return import('tesseract.js').then(async ({ createWorker, PSM }) => {
    const w = await createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`,
      corePath: BASE,
      langPath: BASE,
      gzip: true,
      cacheMethod: 'none',
    })
    await w.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/.:-# ',
      preserve_interword_spaces: '1',
    })
    listo = true
    try { localStorage.setItem('farmacontrol.ocr', '1') } catch { /* nada */ }
    return w as unknown as Trabajador
  })
}

/** Deja el lector encendido (sin esperar a que falle el principal) para que la primera lectura sea inmediata. */
export function calentarOcrLocal() {
  window.clearTimeout(reposo)
  trabajador ??= crear().catch((e) => { trabajador = null; listo = false; throw e })
  trabajador.catch(() => {})
}

/** ¿Ya está encendido el lector del teléfono? Solo entonces conviene correrlo en paralelo. */
export const ocrLocalListo = () => listo && trabajador !== null

/** Descarga los archivos del lector para que estén guardados antes de que falte la señal. */
export function precalentarOcrLocal() {
  if (typeof navigator === 'undefined' || !navigator.onLine) return
  const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (conexion?.saveData) return
  try { if (localStorage.getItem('farmacontrol.ocr') === '1') return } catch { /* sin almacenamiento */ }
  // Se arranca el lector una vez: así se descargan justo los archivos que este teléfono necesita y quedan guardados
  const pedir = () => {
    void crear()
      .then(async (w) => {
        await w.terminate()
        try { localStorage.setItem('farmacontrol.ocr', '1') } catch { /* nada */ }
      })
      .catch(() => {})
  }
  const ric = (window as Window & { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback
  if (ric) ric(pedir)
  else window.setTimeout(pedir, 3000)
}

/** Oscurece la tinta y aclara el fondo: el OCR lee mejor con más contraste. */
function mejorar(origen: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = origen.width
  c.height = origen.height
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(origen, 0, 0)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let min = 255, max = 0
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8
    d[i] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const rango = Math.max(40, max - min)
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - min) * 255) / rango))
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return c
}

/** Lee el lote y el vencimiento de la foto en el propio teléfono. */
export async function leerLoteLocal(foto: HTMLCanvasElement): Promise<LecturaLote> {
  window.clearTimeout(reposo)
  trabajador ??= crear().catch((e) => { trabajador = null; throw e })
  const w = await trabajador
  const { data } = await w.recognize(mejorar(foto))
  ultimoUso = Date.now()
  // Libera la memoria si no se usa durante un rato
  reposo = window.setTimeout(() => {
    if (Date.now() - ultimoUso >= 59_000 && trabajador) {
      void trabajador.then((x) => x.terminate()).catch(() => {})
      trabajador = null
      listo = false
    }
  }, 60_000)
  return interpretarTexto(data.text)
}
