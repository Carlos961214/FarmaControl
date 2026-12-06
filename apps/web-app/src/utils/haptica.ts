// Respuesta háptica (vibración corta) para que los toques se sientan inmediatos.
// Funciona en Android (Chrome); iPhone/Safari no permite vibrar desde una página web y simplemente no hace nada.
const CLAVE = 'farmacontrol.haptica'

let activa = true
try {
  activa = localStorage.getItem(CLAVE) !== 'no'
} catch {
  // sin almacenamiento: queda activa
}

const puede = () => activa && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
const vibrar = (patron: number | number[]) => {
  if (puede()) navigator.vibrate(patron)
}

export const haptica = {
  /** Toque ligero: botones, pestañas, filas. */
  toque: () => vibrar(8),
  /** Toque firme: acciones principales y el botón Vender. */
  firme: () => vibrar(16),
  /** Guardado o venta hecha: doble pulso suave. */
  exito: () => vibrar([14, 45, 22]),
  /** Algo falló o hay un aviso: tres pulsos cortos. */
  error: () => vibrar([32, 55, 32, 55, 32]),
  /** Lectura de cámara correcta o fallida. */
  lectura: (ok: boolean) => (ok ? vibrar(40) : vibrar([60, 50, 60])),
}

export const hapticaActiva = () => activa
export const hapticaDisponible = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

export function fijarHaptica(valor: boolean) {
  activa = valor
  try {
    localStorage.setItem(CLAVE, valor ? 'si' : 'no')
  } catch {
    // no se pudo guardar la preferencia
  }
  if (valor) vibrar(20)
}

/**
 * Un solo oyente para toda la app: al tocar un botón, enlace o fila vibra suave. Se usa «click» (no «pointerdown»)
 * para no vibrar al empezar a desplazar la pantalla con el dedo.
 */
export function instalarHaptica() {
  if (typeof document === 'undefined') return
  document.addEventListener(
    'click',
    (e) => {
      if (!puede() || !(e.target instanceof Element)) return
      const el = e.target.closest<HTMLElement>('button, a[href], [role="button"], [role="tab"], summary, label.tap, input[type="checkbox"], input[type="radio"]')
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
      // Los botones principales y el de Vender dan un toque más firme
      if (el.matches('.b.p, .bn-c, .MuiButton-contained')) haptica.firme()
      else haptica.toque()
    },
    { capture: true, passive: true },
  )
}
