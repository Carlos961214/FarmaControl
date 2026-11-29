// Escáner de códigos de barras con la cámara trasera del celular.
// Usa el BarcodeDetector nativo del navegador cuando existe (Chrome en Android) y, si no,
// el mismo detector compilado a WebAssembly (iPhone y otros). Escanea de forma continua
// y entrega cada código al flujo de venta para su validación.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarcodeDetector as Ponyfill, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { IcCerrar } from './iconos'

// El .wasm se sirve desde la propia app, no desde un CDN
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
})

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

interface Detector {
  detect(fuente: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>
}

async function crearDetector(): Promise<Detector> {
  const Nativo = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
  if (Nativo) {
    try {
      const soportados = await Nativo.getSupportedFormats()
      if (soportados.includes('ean_13')) return new Nativo({ formats: FORMATOS.filter((f) => soportados.includes(f)) })
    } catch {
      // se usa el detector en WebAssembly
    }
  }
  return new Ponyfill({ formats: FORMATOS as never }) as unknown as Detector
}

/** Dígito de control GS1: descarta lecturas parciales o borrosas de EAN/UPC. */
function eanValido(codigo: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(codigo)) return false
  const d = codigo.split('').map(Number)
  const control = d.pop()!
  const suma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (suma % 10)) % 10 === control
}

let audio: AudioContext | null = null
function pitar(ok: boolean) {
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

export interface ResultadoLectura {
  ok: boolean
  titulo: string
  detalle?: string
}

export default function EscanerCamara({ alLeer, cerrar, resumen, codigoInicial = '', carritoResumen, verCarrito, ingresarCodigo }: {
  /** Recibe el código leído y devuelve qué pasó, para mostrarlo sobre la cámara. */
  alLeer: (codigo: string) => ResultadoLectura
  cerrar: () => void
  resumen: string
  codigoInicial?: string
  carritoResumen?: string
  verCarrito?: () => void
  ingresarCodigo?: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const pista = useRef<MediaStreamTrack | null>(null)
  const alLeerRef = useRef(alLeer)
  const codigoInicialRef = useRef(codigoInicial)
  alLeerRef.current = alLeer
  const [estado, setEstado] = useState<'iniciando' | 'listo' | 'error'>('iniciando')
  const [error, setError] = useState('')
  const [ultimo, setUltimo] = useState<ResultadoLectura | null>(null)
  const [destello, setDestello] = useState<'ok' | 'mal' | null>(null)
  const [linterna, setLinterna] = useState<boolean | null>(null)

  useEffect(() => {
    let vivo = true
    let stream: MediaStream | null = null
    let ultimoCodigo = codigoInicialRef.current
    let ultimoMomento = ultimoCodigo ? Date.now() : 0
    let ocupado = false
    let temporizador = 0

    const iniciar = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setEstado('error')
        setError('El navegador solo permite la cámara en páginas seguras (https). Abre la app con la dirección https que te pasé.')
        return
      }
      try {
        const [detector, s] = await Promise.all([
          crearDetector(),
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
          }),
        ])
        if (!vivo) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        const track = s.getVideoTracks()[0]
        pista.current = track
        // Enfoque continuo cuando el celular lo permite: lee mejor las cajas pequeñas
        const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean }
        if (caps.focusMode?.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
        }
        if (caps.torch) setLinterna(false)
        const v = video.current!
        v.srcObject = s
        await v.play()
        setEstado('listo')

        const ciclo = async () => {
          if (!vivo) return
          if (!ocupado && v.readyState >= 2) {
            ocupado = true
            try {
              const codigos = await detector.detect(v)
              for (const c of codigos) {
                const codigo = c.rawValue.trim()
                if (c.format !== 'code_128' && !eanValido(codigo)) continue
                const ahora = Date.now()
                // La misma caja frente a la cámara no se cuenta dos veces seguidas
                if (codigo === ultimoCodigo && ahora - ultimoMomento < 1200) {
                  ultimoMomento = ahora
                  continue
                }
                ultimoCodigo = codigo
                ultimoMomento = ahora
                const r = alLeerRef.current(codigo)
                pitar(r.ok)
                navigator.vibrate?.(r.ok ? 60 : [80, 60, 80])
                setUltimo(r)
                setDestello(r.ok ? 'ok' : 'mal')
                window.setTimeout(() => setDestello(null), 350)
                break
              }
            } catch {
              // un cuadro que no se pudo analizar: se sigue con el siguiente
            }
            ocupado = false
          }
          temporizador = window.setTimeout(ciclo, 60)
        }
        ciclo()
      } catch (e) {
        if (!vivo) return
        const nombre = (e as DOMException)?.name
        setEstado('error')
        setError(
          nombre === 'NotAllowedError'
            ? 'No diste permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio y vuelve a intentarlo.'
            : nombre === 'NotFoundError'
              ? 'No se encontró una cámara en este dispositivo.'
              : 'No se pudo abrir la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.',
        )
      }
    }
    iniciar()

    return () => {
      vivo = false
      window.clearTimeout(temporizador)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const alternarLinterna = () => {
    const t = pista.current
    if (!t || linterna === null) return
    const nuevo = !linterna
    t.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] }).then(() => setLinterna(nuevo)).catch(() => setLinterna(null))
  }

  // Portal al body: los contenedores animados de la página no deben recortar la vista de cámara
  return createPortal(
    <div className="cam" role="dialog" aria-modal="true" aria-label="Escanear con la cámara">
      <video ref={video} playsInline muted className="cam-video" />
      <div className={`cam-marco ${destello ?? ''}`}>
        <span className="cam-linea" />
      </div>

      <div className="cam-top">
        <button type="button" className="cam-btn" aria-label="Cerrar cámara" onClick={cerrar}><IcCerrar size={22} /></button>
        <span>Apunta al código de barras de la caja</span>
        {linterna !== null && (
          <button type="button" className={`cam-btn ${linterna ? 'on' : ''}`} aria-label={linterna ? 'Apagar linterna' : 'Encender linterna'} onClick={alternarLinterna}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 2h8l-2 6v3H10V8L8 2z" /><path d="M10 11h4v10h-4z" />
            </svg>
          </button>
        )}
      </div>

      <div className="cam-abajo">
        {estado === 'iniciando' && <div className="cam-msg">Abriendo la cámara…</div>}
        {estado === 'error' && <div className="cam-msg mal">{error}</div>}
        {estado === 'listo' && ultimo && (
          <div className={`cam-msg ${ultimo.ok ? 'ok' : 'mal'}`}>
            <b>{ultimo.titulo}</b>
            {ultimo.detalle && <span>{ultimo.detalle}</span>}
          </div>
        )}
        {estado === 'listo' && !ultimo && <div className="cam-msg">Listo. Escanea un código de barras para continuar.</div>}
        {carritoResumen && verCarrito && (
          <button type="button" className="cam-carrito" onClick={verCarrito}>
            Carrito <b>{carritoResumen}</b>
          </button>
        )}
        {ingresarCodigo && (
          <button type="button" className="cam-manual" onClick={ingresarCodigo}>Ingresar código</button>
        )}
        <button type="button" className="b p lg cam-listo" onClick={cerrar}>{resumen}</button>
      </div>
    </div>,
    document.body,
  )
}
