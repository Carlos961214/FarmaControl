// Tarjeta que se elige deslizándola de derecha a izquierda. La flecha hace lo mismo con un toque (mouse o lector de pantalla).
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { IcChevronIzquierda } from './iconos'

const UMBRAL = 90

export default function TarjetaDeslizar({ children, etiqueta, elegir }: { children: ReactNode; etiqueta: string; elegir: () => void }) {
  const [dx, setDx] = useState(0)
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const actual = useRef(0)

  const mover = (v: number) => { actual.current = v; setDx(v) }
  const bajar = (e: PointerEvent<HTMLDivElement>) => { inicio.current = { x: e.clientX, y: e.clientY } }
  const seguir = (e: PointerEvent<HTMLDivElement>) => {
    if (!inicio.current) return
    const x = e.clientX - inicio.current.x
    const y = e.clientY - inicio.current.y
    if (!actual.current && (Math.abs(x) < 10 || Math.abs(y) > Math.abs(x))) return
    e.currentTarget.setPointerCapture(e.pointerId)
    mover(Math.max(-160, Math.min(0, x)))
  }
  const soltar = () => {
    const listo = actual.current <= -UMBRAL
    inicio.current = null
    mover(0)
    if (listo) { navigator.vibrate?.(15); elegir() }
  }
  const cancelar = () => { inicio.current = null; mover(0) }

  return (
    <div className={`desl${dx <= -UMBRAL ? ' lista' : ''}`} data-no-jalar>
      <span className="desl-fondo" aria-hidden="true">Contar</span>
      <div
        className="desl-cara"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : undefined }}
        onPointerDown={bajar}
        onPointerMove={seguir}
        onPointerUp={soltar}
        onPointerCancel={cancelar}
      >
        {children}
        <button type="button" className="desl-ir" aria-label={etiqueta} onClick={elegir}><IcChevronIzquierda size={20} /></button>
      </div>
    </div>
  )
}
