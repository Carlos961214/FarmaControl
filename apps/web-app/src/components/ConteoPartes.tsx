// Conteo por partes (estante, bodega…): se guarda cada sitio y al final se compara solo la suma.
import { useCallback, useEffect, useState } from 'react'
import { useAtras } from '../utils/atras'
import { IcCerrar } from './iconos'

export interface Parte { n: number; hora: string }

/** Lo ya guardado se queda en este teléfono hasta finalizar, aunque se salga de la pantalla. */
export function usePartes(clave: string) {
  const [partes, setPartes] = useState<Parte[]>(() => {
    try { return JSON.parse(localStorage.getItem(clave) ?? '[]') as Parte[] } catch { return [] }
  })
  const cambiar = useCallback((nuevas: Parte[]) => {
    setPartes(nuevas)
    try {
      if (nuevas.length) localStorage.setItem(clave, JSON.stringify(nuevas))
      else localStorage.removeItem(clave)
    } catch { /* sin almacenamiento: quedan solo mientras la pantalla esté abierta */ }
  }, [clave])
  return [partes, cambiar] as const
}

const suma = (partes: Parte[]) => partes.reduce((s, x) => s + x.n, 0)

/** Teclado propio en una hoja: teclas grandes y sin que salte el teclado del teléfono. */
function Teclado({ guardar, cerrar }: { guardar: (n: number) => void; cerrar: () => void }) {
  const [valor, setValor] = useState('')
  useAtras(true, cerrar)
  const poner = useCallback((d: string) => setValor((v) => (v + d).replace(/^0(?=\d)/, '').slice(0, 5)), [])
  const borrar = () => setValor((v) => v.slice(0, -1))

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) poner(e.key)
      else if (e.key === 'Backspace') setValor((v) => v.slice(0, -1))
      else if (e.key === 'Escape') cerrar()
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [poner, cerrar])

  return (
    <div className="pt-velo" onClick={cerrar}>
      <div className="pt-hoja" role="dialog" aria-modal="true" aria-label="Cajas contadas aquí" onClick={(e) => e.stopPropagation()}>
        <i className="pt-asa" />
        <p>¿Cuántas cajas hay aquí?</p>
        <output className={valor ? '' : 'vacio'}>{valor || '0'}</output>
        <div className="pt-teclas">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" onClick={() => poner(d)}>{d}</button>)}
          <span />
          <button type="button" onClick={() => poner('0')}>0</button>
          <button type="button" className="borrar" aria-label="Borrar" onClick={borrar}>⌫</button>
        </div>
        <button type="button" className={`pt-fin ${valor ? '' : 'off'}`} disabled={!valor} onClick={() => guardar(Number(valor))}>Guardar</button>
      </div>
    </div>
  )
}

export default function ConteoPartes({ partes, cambiar, guardando, finalizar }: {
  partes: Parte[]
  cambiar: (nuevas: Parte[]) => void
  guardando: boolean
  finalizar: (total: number) => void
}) {
  const [teclado, setTeclado] = useState(false)
  const cerrar = useCallback(() => setTeclado(false), [])
  const total = suma(partes)
  const listo = partes.length > 0 && !guardando

  return (
    <>
      <div className={`pt-total ${partes.length ? '' : 'cero'}`} role="status">
        <span>Total contado</span>
        <strong>{total}</strong>
        <em>{partes.length ? `${partes.length} ${partes.length === 1 ? 'parte guardada' : 'partes guardadas'}` : 'Cuenta un sitio y toca +'}</em>
      </div>

      {partes.length === 0 ? (
        <div className="pt-vacio"><b>Aún no has guardado nada</b><small>Puedes contar por partes: estante, bodega, nevera…</small></div>
      ) : (
        <ul className="pt-lista">
          {partes.map((x, i) => (
            <li key={`${x.hora}-${i}`}>
              <i>{i + 1}</i>
              <div><b>Conteo {i + 1}</b><small>{x.hora}</small></div>
              <strong>{x.n}</strong>
              <button type="button" aria-label={`Borrar conteo ${i + 1}`} onClick={() => cambiar(partes.filter((_, j) => j !== i))}><IcCerrar size={16} /></button>
            </li>
          ))}
        </ul>
      )}

      <div className="cto-pie pt-pie">
        <button type="button" className={`pt-fin ${listo ? '' : 'off'}`} disabled={!listo} onClick={() => finalizar(total)}>{guardando ? 'Comparando…' : 'Finalizar conteo'}</button>
        <button type="button" className="pt-mas" aria-label="Agregar lo que conté" onClick={() => setTeclado(true)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>

      {teclado && (
        <Teclado
          cerrar={cerrar}
          guardar={(n) => {
            cambiar([...partes, { n, hora: new Date().toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }) }])
            navigator.vibrate?.(30)
            cerrar()
          }}
        />
      )}
    </>
  )
}
