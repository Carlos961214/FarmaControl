// Piezas de «Registrar entrada»: fotos y avisos.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from '../utils/atras'
import VistaFoto from './VistaFoto'
import { origenDe, SALIDA, type Origen } from './origenFoto'
import { IcChequeo } from './iconos'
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
