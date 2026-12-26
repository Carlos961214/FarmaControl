// Piezas de «Registrar entrada» en el celular: pestañas y barra inferior con la búsqueda recogida en la lupa.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from '../utils/atras'
import VistaFoto from './VistaFoto'
import { origenDe, SALIDA, type Origen } from './origenFoto'
import { IcBuscar, IcChequeo, IcEscanear } from './iconos'
import { Tile } from './ui'
import type { Producto } from '../api/types'

/** La foto del producto, que se abre en grande al tocarla; si no tiene, su inicial. */
export function Foto({ p, size = 44 }: { p?: Producto; size?: number }) {
  // Desde dónde sale la ventana: la distancia entre la miniatura y el centro de la pantalla
  const [origen, setOrigen] = useState<Origen | null>(null)
  if (!p?.imagenUrl) return <Tile texto={p?.nombreComercial ?? '?'} />
  return (
    <>
      <button type="button" className="ent-ver" style={{ width: size, height: size }} aria-label={`Ver imagen de ${p.nombreComercial}`}
        onClick={(e) => setOrigen(origenDe(e.currentTarget))}>
        <img className="ent-foto" src={p.imagenUrl} alt="" loading="lazy" decoding="async" width={size} height={size} />
      </button>
      {origen && <VistaFoto src={p.imagenUrl} nombre={p.nombreComercial} detalle={[p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · '), p.laboratorio].filter(Boolean).join(' · ')} desde={origen} alCerrar={() => setOrigen(null)} />}
    </>
  )
}

const DURA_CERRADO = 3200

/** Confirmación en el centro de la pantalla, con el check que se dibuja. Se cierra sola o al tocar. */
export function IngresoCerrado({ titulo, detalle, fotos = [], cerrar }: { titulo: string; detalle: string; fotos?: string[]; cerrar: () => void }) {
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
        {fotos.length > 0 && (
          <span className="rc-ok-fotos" aria-hidden="true">
            {fotos.slice(0, 4).map((src, i) => <img key={i} src={src} alt="" />)}
            {fotos.length > 4 && <em>+{fotos.length - 4}</em>}
          </span>
        )}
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
