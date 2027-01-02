import { useCallback, useEffect, useRef, useState } from 'react'

export const FALLOS_PARA_OFRECER = 2
export const ESPERA_PARA_OFRECER_MS = 5000

/**
 * Cuándo ofrecer «Continuar sin escanear»: tras dos lecturas que no sirven, tras 5 s sin leer
 * nada o si la cámara no abre. Una lectura buena lo esconde y vuelve a contar.
 */
export function useSinEscanear(estado: 'iniciando' | 'listo' | 'error') {
  const [ofrecer, setOfrecer] = useState(false)
  const [fallos, setFallos] = useState(0)
  const [ronda, setRonda] = useState(0)
  const cuenta = useRef(0)

  const registrar = useCallback((ok: boolean) => {
    cuenta.current = ok ? 0 : cuenta.current + 1
    setFallos(cuenta.current)
    if (ok) {
      setOfrecer(false)
      setRonda((r) => r + 1)
    } else if (cuenta.current >= FALLOS_PARA_OFRECER) setOfrecer(true)
  }, [])

  useEffect(() => {
    if (estado === 'error') setOfrecer(true)
    if (estado !== 'listo') return
    const t = window.setTimeout(() => setOfrecer(true), ESPERA_PARA_OFRECER_MS)
    return () => window.clearTimeout(t)
  }, [estado, ronda])

  return { ofrecer, fallos, registrar }
}
