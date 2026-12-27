// Foto del producto: se reduce, se le pone fondo blanco en el propio celular y se entrega lista para guardar.
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { quitarFondo, tieneFondoBlanco } from '../utils/fondoBlanco'
import FotoProducto from './FotoProducto'
import { Panel } from './ui'
import { IcBasura, IcCamara, IcSubir } from './iconos'

const MAX_BYTES = 2 * 1024 * 1024
const LADO = 1200 // px: el fondo se quita con la foto grande y el resultado queda en 600
/** Lo que se guarda viaja a todos los teléfonos al sincronizar: nunca más grande que esto */
const LADO_GUARDADO = 600

/** Dibuja la foto sobre blanco, con el lado mayor acotado, y la entrega como JPEG liviano. */
function reducir(src: string, lado: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const escala = Math.min(1, lado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    img.src = src
  })
}

async function comprimir(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo)
  try {
    return await reducir(url, LADO)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function ImagenProducto({ imagen, cambiar, nombre, ocupado, sugerida }: { imagen: string | null; cambiar: (v: string | null) => void; nombre: string; ocupado: (v: boolean) => void; sugerida?: File }) {
  const [blanco, setBlanco] = useState(true)
  useEffect(() => {
    let vivo = true
    if (imagen) void tieneFondoBlanco(imagen).then((b) => { if (vivo) setBlanco(b) }).catch(() => {})
    return () => { vivo = false }
  }, [imagen])
  const archivo = useRef<HTMLInputElement>(null)
  const camara = useRef<HTMLInputElement>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [limpiando, setLimpiando] = useState(false)
  /** Foto tal como se tomó, para poder volver a ella */
  const [original, setOriginal] = useState<string | null>(null)
  const turno = useRef(0)
  useEffect(() => () => { turno.current++ }, [])
  const ocupar = (v: boolean) => { setLimpiando(v); ocupado(v) }

  const limpiar = async (foto: string) => {
    const mio = ++turno.current
    setError(null)
    ocupar(true)
    try {
      const limpia = await quitarFondo(foto)
      if (mio !== turno.current) return
      if (limpia) { setOriginal(foto); cambiar(limpia) }
      else cambiar(await reducir(foto, LADO_GUARDADO))
      if (!limpia) setError('No se distinguió el producto. Toma la foto más de cerca o sobre una superficie lisa.')
    } catch {
      if (mio === turno.current) {
        cambiar(await reducir(foto, LADO_GUARDADO))
        setError('No se pudo quitar el fondo. Se guarda la foto como está.')
      }
    }
    if (mio === turno.current) ocupar(false)
  }

  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0]
    e.target.value = ''
    if (a) void usar(a)
  }

  // La foto del frente de la caja sirve de imagen del producto si todavía no tiene una
  useEffect(() => {
    if (sugerida && !imagen) void usar(sugerida)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la foto sugerida
  }, [sugerida])

  async function usar(a: File) {
    setError(null)
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(a.type) && !a.type.startsWith('image/')) {
      setError('Elige una imagen JPG o PNG.')
      return
    }
    // Las fotos de la cámara pesan más de 2 MB: se reducen antes de validar el tamaño final
    try {
      const datos = await comprimir(a)
      if (datos.length * 0.75 > MAX_BYTES) {
        setError('La imagen supera los 2 MB incluso reducida. Usa otra foto.')
        return
      }
      cambiar(datos)
      setNombreArchivo(a.name)
      setOriginal(null)
      void limpiar(datos)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Panel titulo="Imagen del producto" subtitulo="Foto de la caja por el frente. Ayuda a reconocerla en inventario y al dispensar.">
      <div className="up">
        {imagen ? (
          <FotoProducto src={imagen} nombre={nombre || 'Producto'} size={96} />
        ) : (
          <button
            type="button"
            onClick={() => archivo.current?.click()}
            aria-label="Subir imagen"
            style={{ width: 96, height: 96, borderRadius: 10, border: '1.5px dashed var(--bd)', background: 'var(--bg)', color: 'var(--mu)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <IcSubir size={24} />
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{imagen ? (nombreArchivo ?? 'Imagen guardada') : 'Sin imagen'}</b>
          <div className="mu" style={{ fontSize: 12.5 }} role="status">{limpiando ? 'Quitando el fondo… espera para guardar' : 'JPG o PNG · el fondo se vuelve blanco solo'}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" className="b s sm" onClick={() => camara.current?.click()}><IcCamara size={15} />Tomar foto</button>
            <button type="button" className="b s sm" onClick={() => archivo.current?.click()}><IcSubir size={15} />{imagen ? 'Cambiar imagen' : 'Subir imagen'}</button>
            {imagen && (
              <button type="button" className="b g sm" style={{ color: 'var(--ba)' }} onClick={() => { turno.current++; ocupar(false); setOriginal(null); cambiar(null); setNombreArchivo(null) }}>
                <IcBasura size={15} />Quitar
              </button>
            )}
            {imagen && !limpiando && (original
              ? <button type="button" className="b g sm" onClick={() => { void reducir(original, LADO_GUARDADO).then((f) => { cambiar(f); setOriginal(null) }) }}>Usar la original</button>
              : !blanco && <button type="button" className="b g sm" onClick={() => void limpiar(imagen)}>Quitar fondo</button>)}
          </div>
          {error && <div className="h" style={{ color: 'var(--ba)', fontSize: 12.5, marginTop: 8 }}>{error}</div>}
        </div>
      </div>
      <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegir} />
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
    </Panel>
  )
}
