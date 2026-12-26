// Fotos de producto sobre fondo blanco. El análisis lo hace fondo.worker en el propio celular.

interface Respuesta { id: number; blob?: Blob | null; error?: string }

let worker: Worker | null = null
let siguiente = 1
const pendientes = new Map<number, { listo: (b: Blob | null) => void; fallo: (e: Error) => void }>()

function obtener(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/fondo.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<Respuesta>) => {
    const p = pendientes.get(e.data.id)
    pendientes.delete(e.data.id)
    if (e.data.error) p?.fallo(new Error(e.data.error))
    else p?.listo(e.data.blob ?? null)
  }
  worker.onerror = () => {
    pendientes.forEach((p) => p.fallo(new Error('No se pudo quitar el fondo.')))
    pendientes.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    img.src = src
  })

const aDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const l = new FileReader()
    l.onload = () => resolve(l.result as string)
    l.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    l.readAsDataURL(b)
  })

/** La misma foto con solo el producto sobre blanco, o null si no se distingue un producto. */
export async function quitarFondo(src: string): Promise<string | null> {
  const foto = await createImageBitmap(await cargarImagen(src))
  const id = siguiente++
  const blob = await new Promise<Blob | null>((listo, fallo) => {
    pendientes.set(id, { listo, fallo })
    obtener().postMessage({ id, foto }, [foto])
  })
  return blob ? aDataUrl(blob) : null
}

/** ¿Las orillas de la foto ya son blancas? Entonces no hay nada que arreglar. */
export async function tieneFondoBlanco(src: string): Promise<boolean> {
  const img = await cargarImagen(src)
  const L = 40
  const c = document.createElement('canvas')
  c.width = c.height = L
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, L, L)
  const d = x.getImageData(0, 0, L, L).data
  let blancos = 0
  let total = 0
  for (let fila = 0; fila < L; fila++) {
    for (let col = 0; col < L; col++) {
      if (fila > 0 && fila < L - 1 && col > 0 && col < L - 1) continue
      const i = (fila * L + col) * 4
      total++
      if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) blancos++
    }
  }
  return blancos / total > 0.92
}
