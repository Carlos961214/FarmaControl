// Escáner de códigos de barras con la cámara trasera del celular.
// Usa el BarcodeDetector nativo del navegador cuando existe (Chrome en Android) y, si no,
// el mismo detector compilado a WebAssembly (iPhone y otros). Escanea de forma continua
// y entrega cada código al flujo de venta para su validación.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { codigoAceptable, crearLector, type Lectura } from '../utils/lectorRapido'
import { ajustarPista, ERROR_CAMARA_INSEGURA, mensajeErrorCamara, pedirCamara, pitar } from '../utils/camara'
import { IcCerrar } from './iconos'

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
    let temporizador = 0
    let vigilante = 0
    let ultimoCuadro = Date.now()
    let reiniciando = false
    let lector: Awaited<ReturnType<typeof crearLector>> | null = null
    const lectorListo = crearLector().then((l) => (lector = l))

    const detener = () => {
      window.clearTimeout(temporizador)
      stream?.getTracks().forEach((t) => t.stop())
      stream = null
    }

    const procesar = (lecturas: Lectura[]) => {
      for (const l of lecturas) {
        const codigo = codigoAceptable(l)
        if (!codigo) continue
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
        return
      }
    }

    const iniciar = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setEstado('error')
        setError(ERROR_CAMARA_INSEGURA)
        return
      }
      try {
        const [, s] = await Promise.all([lectorListo, pedirCamara()])
        if (!vivo) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        const track = s.getVideoTracks()[0]
        pista.current = track
        // Si el sistema corta la cámara (llamada, otra app, pantalla bloqueada) se vuelve a abrir
        track.addEventListener('ended', () => void reiniciar())
        setLinterna(ajustarPista(track, 1.6) ? false : null)
        const v = video.current!
        v.srcObject = s
        await v.play().catch(() => {})
        setEstado('listo')
        ultimoCuadro = Date.now()

        // Ciclo: dos lecturas del centro por cada una del cuadro completo
        let turno = 0
        const conCuadros = typeof v.requestVideoFrameCallback === 'function'
        const ciclo = async () => {
          if (!vivo || stream !== s) return
          if (v.readyState >= 2 && lector) {
            ultimoCuadro = Date.now()
            try {
              procesar(await lector(v, turno++ % 3 === 2))
            } catch {
              // un cuadro que no se pudo analizar: se sigue con el siguiente
            }
          }
          if (!vivo || stream !== s) return
          if (conCuadros) v.requestVideoFrameCallback(() => void ciclo())
          else temporizador = window.setTimeout(() => void ciclo(), 16)
        }
        void ciclo()
      } catch (e) {
        if (!vivo) return
        setEstado('error')
        setError(mensajeErrorCamara(e))
      }
    }

    const reiniciar = async () => {
      if (!vivo || reiniciando) return
      reiniciando = true
      // La caja que siga frente a la cámara al reconectar no se cuenta otra vez
      if (ultimoCodigo) ultimoMomento = Date.now() + 2000
      detener()
      setEstado('iniciando')
      await iniciar()
      reiniciando = false
    }

    // Al volver a la app, o si el video se congela, se reabre la cámara sola
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      const t = pista.current
      if (!t || t.readyState === 'ended' || video.current?.paused) void reiniciar()
    }
    document.addEventListener('visibilitychange', alVolver)
    vigilante = window.setInterval(() => {
      if (document.visibilityState === 'visible' && stream && Date.now() - ultimoCuadro > 4000) void reiniciar()
    }, 2000)

    void iniciar()

    return () => {
      vivo = false
      window.clearInterval(vigilante)
      document.removeEventListener('visibilitychange', alVolver)
      detener()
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
