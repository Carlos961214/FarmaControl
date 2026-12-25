// Avisos breves con «Deshacer», como los de la app de Claude: se confirma la acción sin ventanas
// y se puede revertir durante unos segundos.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Snackbar } from '@mui/material'
import { useAtras } from '../utils/atras'
import { IcAlerta, IcChequeo } from './iconos'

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
  const [actual, setActual] = useState<{ id: number; texto: string; tono: NonNullable<Opciones['tono']>; deshacer?: Opciones['deshacer']; duracion: number } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const id = useRef(0)

  const avisar = useCallback<Avisar>((texto, opciones) => {
    id.current += 1
    setActual({ id: id.current, texto, tono: opciones?.tono ?? 'ok', deshacer: opciones?.deshacer, duracion: opciones?.duracion ?? (opciones?.deshacer || opciones?.tono === 'mal' ? 6000 : 3500) })
    setAbierto(true)
  }, [])
  const valor = useMemo(() => avisar, [avisar])

  const deshacer = () => {
    const f = actual?.deshacer
    setAbierto(false)
    if (!f) return
    Promise.resolve(f()).then(() => avisar('Acción deshecha.')).catch(() => avisar('No se pudo deshacer.', { tono: 'mal' }))
  }

  return (
    <Contexto.Provider value={valor}>
      {children}
      {abierto && actual && !actual.deshacer && (
        <Centro key={`centro-${actual.id}`} texto={actual.texto} tono={actual.tono} duracion={actual.duracion} cerrar={() => setAbierto(false)} />
      )}
      {/* Los que permiten «Deshacer» no tapan la pantalla: se puede seguir trabajando */}
      <Snackbar
        key={`abajo-${actual?.id}`}
        open={abierto && !!actual?.deshacer}
        autoHideDuration={actual?.duracion}
        onClose={(_, razon) => { if (razon !== 'clickaway') setAbierto(false) }}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ '&.MuiSnackbar-root': { zIndex: 2147483000, bottom: 'auto !important', top: { xs: 'calc(10px + env(safe-area-inset-top)) !important', md: '24px !important' }, left: 12, right: 12, transform: 'none', justifyContent: 'center' } }}
      >
        <div className="flota" role="status">
          <i aria-hidden="true"><IcChequeo size={20} /></i>
          <span>{actual?.texto}</span>
          <button type="button" className="deshacer" onClick={deshacer}>Deshacer</button>
        </div>
      </Snackbar>
    </Contexto.Provider>
  )
}
