// Lector de lote y fecha de vencimiento con la cámara.
// Vigila el recuadro y, cuando la imagen queda quieta y nítida, toma solo ese recorte y lo
// envía a leer. Si la lectura es segura la pone de una vez; si hay dudas muestra las opciones.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as api from '../api/store'
import { ApiError, type LecturaLote } from '../api/types'
import { ajustarPista, ERROR_CAMARA_INSEGURA, mensajeErrorCamara, pedirCamara, soltarCamara } from '../utils/camara'
import { haptica } from '../utils/haptica'
import { fecha as formatoFecha } from '../utils/formato'
import { IcCerrar } from './iconos'
import { useMovil } from '../utils/useMovil'
import { Objeto3D } from './Objeto3D'
import { CabEscaner, Esquinas, Linterna } from './EscanerPartes'
import { calentarOcrLocal, leerLoteLocal, ocrLocalListo } from '../utils/ocrLocal'

export type CampoLote = 'lote' | 'vencimiento'

export interface LoteConocido {
  codigo: string
  fechaVencimiento: string
}

interface Opcion {
  valor: string
  etiqueta: string
  detalle?: string
}

type Fase = 'iniciando' | 'buscando' | 'leyendo' | 'elegir' | 'error'

const INTERVALO_MS = 140
const QUIETO_MS = 150
const MAX_AUTOMATICOS = 3
const LADO_MAX_ENVIO = 900

/** Lote y vencimiento que ya conoce el formulario, más lo aplicado aquí. */
interface Estado {
  lote: string
  vence: string
}

/** Devuelve la lectura del servidor, o la del teléfono si llega antes y ya trae el dato que se busca. */
function competir(servidor: Promise<LecturaLote>, local: Promise<LecturaLote | null>, campo: CampoLote): Promise<LecturaLote> {
  const sirve = (l: LecturaLote) => (campo === 'lote' ? l.lotes.length > 0 : l.vencimientos.length > 0)
  return new Promise((ok, mal) => {
    let fin = false
    const dar = (l: LecturaLote) => { if (!fin) { fin = true; ok(l) } }
    servidor.then(dar, (e) => {
      // El servidor falló: se usa lo del teléfono si lo hay
      void local.then((l) => { if (fin) return; if (l) dar(l); else { fin = true; mal(e) } })
    })
    // Margen para que el servidor (más preciso) llegue antes de conformarse con el del teléfono
    void local.then((l) => { if (l && sirve(l)) window.setTimeout(() => dar(l), 700) })
  })
}

