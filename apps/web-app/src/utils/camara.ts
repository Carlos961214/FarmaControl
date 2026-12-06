import { haptica } from './haptica'
// Apertura de la cámara trasera, compartida por el escáner de códigos y el lector de lote.

/** Pide la cámara trasera; si el celular no acepta la resolución pedida, prueba con menos. */
export async function pedirCamara(): Promise<MediaStream> {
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

let audio: AudioContext | null = null
export function pitar(ok: boolean) {
  haptica.lectura(ok)
  try {
    audio ??= new AudioContext()
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = ok ? 1650 : 330
    g.gain.value = 0.12
    o.connect(g).connect(audio.destination)
    o.start()
    o.stop(audio.currentTime + (ok ? 0.09 : 0.25))
  } catch {
    // sin sonido
  }
}
