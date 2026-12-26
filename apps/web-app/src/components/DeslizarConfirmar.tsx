// «Desliza para confirmar»: evita aprobar con un toque sin querer.
import { useRef, useState } from 'react'
import { IcChequeo, IcChevronDerecha } from './iconos'

const META = 0.9
const PERILLA = 58 // ancho de la perilla más el margen de 4 px a cada lado

export default function DeslizarConfirmar({ texto, hecho, apagado = false, marca = false, alConfirmar }: {
  texto: string
  hecho: string
  apagado?: boolean
  /** Con los colores de la app en lugar del naranja de las aprobaciones. */
  marca?: boolean
  /** Devuelve false si no se pudo: la perilla regresa al inicio. */
  alConfirmar: () => Promise<boolean>
}) {
  const riel = useRef<HTMLDivElement>(null)
  const inicio = useRef<number | null>(null)
  const [avance, setAvance] = useState(0)
  const [arrastrando, setArrastrando] = useState(false)
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho'>('listo')
  const quieto = apagado || estado !== 'listo'

  const recorrido = () => Math.max(1, (riel.current?.clientWidth ?? 0) - PERILLA)
  const confirmar = async () => {
    setAvance(1); setEstado('enviando')
    navigator.vibrate?.(15)
    if (await alConfirmar()) setEstado('hecho')
    else { setEstado('listo'); setAvance(0) }
  }
  const soltar = (final: number) => {
    inicio.current = null
    setArrastrando(false)
    if (final >= META) void confirmar()
    else setAvance(0)
  }
  const posicion = (x: number) => Math.min(1, Math.max(0, (x - (inicio.current ?? x)) / recorrido()))

  return (
    <div
      ref={riel}
      data-no-jalar
      className={`dz${marca ? ' marca' : ''}${arrastrando ? ' arrastrando' : ''}${apagado ? ' apagado' : ''}${estado === 'hecho' ? ' hecho' : ''}`}
      style={{ ['--p' as string]: avance }}
    >
      <div className="dz-rastro" />
      <span className="dz-texto" style={{ opacity: Math.max(0, 1 - avance * 1.6) }}>{texto}</span>
      <span className="dz-hecho" role="status">{estado === 'hecho' ? <><IcChequeo size={20} />{hecho}</> : estado === 'enviando' ? 'Guardando…' : ''}</span>
      <div
        className="dz-perilla"
        role="slider"
        tabIndex={apagado ? -1 : 0}
        aria-label={texto}
        aria-disabled={quieto}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(avance * 100)}
        onPointerDown={(e) => {
          if (quieto || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          inicio.current = e.clientX
          setArrastrando(true)
        }}
        onPointerMove={(e) => { if (inicio.current !== null) setAvance(posicion(e.clientX)) }}
        onPointerUp={(e) => { if (inicio.current !== null) soltar(posicion(e.clientX)) }}
        onPointerCancel={() => { if (inicio.current !== null) soltar(0) }}
        onKeyDown={(e) => {
          const paso = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.1 : 0
          if (!paso || quieto) return
          e.preventDefault()
          const nuevo = Math.min(1, Math.max(0, Math.round((avance + paso) * 10) / 10))
          if (nuevo >= META) void confirmar()
          else setAvance(nuevo)
        }}
        onBlur={() => { if (!quieto && inicio.current === null) setAvance(0) }}
      >
        {estado === 'hecho' ? <IcChequeo size={24} /> : <IcChevronDerecha size={24} />}
      </div>
    </div>
  )
}