export default function EscanerTexto({ inicial, lote, vence, lotesConocidos, alLote, alVence, cerrar }: {
  inicial: CampoLote
  lote: string
  vence: string
  /** Lotes ya registrados del producto: si la lectura coincide con uno, se toma sin preguntar. */
  lotesConocidos: LoteConocido[]
  alLote: (valor: string) => void
  alVence: (fecha: string) => void
  cerrar: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const marco = useRef<HTMLDivElement>(null)
  const pista = useRef<MediaStreamTrack | null>(null)
  const [objetivo, setObjetivo] = useState<CampoLote>(inicial)
  const [fase, setFase] = useState<Fase>('iniciando')
  const [aviso, setAviso] = useState<{ tono: '' | 'ok' | 'mal'; titulo: string; detalle?: string } | null>(null)
  const [opciones, setOpciones] = useState<Opcion[]>([])
  const [quieto, setQuieto] = useState(false)
  const [linterna, setLinterna] = useState<boolean | null>(null)
  const [destello, setDestello] = useState<'ok' | 'mal' | null>(null)

  // Refs para que el ciclo de la cámara (un solo efecto) vea siempre lo último
  const faseRef = useRef<Fase>('iniciando')
  const objetivoRef = useRef<CampoLote>(inicial)
  const estado = useRef<Estado>({ lote, vence })
  const automaticos = useRef(0)
  const capturar = useRef<() => void>(() => {})
  const vivo = useRef(true)
  const props = useRef({ alLote, alVence, cerrar, lotesConocidos })
  props.current = { alLote, alVence, cerrar, lotesConocidos }

  const cambiarFase = (f: Fase) => {
    faseRef.current = f
    setFase(f)
  }

  const destellar = (ok: boolean) => {
    haptica.lectura(ok)
    setDestello(ok ? 'ok' : 'mal')
    window.setTimeout(() => setDestello(null), 400)
  }

  const irA = (campo: CampoLote) => {
    objetivoRef.current = campo
    setObjetivo(campo)
    automaticos.current = 0
    setOpciones([])
  }

  /** Tras completar un campo: pasa al que falta o termina. */
  const siguiente = (titulo: string, detalle?: string) => {
    destellar(true)
    const falta: CampoLote | null = !estado.current.lote ? 'lote' : !estado.current.vence ? 'vencimiento' : null
    if (!falta) {
      setAviso({ tono: 'ok', titulo, detalle: detalle ?? 'Lote y vencimiento listos. Revísalos en el formulario.' })
      cambiarFase('leyendo')
      window.setTimeout(() => { if (vivo.current) props.current.cerrar() }, 900)
      return
    }
    irA(falta)
    setAviso({ tono: 'ok', titulo, detalle: falta === 'vencimiento' ? 'Ahora enfoca la fecha de vencimiento.' : 'Ahora enfoca el número de lote.' })
    cambiarFase('buscando')
  }

  const ponerLote = (valor: string) => {
    estado.current.lote = valor
    props.current.alLote(valor)
    // Un lote ya registrado tiene su fecha: se toma de ahí si aún no hay una
    const conocido = props.current.lotesConocidos.find((l) => l.codigo === valor)
    if (conocido && !estado.current.vence) {
      estado.current.vence = conocido.fechaVencimiento
      props.current.alVence(conocido.fechaVencimiento)
      return `Lote ${valor} · ya registrado, vence ${formatoFecha(conocido.fechaVencimiento)}`
    }
    return `Lote ${valor}`
  }

  const ponerVence = (f: string) => {
    estado.current.vence = f
    props.current.alVence(f)
    return `Vence ${formatoFecha(f)}`
  }

  const elegir = (o: Opcion) => {
    setOpciones([])
    siguiente(objetivoRef.current === 'lote' ? ponerLote(o.valor) : ponerVence(o.valor))
  }

  const procesar = (r: LecturaLote) => {
    const campo = objetivoRef.current
    const conocidos = props.current.lotesConocidos
    const titulos: string[] = []

    // Lote: si coincide con uno ya registrado se toma; si la primera lectura es segura y no
    // compite con otra igual de segura, también.
    const lotes = [...r.lotes].sort((a, b) =>
      Number(conocidos.some((l) => l.codigo === b.valor)) - Number(conocidos.some((l) => l.codigo === a.valor)))
    const loteSeguro = lotes.find((o) => conocidos.some((l) => l.codigo === o.valor))
      ?? (lotes[0]?.confianza === 'alta' && lotes[1]?.confianza !== 'alta' ? lotes[0] : undefined)
    const fechas = r.vencimientos
    const fechaSegura = fechas[0]?.confianza === 'alta' && fechas[1]?.confianza !== 'alta' ? fechas[0] : undefined

    // El campo que se está leyendo se reemplaza; el otro solo se llena si está vacío
    let objetivoListo = false
    if (loteSeguro && (campo === 'lote' || !estado.current.lote)) {
      titulos.push(ponerLote(loteSeguro.valor))
      objetivoListo ||= campo === 'lote'
    }
    if (fechaSegura && (campo === 'vencimiento' || !estado.current.vence)) {
      titulos.push(ponerVence(fechaSegura.fecha))
      objetivoListo ||= campo === 'vencimiento'
    }
    if (objetivoListo) {
      siguiente(titulos.join(' · '))
      return
    }

    // Hay lecturas pero con dudas: se ofrecen para escoger
    const dudas: Opcion[] = campo === 'lote'
      ? lotes.map((o) => ({
          valor: o.valor,
          etiqueta: o.valor,
          detalle: conocidos.some((l) => l.codigo === o.valor) ? 'Ya registrado' : o.confianza === 'alta' ? 'Lectura clara' : o.confianza === 'media' ? 'Probable' : 'Dudosa',
        }))
      : fechas.map((o) => ({
          valor: o.fecha,
          etiqueta: formatoFecha(o.fecha),
          detalle: `Impreso «${o.texto}»${o.solo_mes ? ' · último día del mes' : ''}`,
        }))
    if (dudas.length) {
      if (titulos.length) haptica.lectura(true)
      setOpciones(dudas)
      setAviso({
        tono: '',
        titulo: campo === 'lote' ? '¿Cuál es el lote?' : '¿Cuál es la fecha de vencimiento?',
        detalle: titulos.length ? `${titulos.join(' · ')}. Escoge la opción que coincide con la caja.` : 'Escoge la opción que coincide con la caja.',
      })
      cambiarFase('elegir')
      return
    }

    destellar(false)
    automaticos.current++
    setAviso({
      tono: 'mal',
      titulo: campo === 'lote' ? 'No se encontró el lote' : 'No se encontró la fecha de vencimiento',
      detalle: automaticos.current >= MAX_AUTOMATICOS
        ? 'Acerca la cámara, enciende la linterna si hay reflejo y toca «Leer ahora».'
        : 'Pon el texto dentro del recuadro y mantén quieto el celular.',
    })
    cambiarFase('buscando')
  }

  useEffect(() => {
    vivo.current = true
    let stream: MediaStream | null = null
    let intervalo = 0
    let previo: Uint8ClampedArray | null = null
    let quietoDesde = 0
    let inicioBusqueda = Date.now()
    let mejorNitidez = 0
    const muestra = document.createElement('canvas')
    const cm = muestra.getContext('2d', { willReadFrequently: true })

    /** Parte del video que está dentro del recuadro (el video se muestra con object-fit: cover). */
    const region = () => {
      const v = video.current, m = marco.current
      if (!v || !m || !v.videoWidth) return null
      const vr = v.getBoundingClientRect(), mr = m.getBoundingClientRect()
      const escala = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight)
      const dx = (vr.width - v.videoWidth * escala) / 2
      const dy = (vr.height - v.videoHeight * escala) / 2
      // Margen extra: el rótulo («LOTE:», «VENCE:») suele quedar justo fuera del recuadro
      const mx = mr.width * 0.12, my = mr.height * 0.35
      const x = Math.max(0, (mr.left - mx - vr.left - dx) / escala)
      const y = Math.max(0, (mr.top - my - vr.top - dy) / escala)
      const w = Math.min(v.videoWidth - x, (mr.width + 2 * mx) / escala)
      const h = Math.min(v.videoHeight - y, (mr.height + 2 * my) / escala)
      return w > 20 && h > 10 ? { x, y, w, h } : null
    }

    const enviar = async () => {
      const v = video.current
      const r = region()
      if (!v || !r || faseRef.current !== 'buscando') return
      cambiarFase('leyendo')
      setAviso({ tono: '', titulo: 'Leyendo…', detalle: objetivoRef.current === 'lote' ? 'Buscando el número de lote.' : 'Buscando la fecha de vencimiento.' })
      const escala = Math.min(1, LADO_MAX_ENVIO / r.w)
      const c = document.createElement('canvas')
      c.width = Math.round(r.w * escala)
      c.height = Math.round(r.h * escala)
      c.getContext('2d')!.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height)
      try {
        const blob = await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('foto'))), 'image/jpeg', 0.72))
        // Un fallo pasajero del servidor o de la IA se reintenta una vez sin molestar a quien lee
        const servidor = api.leerLote(blob)
          .catch(async (e: ApiError) => {
            if (e.codigo === 'SIN_CONEXION' || e.codigo === 'LIMITE_LECTURAS_LOTE' || !vivo.current) throw e
            return api.leerLote(blob)
          })
        // Si el lector del teléfono ya está encendido, lee a la vez: gana el primero que dé algo útil
        const local = ocrLocalListo() ? leerLoteLocal(c).then((x) => x, () => null) : null
        const lectura = await (local ? competir(servidor, local, objetivoRef.current) : servidor)
          .catch(async (e: ApiError) => {
            // El lector principal no respondió: se lee en el propio teléfono (gratis y sin internet)
            if (!vivo.current || [400, 413, 415].includes(e.statusCode)) throw e
            setAviso({ tono: '', titulo: 'Leyendo en el teléfono…', detalle: 'El lector principal no respondió. Esto puede tardar unos segundos.' })
            try {
              return await leerLoteLocal(c)
            } catch {
              throw e
            }
          })
        if (!vivo.current) return
        procesar(lectura)
      } catch (e) {
        if (!vivo.current) return
        destellar(false)
        automaticos.current = MAX_AUTOMATICOS // tras un error no se reintenta solo
        const err = e as ApiError
        setAviso({
          tono: 'mal',
          titulo: err.codigo === 'SIN_CONEXION' ? 'Sin conexión' : 'No se pudo leer',
          detalle: err.codigo === 'SIN_CONEXION'
            ? 'Leer con la cámara necesita internet. Dicta o escribe el dato.'
            : `${err.message ?? 'Intenta de nuevo.'} Puedes tocar «Leer ahora», dictarlo o escribirlo.`,
        })
        cambiarFase('buscando')
      } finally {
        previo = null
        quietoDesde = 0
        inicioBusqueda = Date.now()
        mejorNitidez = 0
      }
    }
    capturar.current = () => {
      if (faseRef.current === 'elegir') { setOpciones([]); cambiarFase('buscando') }
      void enviar()
    }

    /** Mide movimiento y nitidez del recuadro para disparar la lectura sola. */
    const vigilar = () => {
      const v = video.current
      if (faseRef.current !== 'buscando' || !v || v.readyState < 2 || !cm) return
      const r = region()
      if (!r) return
      const W = 160
      const H = Math.max(24, Math.round((W * r.h) / r.w))
      muestra.width = W
      muestra.height = H
      cm.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, W, H)
      const px = cm.getImageData(0, 0, W, H).data
      const gris = new Uint8ClampedArray(W * H)
      let suma = 0
      for (let i = 0; i < W * H; i++) {
        gris[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8
        suma += gris[i]
      }
      const media = suma / (W * H)
      let varianza = 0, movimiento = 0, lap = 0
      for (let i = 0; i < W * H; i++) {
        varianza += (gris[i] - media) ** 2
        if (previo) movimiento += Math.abs(gris[i] - previo[i])
      }
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x
          const l = 4 * gris[i] - gris[i - 1] - gris[i + 1] - gris[i - W] - gris[i + W]
          lap += l * l
        }
      }
      const contraste = Math.sqrt(varianza / (W * H))
      const nitidez = lap / ((W - 2) * (H - 2))
      movimiento = previo ? movimiento / (W * H) : 99
      previo = gris
      const ahora = Date.now()
      mejorNitidez = Math.max(mejorNitidez * 0.97, nitidez)
      const estable = movimiento < 6
      if (!estable) quietoDesde = 0
      else if (!quietoDesde) quietoDesde = ahora
      const listo = estable && contraste > 10 && nitidez > 25 && nitidez >= mejorNitidez * 0.55
      setQuieto(listo)
      if (automaticos.current >= MAX_AUTOMATICOS) return
      const esperado = ahora - inicioBusqueda
      // Quieto y enfocado, o lleva rato buscando y hay algo con contraste en el recuadro
      if ((listo && quietoDesde && ahora - quietoDesde >= QUIETO_MS && esperado > 300) || (esperado > 6000 && contraste > 10 && estable)) {
        setQuieto(false)
        void enviar()
      }
    }

    const iniciar = async () => {
      // Mientras se abre la cámara, se despierta el servidor y la conexión: la primera lectura
      // no paga el arranque en frío
      api.precalentarServidor()
      calentarOcrLocal()
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        cambiarFase('error')
        setAviso({ tono: 'mal', titulo: 'Cámara no disponible', detalle: ERROR_CAMARA_INSEGURA })
        return
      }
      try {
        const s = await pedirCamara()
        if (!vivo.current) { soltarCamara(s); return }
        stream = s
        const track = s.getVideoTracks()[0]
        pista.current = track
        setLinterna(ajustarPista(track, 1.4) ? false : null)
        const v = video.current!
        v.srcObject = s
        await v.play().catch(() => {})
        inicioBusqueda = Date.now()
        cambiarFase('buscando')
        intervalo = window.setInterval(vigilar, INTERVALO_MS)
      } catch (e) {
        if (!vivo.current) return
        cambiarFase('error')
        setAviso({ tono: 'mal', titulo: 'No se abrió la cámara', detalle: mensajeErrorCamara(e) })
      }
    }

    // Al volver a la app la cámara puede quedar cortada: se reabre
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      if (pista.current?.readyState === 'ended' || video.current?.paused) {
        window.clearInterval(intervalo)
        stream?.getTracks().forEach((t) => t.stop())
        void iniciar()
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    void iniciar()
    return () => {
      vivo.current = false
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', alVolver)
      soltarCamara(stream)
    }
    // El ciclo lee todo por refs: se monta una sola vez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const alternarLinterna = () => {
    const t = pista.current
    if (!t || linterna === null) return
    const nuevo = !linterna
    t.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] }).then(() => setLinterna(nuevo)).catch(() => setLinterna(null))
  }

  const cambiarObjetivo = (c: CampoLote) => {
    if (c === objetivo) return
    irA(c)
    setAviso(null)
    if (faseRef.current === 'elegir') cambiarFase('buscando')
  }

  const movil = useMovil()
  const tarjeta = (campo: CampoLote, objeto: string, nombre: string, valor: string) => (
    <button type="button" role="tab" aria-selected={objetivo === campo} className={`cam-dato${objetivo === campo ? ' on' : ''}`} onClick={() => cambiarObjetivo(campo)}>
      <Objeto3D de={objeto} />
      <small>{nombre}</small>
      <b className={valor ? 'mono' : 'falta'}>{valor || 'Falta'}</b>
      <em>{valor ? '✓ Listo' : objetivo === campo ? 'Leyendo este' : 'Toca para leer'}</em>
    </button>
  )

  if (movil) {
    return createPortal(
      <div className="cam cam-in cam-lote" role="dialog" aria-modal="true" aria-label="Leer lote y vencimiento con la cámara">
        <video ref={video} playsInline muted className="cam-video" />
        <div ref={marco} className={`cam-marco texto ${destello ?? (quieto && fase === 'buscando' ? 'quieto' : '')}`}>
          <Esquinas />
          {fase === 'leyendo' && <span className="cam-leyendo" aria-hidden="true" />}
        </div>
        <CabEscaner objeto="op-entrada" mini="Escaneando" titulo="Lote y vence" cerrar={cerrar} />
        {linterna !== null && <Linterna className="cam-luz" on={linterna} alternar={alternarLinterna} />}
        <p className="cam-guia">
          {objetivo === 'lote' ? 'Pon el LOTE dentro del recuadro' : 'Pon el VENCIMIENTO dentro del recuadro'}
        </p>

        <div className="cam-flota">
          {fase === 'iniciando' ? (
            <div className="cam-pildora espera" role="status"><i /><span><b>Abriendo la cámara…</b></span></div>
          ) : aviso ? (
            <div className={`cam-pildora ${aviso.tono || 'espera'}`} role="status" aria-live="polite">
              <i aria-hidden="true" />
              <span><b>{aviso.titulo}</b>{aviso.detalle && <small>{aviso.detalle}</small>}</span>
            </div>
          ) : fase === 'buscando' && (
            <div className="cam-pildora espera"><i aria-hidden="true" /><span><b>{quieto ? 'Mantén quieto…' : 'Enfoca el texto impreso'}</b></span></div>
          )}
        </div>
        <div className="cam-hoja">
          <span className="cam-asa" aria-hidden="true" />
          {fase === 'elegir' && opciones.length > 0 ? (
            <div className="cam-opciones">
              {opciones.map((o) => (
                <button key={o.valor} type="button" className="cam-opcion" onClick={() => elegir(o)}>
                  <b className={objetivo === 'lote' ? 'mono' : ''}>{o.etiqueta}</b>
                  {o.detalle && <span>{o.detalle}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="cam-datos" role="tablist" aria-label="Qué leer">
              {tarjeta('lote', 'op-stickers', 'Lote', lote)}
              {tarjeta('vencimiento', 'cto-mensual', 'Vencimiento', vence ? formatoFecha(vence) : '')}
            </div>
          )}
          {fase !== 'error' && fase !== 'iniciando' && (
            <button type="button" className="cam-pri" disabled={fase === 'leyendo'} onClick={() => capturar.current()}>
              {fase === 'leyendo' ? 'Leyendo…' : fase === 'elegir' ? 'Ninguna: volver a leer' : 'Leer ahora'}
            </button>
          )}
          <button type="button" className="cam-enlace" onClick={cerrar}>
            {fase === 'error' ? 'Continuar sin escanear' : lote || vence ? 'Usar estos datos' : 'Volver al formulario'}
          </button>
        </div>
      </div>,
      document.body,
    )
  }

  return createPortal(
    <div className="cam" role="dialog" aria-modal="true" aria-label="Leer lote y vencimiento con la cámara">
      <video ref={video} playsInline muted className="cam-video" />
      <div ref={marco} className={`cam-marco texto ${destello ?? (quieto && fase === 'buscando' ? 'quieto' : '')}`}>
        {fase === 'leyendo' && <span className="cam-leyendo" aria-hidden="true" />}
      </div>

      <div className="cam-top">
        <button type="button" className="cam-btn" aria-label="Cerrar cámara" onClick={cerrar}><IcCerrar size={22} /></button>
        <div className="cam-seg" role="tablist" aria-label="Qué leer">
          <button type="button" role="tab" aria-selected={objetivo === 'lote'} className={objetivo === 'lote' ? 'on' : ''} onClick={() => cambiarObjetivo('lote')}>Lote</button>
          <button type="button" role="tab" aria-selected={objetivo === 'vencimiento'} className={objetivo === 'vencimiento' ? 'on' : ''} onClick={() => cambiarObjetivo('vencimiento')}>Vencimiento</button>
        </div>
        {linterna !== null ? (
          <button type="button" className={`cam-btn ${linterna ? 'on' : ''}`} aria-label={linterna ? 'Apagar linterna' : 'Encender linterna'} onClick={alternarLinterna}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 2h8l-2 6v3H10V8L8 2z" /><path d="M10 11h4v10h-4z" />
            </svg>
          </button>
        ) : <span style={{ width: 44 }} />}
      </div>
      <p className="cam-guia">
        {objetivo === 'lote' ? 'Pon el número de LOTE dentro del recuadro' : 'Pon la fecha de VENCIMIENTO dentro del recuadro'}
      </p>

      <div className="cam-abajo">
        {fase === 'iniciando' && <div className="cam-msg">Abriendo la cámara…</div>}
        {aviso && fase !== 'iniciando' && (
          <div className={`cam-msg ${aviso.tono}`} role="status" aria-live="polite">
            <b>{aviso.titulo}</b>
            {aviso.detalle && <span>{aviso.detalle}</span>}
          </div>
        )}
        {!aviso && fase === 'buscando' && (
          <div className="cam-msg">
            <b>{quieto ? 'Mantén quieto…' : 'Enfoca el texto impreso'}</b>
            <span>Se lee solo cuando la imagen está nítida.</span>
          </div>
        )}
        {fase === 'elegir' && opciones.length > 0 && (
          <div className="cam-opciones">
            {opciones.map((o) => (
              <button key={o.valor} type="button" className="cam-opcion" onClick={() => elegir(o)}>
                <b className={objetivo === 'lote' ? 'mono' : ''}>{o.etiqueta}</b>
                {o.detalle && <span>{o.detalle}</span>}
              </button>
            ))}
          </div>
        )}
        {fase !== 'error' && fase !== 'iniciando' && (
          <button type="button" className="cam-manual" disabled={fase === 'leyendo'} onClick={() => capturar.current()}>
            {fase === 'leyendo' ? 'Leyendo…' : fase === 'elegir' ? 'Ninguna: volver a leer' : 'Leer ahora'}
          </button>
        )}
        <button type="button" className="b p lg cam-listo" onClick={cerrar}>
          {fase === 'error' ? 'Volver y escribirlo' : 'Volver al formulario'}
        </button>
      </div>
    </div>,
    document.body,
  )
}
