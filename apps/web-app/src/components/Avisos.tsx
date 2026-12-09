// Avisos breves con «Deshacer», como los de la app de Claude: se confirma la acción sin ventanas
// y se puede revertir durante unos segundos.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Snackbar } from '@mui/material'

interface Opciones {
  /** Si se da, el aviso muestra «Deshacer» y lo llama al pulsarlo */
  deshacer?: () => unknown
  duracion?: number
}

type Avisar = (texto: string, opciones?: Opciones) => void

const Contexto = createContext<Avisar>(() => {})

// eslint-disable-next-line react-refresh/only-export-components
export const useAvisos = () => useContext(Contexto)

export function AvisosProveedor({ children }: { children: ReactNode }) {
  const [actual, setActual] = useState<{ id: number; texto: string; deshacer?: Opciones['deshacer']; duracion: number } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const id = useRef(0)

  const avisar = useCallback<Avisar>((texto, opciones) => {
    id.current += 1
    setActual({ id: id.current, texto, deshacer: opciones?.deshacer, duracion: opciones?.duracion ?? (opciones?.deshacer ? 6000 : 3500) })
    setAbierto(true)
  }, [])
  const valor = useMemo(() => avisar, [avisar])

  const deshacer = () => {
    const f = actual?.deshacer
    setAbierto(false)
    if (!f) return
    Promise.resolve(f()).then(() => avisar('Acción deshecha.')).catch(() => avisar('No se pudo deshacer.'))
  }

  return (
    <Contexto.Provider value={valor}>
      {children}
      <Snackbar
        key={actual?.id}
        open={abierto}
        autoHideDuration={actual?.duracion}
        onClose={(_, razon) => { if (razon !== 'clickaway') setAbierto(false) }}
        message={actual?.texto}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 'calc(86px + env(safe-area-inset-bottom)) !important', md: '24px !important' } }}
        action={actual?.deshacer ? <Button color="inherit" size="small" onClick={deshacer} sx={{ fontWeight: 700 }}>Deshacer</Button> : undefined}
      />
    </Contexto.Provider>
  )
}
