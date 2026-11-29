// Miniatura de la foto de un producto que se amplía:
// - con mouse: al pasar el puntero aparece una ventana flotante con la foto grande;
// - en celular (o con clic/teclado): se abre a pantalla completa.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { IcCerrar } from './iconos'

const ANCHO = 340 // tamaño de la ventana flotante

export default function FotoProducto({ src, nombre, size = 40 }: { src: string; nombre: string; size?: number }) {
  const ref = useRef<HTMLButtonElement>(null)
  const temporizador = useRef(0)
  const [flotante, setFlotante] = useState<{ x: number; y: number } | null>(null)
  const [completa, setCompleta] = useState(false)
  const conMouse = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

  const mostrar = () => {
    if (!conMouse) return
    window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const alto = ANCHO + 44
      // A la derecha de la miniatura; si no cabe, a la izquierda. Siempre dentro de la pantalla.
      const x = r.right + 12 + ANCHO < window.innerWidth ? r.right + 12 : Math.max(8, r.left - 12 - ANCHO)
      const y = Math.min(Math.max(8, r.top + r.height / 2 - alto / 2), window.innerHeight - alto - 8)
      setFlotante({ x, y })
    }, 120)
  }
  const ocultar = () => {
    window.clearTimeout(temporizador.current)
    setFlotante(null)
  }

  const abrir = (e: MouseEvent) => {
    e.stopPropagation() // en Inventario la fila abre el kardex: la foto no debe dispararlo
    ocultar()
    setCompleta(true)
  }

  useEffect(() => {
    if (!completa) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setCompleta(false)
      }
    }
    document.addEventListener('keydown', h, true)
    return () => document.removeEventListener('keydown', h, true)
  }, [completa])

  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="foto-mini"
        aria-label={`Ampliar imagen de ${nombre}`}
        onMouseEnter={mostrar}
        onMouseLeave={ocultar}
        onFocus={mostrar}
        onBlur={ocultar}
        onClick={abrir}
        style={{ width: size, height: size }}
      >
        <img className="pimg" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
      </button>

      {flotante && createPortal(
        <div className="foto-flota" style={{ left: flotante.x, top: flotante.y, width: ANCHO }} aria-hidden="true">
          <img src={src} alt="" />
          <span>{nombre}</span>
        </div>,
        document.body,
      )}

      {completa && createPortal(
        <div className="foto-completa" role="dialog" aria-modal="true" aria-label={`Imagen de ${nombre}`} onClick={() => setCompleta(false)}>
          <button type="button" className="foto-cerrar" aria-label="Cerrar imagen" onClick={() => setCompleta(false)}><IcCerrar size={22} /></button>
          <img src={src} alt={`Imagen de ${nombre}`} onClick={(e) => e.stopPropagation()} />
          <span>{nombre}</span>
        </div>,
        document.body,
      )}
    </>
  )
}
