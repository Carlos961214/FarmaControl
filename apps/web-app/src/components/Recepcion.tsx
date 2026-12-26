// Piezas de «Registrar entrada» en el celular: pestañas y barra inferior con la búsqueda recogida en la lupa.
import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from '../utils/atras'
import { IcBuscar, IcChequeo, IcEscanear } from './iconos'
import { Tile } from './ui'
import type { Producto } from '../api/types'

/** La foto del producto, que se abre en grande al tocarla; si no tiene, su inicial. */
export function Foto({ p, size = 44 }: { p?: Producto; size?: number }) {
  // Desde dónde sale la ventana: la distancia entre la miniatura y el centro de la pantalla
  const [origen, setOrigen] = useState<{ x: number; y: number } | null>(null)
  if (!p?.imagenUrl) return <Tile texto={p?.nombreComercial ?? '?'} />
  return (
    <>
      <button type="button" className="ent-ver" style={{ width: size, height: size }} aria-label={`Ver imagen de ${p.nombreComercial}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setOrigen({ x: r.left + r.width / 2 - window.innerWidth / 2, y: r.top + r.height / 2 - window.innerHeight / 2 })
        }}>
        <img className="ent-foto" src={p.imagenUrl} alt="" loading="lazy" decoding="async" width={size} height={size} />
      </button>
      {origen && <VistaFoto p={p} desde={origen} alCerrar={() => setOrigen(null)} />}
    </>
  )
}

const SALIDA = 240 // lo que dura la animación de cierre (ver .rc-vista.saliendo)

/** Ventana flotante con la foto: crece desde la miniatura y vuelve a ella al cerrar. */
function VistaFoto({ p, desde, alCerrar }: { p: Producto; desde: { x: number; y: number }; alCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [saliendo, setSaliendo] = useState(false)
  const cerrar = () => setSaliendo(true)
  useAtras(!saliendo, cerrar)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  useEffect(() => {
    if (!saliendo) return
    const t = window.setTimeout(alCerrar, SALIDA)
    return () => window.clearTimeout(t)
  }, [saliendo, alCerrar])
  // En React los toques de la ventana suben hasta la fila que la abrió: que no la deslicen ni la editen
  const aqui = (e: SyntheticEvent) => e.stopPropagation()
  return createPortal(
    <dialog ref={ref} data-no-jalar className={`rc-vista${saliendo ? ' saliendo' : ''}`} aria-label={`Imagen de ${p.nombreComercial}`}
      style={{ ['--dx' as string]: `${desde.x}px`, ['--dy' as string]: `${desde.y}px` }}
      onCancel={(e) => { e.preventDefault(); cerrar() }}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) cerrar() }}
      onTouchStart={aqui} onTouchMove={aqui} onTouchEnd={aqui} onTouchCancel={aqui} onKeyDown={aqui}>
      <figure>
        <img src={p.imagenUrl ?? undefined} alt={`Imagen de ${p.nombreComercial}`} />
        <figcaption>
          <b>{p.nombreComercial}</b>
          <span>{[p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · '), p.laboratorio].filter(Boolean).join(' · ')}</span>
        </figcaption>
      </figure>
      <button type="button" className="rc-vista-x" aria-label="Cerrar imagen" onClick={cerrar}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </dialog>,
    document.body,
  )
}

const DURA_CERRADO = 3200

/** Confirmación en el centro de la pantalla, con el check que se dibuja. Se cierra sola o al tocar. */
export function IngresoCerrado({ titulo, detalle, cerrar }: { titulo: string; detalle: string; cerrar: () => void }) {
  const [saliendo, setSaliendo] = useState(false)
  const salir = () => setSaliendo(true)
  const cerrarRef = useRef(cerrar)
  cerrarRef.current = cerrar
  useAtras(!saliendo, salir)
  useEffect(() => {
    const t = window.setTimeout(saliendo ? () => cerrarRef.current() : salir, saliendo ? SALIDA : DURA_CERRADO)
    return () => window.clearTimeout(t)
  }, [saliendo])
  return createPortal(
    <div className={`rc-ok${saliendo ? ' saliendo' : ''}`} data-no-jalar onClick={salir}>
      <div role="status">
        <span className="rc-check" aria-hidden="true">
          <i /><b />
          <svg viewBox="0 0 104 104"><path d="M34 53l12 12 25-26" /></svg>
        </span>
        <h2>{titulo}</h2>
        <p>{detalle}</p>
      </div>
    </div>,
    document.body,
  )
}

/** Lo que acaba de entrar al inventario, con la foto para reconocerlo de un vistazo. */
export function Registrados({ titulo, items, cerrar }: {
  titulo: string
  items: { clave: string; producto?: Producto; lote: string; cajas: number }[]
  cerrar: () => void
}) {
  return (
    <div role="status" className="rc-hecho">
      <div className="rc-hecho-cab">
        <IcChequeo size={18} />
        <b>{titulo}</b>
        <button type="button" aria-label="Cerrar aviso" onClick={cerrar}>×</button>
      </div>
      <ul>
        {items.map((x) => (
          <li key={x.clave}>
            <Foto p={x.producto} size={52} />
            <span><b>{x.producto?.nombreComercial ?? 'Producto'}</b><small>Lote {x.lote}</small></span>
            <em>+{x.cajas}<small>{x.cajas === 1 ? 'caja' : 'cajas'}</small></em>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Pestanas({ caja, alUno, alCaja, pendientes = 0 }: { caja: boolean; alUno: () => void; alCaja: () => void; pendientes?: number }) {
  return (
    <div className="rc-tabs" role="tablist" aria-label="Tipo de ingreso">
      <button type="button" role="tab" aria-selected={!caja} onClick={alUno}>Un producto</button>
      <button type="button" role="tab" aria-selected={caja} onClick={alCaja}>
        Caja completa{pendientes > 0 && <i>{pendientes}</i>}
      </button>
    </div>
  )
}

/** Alto que tapa el teclado, para que la barra quede encima de él. */
function useTeclado(activo: boolean) {
  const [alto, setAlto] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!activo || !vv) return
    const medir = () => setAlto(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    medir()
    vv.addEventListener('resize', medir)
    vv.addEventListener('scroll', medir)
    return () => {
      vv.removeEventListener('resize', medir)
      vv.removeEventListener('scroll', medir)
      setAlto(0)
    }
  }, [activo])
  return alto
}

export function BarraIngreso({ fija, abierta, alAbrir, alCerrar, texto, alCambiar, alEscanear, children }: {
  /** En el celular queda pegada abajo. */
  fija: boolean
  abierta: boolean
  alAbrir: () => void
  alCerrar: () => void
  texto: string
  alCambiar: (v: string) => void
  alEscanear: () => void
  children?: ReactNode
}) {
  useAtras(abierta, alCerrar)
  const teclado = useTeclado(abierta && fija)
  return (
    <div className={fija ? 'm-actbar ent-pie rc-barra' : 'rc-barra'} style={teclado ? { bottom: teclado } : undefined}>
      <div className="rc-fila">
        {abierta ? (
          <>
            <div className="rc-campo">
              <IcBuscar size={20} />
              {/* El foco llega dentro del toque en la lupa, así el teclado abre de una vez */}
              <input type="text" autoFocus aria-label="Nombre del producto" placeholder="Nombre del producto" value={texto} onChange={(e) => alCambiar(e.target.value)} />
              <button type="button" aria-label="Cerrar la búsqueda" onClick={alCerrar}>×</button>
            </div>
            <button type="button" className="b p rc-escanear corto" aria-label="Escanear" onClick={alEscanear}><IcEscanear size={24} /></button>
          </>
        ) : (
          <>
            <button type="button" className="b s rc-lupa" aria-label="Buscar por nombre" onClick={alAbrir}><IcBuscar size={24} /></button>
            <button type="button" className="b p rc-escanear" onClick={alEscanear}><IcEscanear size={24} /> Escanear</button>
          </>
        )}
      </div>
      {children}
    </div>
  )
}
