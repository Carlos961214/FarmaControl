// Los avisos nuevos entran desde abajo y los anteriores quedan detrás, más chicos. Con el mouse encima
// (o un toque, en el celular) se despliegan; cada uno se cierra solo a los 5 s si no se está mirando.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { leerPila, oirPila, quitar, type AvisoPila } from './pila'
import { IcAlerta, IcChequeo } from './iconos'

const DURA = 5000
const VISIBLES = 3
const SEPARA = 8
const SALE = 450

function Aviso({ a, i, abierto, y, alto, medir, deshacer }: {
  a: AvisoPila; i: number; abierto: boolean; y: number; alto: number | undefined
  medir: (id: number, alto: number) => void; deshacer: (a: AvisoPila) => void
}) {
  const [saliendo, setSaliendo] = useState(false)
  const cuerpo = useRef<HTMLDivElement>(null)
  const resta = useRef(DURA)

  useLayoutEffect(() => { if (cuerpo.current) medir(a.id, cuerpo.current.offsetHeight) }, [a.id, a.texto, medir])
  useEffect(() => {
    if (abierto || saliendo) return
    const desde = Date.now()
    const t = window.setTimeout(() => setSaliendo(true), resta.current)
    return () => { window.clearTimeout(t); resta.current = Math.max(0, resta.current - (Date.now() - desde)) }
  }, [abierto, saliendo])
  useEffect(() => {
    if (!saliendo) return
    const t = window.setTimeout(() => quitar(a.id), SALE)
    return () => window.clearTimeout(t)
  }, [saliendo, a.id])

  const oculto = i >= VISIBLES
  const estilo = { '--y': `${y}px`, '--s': abierto ? 1 : 1 - Math.min(i, VISIBLES) * 0.05, height: alto, zIndex: 100 - i } as CSSProperties
  return (
    <li className={`sn-item${saliendo ? ' sale' : ''}${oculto ? ' oculto' : ''}${!abierto && i > 0 ? ' atras' : ''}`} style={estilo}>
      <div className="sn-caja">
        <div className={`flota ${a.tono}`} ref={cuerpo}>
          <i aria-hidden="true">{a.tono === 'mal' ? <IcAlerta size={20} /> : <IcChequeo size={20} />}</i>
          <span>{a.texto}</span>
          {a.deshacer && (
            <button type="button" className="deshacer" tabIndex={oculto ? -1 : 0} onClick={(e) => { e.stopPropagation(); setSaliendo(true); deshacer(a) }}>Deshacer</button>
          )}
        </div>
      </div>
    </li>
  )
}

export default function Pila({ deshacer }: { deshacer: (a: AvisoPila) => void }) {
  const avisos = useSyncExternalStore(oirPila, leerPila)
  const [encima, setEncima] = useState(false)
  const [altos, setAltos] = useState<Record<number, number>>({})
  const lista = useRef<HTMLOListElement>(null)
  const [medir] = useState(() => (id: number, alto: number) => setAltos((v) => (v[id] === alto ? v : { ...v, [id]: alto })))
  const abierto = encima && avisos.length > 0

  // Sin avisos no queda nada «encima»: el siguiente llega apilado y con su reloj andando
  useEffect(() => { if (!avisos.length) setEncima(false) }, [avisos.length])
  // En pantallas táctiles no hay «salir con el mouse»: un toque fuera la vuelve a apilar
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (!lista.current?.contains(e.target as Node)) setEncima(false) }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierto])

  const alturas = avisos.map((a) => altos[a.id])
  return createPortal(
    <div className="sn" role="status" aria-live="polite">
      <ol
        ref={lista}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setEncima(true) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setEncima(false) }}
        onClick={() => setEncima(true)}
      >
        {avisos.map((a, i) => {
          const previos = alturas.slice(0, Math.min(i, VISIBLES))
          const y = abierto ? -previos.reduce((s, h) => s + (h ?? 0) + SEPARA, 0) : -10 * Math.min(i, VISIBLES - 1)
          return <Aviso key={a.id} a={a} i={i} abierto={abierto} y={y} alto={abierto ? alturas[i] : alturas[0]} medir={medir} deshacer={deshacer} />
        })}
      </ol>
    </div>,
    document.body,
  )
}
