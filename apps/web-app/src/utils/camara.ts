// Apertura de la cámara trasera, compartida por el escáner de códigos y el lector de lote.

// Entre un producto y el siguiente la cámara se cierra y se vuelve a abrir. Encenderla es lo que más
// demora, así que al cerrar el escáner se deja viva unos segundos.
const ESPERA_MS = 15_000
let guardada: MediaStream | null = null
let apagado = 0

const detener = (s: MediaStream) => s.getTracks().forEach((t) => t.stop())
const viva = (s: MediaStream) => s.getVideoTracks()[0]?.readyState === 'live'

function tomarGuardada(): MediaStream | null {
  window.clearTimeout(apagado)
  const s = guardada
  guardada = null
  return s && viva(s) ? s : null
}

function apagarGuardada(): void {
  window.clearTimeout(apagado)
  if (guardada) detener(guardada)
  guardada = null
}

/** El escáner se cerró: la cámara queda lista por si se abre otra vez enseguida. */
export function soltarCamara(s: MediaStream | null): void {
  if (!s) return
  if (!viva(s) || document.visibilityState !== 'visible') return detener(s)
  apagarGuardada()
  // La linterna no queda encendida mientras espera
  s.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] }).catch(() => {})
  guardada = s
  apagado = window.setTimeout(apagarGuardada, ESPERA_MS)
}

// Al salir de la app o bloquear la pantalla se apaga de inmediato
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') apagarGuardada() })
}

/** Pide la cámara trasera; si el celular no acepta la resolución pedida, prueba con menos. */
export async function pedirCamara(): Promise<MediaStream> {
  const viva = tomarGuardada()
  if (viva) return viva
  const intentos: MediaTrackConstraints[] = [
    { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    { facingMode: { ideal: 'environment' } },
  ]
  let ultimoError: unknown = null
  for (const video of intentos) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video })
    } catch (e) {
      ultimoError = e
      const nombre = (e as DOMException)?.name
      if (nombre === 'NotAllowedError' || nombre === 'SecurityError') throw e
    }
  }
  throw ultimoError
}

/**
 * Enfoque continuo y un poco de zoom (deja leer sin acercar tanto la caja, donde la cámara
 * ya no enfoca). Devuelve si el celular tiene linterna.
 */
export function ajustarPista(track: MediaStreamTrack, zoom: number): boolean {
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean; zoom?: { min: number; max: number } }
  const avanzado: MediaTrackConstraintSet[] = []
  if (caps.focusMode?.includes('continuous')) avanzado.push({ focusMode: 'continuous' } as MediaTrackConstraintSet)
  if (caps.zoom && caps.zoom.max >= zoom && caps.zoom.min <= zoom) avanzado.push({ zoom } as MediaTrackConstraintSet)
  for (const r of avanzado) track.applyConstraints({ advanced: [r] }).catch(() => {})
  return !!caps.torch
}

export function mensajeErrorCamara(e: unknown): string {
  const nombre = (e as DOMException)?.name
  return nombre === 'NotAllowedError'
    ? 'No diste permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio y vuelve a intentarlo.'
    : nombre === 'NotFoundError'
      ? 'No se encontró una cámara en este dispositivo.'
      : 'No se pudo abrir la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.'
}

export const ERROR_CAMARA_INSEGURA = 'El navegador solo permite la cámara en páginas seguras (https). Abre la app con la dirección https que te pasé.'

