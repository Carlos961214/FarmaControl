// Avisos breves con «Deshacer», como los de la app de Claude: se confirma la acción sin ventanas
// y se puede revertir durante unos segundos.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAtras } from '../utils/atras'
import { IcAlerta, IcChequeo } from './iconos'
import Pila from './Pila'
import { apilar, type AvisoPila } from './pila'

interface Opciones {
  /** Color e icono del aviso; por defecto, confirmación */
  tono?: 'ok' | 'mal' | 'info'
  /** Si se da, el aviso muestra «Deshacer» y lo llama al pulsarlo */
  deshacer?: () => unknown
  duracion?: number
}

type Avisar = (texto: string, opciones?: Opciones) => void

const Contexto = createContext<Avisar>(() => {})

// eslint-disable-next-line react-refresh/only-export-components
export const useAvisos = () => useContext(Contexto)

/** Aviso en el medio de la pantalla. Los errores esperan a que se lean; lo demás se cierra solo. */
function Centro({ texto, tono, duracion, cerrar }: { texto: string; tono: 'ok' | 'mal' | 'info'; duracion: number; cerrar: () => void }) {
  const mal = tono === 'mal'
  const cerrarRef = useRef(cerrar)
  cerrarRef.current = cerrar
  useAtras(mal, cerrar)
  useEffect(() => {
    if (mal) return
    const t = window.setTimeout(() => cerrarRef.current(), duracion)
    return () => window.clearTimeout(t)
  }, [mal, duracion])
  return createPortal(
    <div className="centro-velo" onClick={cerrar}>
      <div className={`centro ${tono}`} role={mal ? 'alertdialog' : 'status'} aria-label={texto} onClick={(e) => e.stopPropagation()}>
        <i aria-hidden="true">{mal ? <IcAlerta size={26} /> : <IcChequeo size={26} />}</i>
        <p>{texto}</p>
        <button type="button" autoFocus={mal} onClick={cerrar}>{mal ? 'Entendido' : 'Cerrar'}</button>
      </div>
    </div>,
    document.body,
  )
}

export function AvisosProveedor({ children }: { children: ReactNode }) {
  const [actual, setActual] = useState<{ id: number; texto: string; tono: NonNullable<Opciones['tono']>; duracion: number } | null>(null)
  const id = useRef(0)

  // Los que permiten «Deshacer» van a la pila de abajo; los demás, al medio de la pantalla
  const avisar = useCallback<Avisar>((texto, opciones) => {
    if (opciones?.deshacer) return apilar(texto, { tono: opciones.tono, deshacer: opciones.deshacer })
    id.current += 1
    setActual({ id: id.current, texto, tono: opciones?.tono ?? 'ok', duracion: opciones?.duracion ?? (opciones?.tono === 'mal' ? 6000 : 3500) })
  }, [])
  const valor = useMemo(() => avisar, [avisar])

  const deshacer = useCallback((a: AvisoPila) => {
    Promise.resolve(a.deshacer?.()).then(() => apilar('Acción deshecha.')).catch(() => avisar('No se pudo deshacer.', { tono: 'mal' }))
  }, [avisar])

  return (
    <Contexto.Provider value={valor}>
      {children}
      {actual && <Centro key={actual.id} texto={actual.texto} tono={actual.tono} duracion={actual.duracion} cerrar={() => setActual(null)} />}
      <Pila deshacer={deshacer} />
    </Contexto.Provider>
  )
}
