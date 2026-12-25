// Avisos breves con «Deshacer», como los de la app de Claude: se confirma la acción sin ventanas
// y se puede revertir durante unos segundos.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Snackbar } from '@mui/material'
import { IcAlerta, IcCerrar, IcChequeo } from './iconos'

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
      <Snackbar
        key={actual?.id}
        open={abierto}
        autoHideDuration={actual?.duracion}
        onClose={(_, razon) => { if (razon !== 'clickaway') setAbierto(false) }}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ '&.MuiSnackbar-root': { zIndex: 2147483000, bottom: 'auto !important', top: { xs: 'calc(10px + env(safe-area-inset-top)) !important', md: '24px !important' }, left: 12, right: 12, transform: 'none', justifyContent: 'center' } }}
      >
        <div className={`flota ${actual?.tono}`} role={actual?.tono === 'mal' ? 'alert' : 'status'}>
          <i aria-hidden="true">{actual?.tono === 'mal' ? <IcAlerta size={20} /> : <IcChequeo size={20} />}</i>
          <span>{actual?.texto}</span>
          {actual?.deshacer
            ? <button type="button" className="deshacer" onClick={deshacer}>Deshacer</button>
            : <button type="button" aria-label="Cerrar aviso" onClick={() => setAbierto(false)}><IcCerrar size={16} /></button>}
        </div>
      </Snackbar>
    </Contexto.Provider>
  )
}
