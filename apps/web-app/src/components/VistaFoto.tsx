// La vista previa de una foto en toda la app: ventana flotante que crece desde la miniatura y vuelve a ella.
import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from '../utils/atras'
import { SALIDA, type Origen } from './origenFoto'

export default function VistaFoto({ src, nombre, detalle, desde, alCerrar }: {
  src: string
  nombre: string
  detalle?: string
  desde: Origen
  alCerrar: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [saliendo, setSaliendo] = useState(false)
  const cerrarRef = useRef(alCerrar)
  cerrarRef.current = alCerrar
  const cerrar = () => setSaliendo(true)
  useAtras(!saliendo, cerrar)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  useEffect(() => {
    if (!saliendo) return
    const t = window.setTimeout(() => cerrarRef.current(), SALIDA)
    return () => window.clearTimeout(t)
  }, [saliendo])
  // En React los toques de la ventana suben hasta lo que la abrió: que no lo deslicen, editen ni cierren
  const aqui = (e: SyntheticEvent) => e.stopPropagation()
  return createPortal(
    <dialog ref={ref} data-no-jalar className={`rc-vista${saliendo ? ' saliendo' : ''}`} aria-label={`Imagen de ${nombre}`}
      style={{ ['--dx' as string]: `${desde.x}px`, ['--dy' as string]: `${desde.y}px` }}
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); cerrar() }}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) cerrar() }}
      onMouseDown={aqui} onPointerDown={aqui} onPointerMove={aqui} onPointerUp={aqui}
      onTouchStart={aqui} onTouchMove={aqui} onTouchEnd={aqui} onTouchCancel={aqui} onKeyDown={aqui}>
      <figure>
        <img src={src} alt={`Imagen de ${nombre}`} />
        <figcaption>
          <b>{nombre}</b>
          {detalle && <span>{detalle}</span>}
        </figcaption>
      </figure>
      <button type="button" className="rc-vista-x" aria-label="Cerrar imagen" onClick={cerrar}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </dialog>,
    document.body,
  )
}
