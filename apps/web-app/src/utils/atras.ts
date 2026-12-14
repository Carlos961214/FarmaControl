// Botón «atrás» del teléfono para capas dentro de una pantalla (cámara, pago, hojas, menús).
// Al abrir una capa se agrega una entrada al historial; «atrás» la cierra en lugar de salir de la pantalla.
// Si una capa se cierra y otra se abre en el mismo instante (p. ej. de la cámara al pago) reutilizan la misma entrada.
import { useEffect, useRef } from 'react'

let deuda = 0
let temporizador = 0

function liquidar() {
  window.clearTimeout(temporizador)
  temporizador = window.setTimeout(() => {
    // Solo se retrocede si la entrada actual sigue siendo de una capa: si se navegó a otra pantalla
    // (p. ej. un enlace dentro de la hoja «Más») no se debe deshacer esa navegación.
    const estado = window.history.state as { capa?: string } | null
    if (deuda > 0 && estado?.capa) window.history.go(-deuda)
    deuda = 0
  }, 0)
}

export function useAtras(abierta: boolean, cerrar: () => void) {
  const cerrarRef = useRef(cerrar)
  cerrarRef.current = cerrar
  useEffect(() => {
    if (!abierta) return
    const id = Math.random().toString(36).slice(2)
    const estado = { ...(window.history.state as object | null), capa: id }
    if (deuda > 0) {
      deuda--
      window.clearTimeout(temporizador)
      window.history.replaceState(estado, '')
      if (deuda > 0) liquidar()
    } else {
      window.history.pushState(estado, '')
    }
    let porAtras = false
    const alAtras = () => {
      if ((window.history.state as { capa?: string } | null)?.capa === id) return
      porAtras = true
      window.removeEventListener('popstate', alAtras)
      cerrarRef.current()
    }
    window.addEventListener('popstate', alAtras)
    return () => {
      window.removeEventListener('popstate', alAtras)
      if (!porAtras && (window.history.state as { capa?: string } | null)?.capa === id) {
        deuda++
        liquidar()
      }
    }
  }, [abierta])
}
