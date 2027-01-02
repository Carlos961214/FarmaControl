// Escáner de códigos de barras con la cámara trasera del celular.
// Usa el BarcodeDetector nativo del navegador cuando existe (Chrome en Android) y, si no,
// el mismo detector compilado a WebAssembly (iPhone y otros). Escanea de forma continua
// y entrega cada código al flujo de venta para su validación.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { codigoAceptable, crearLector, type Lectura } from '../utils/lectorRapido'
import { ajustarPista, ERROR_CAMARA_INSEGURA, mensajeErrorCamara, pedirCamara, soltarCamara } from '../utils/camara'
import { haptica } from '../utils/haptica'
import { IcBuscar, IcCerrar, IcAlerta, IcChequeo } from './iconos'
import { Miniatura } from './diseno'
import { Objeto3D } from './Objeto3D'
import * as api from '../api/store'
import { useAtras } from '../utils/atras'
import { useMovil } from '../utils/useMovil'
import { useSinEscanear } from '../utils/useSinEscanear'
import { CabEscaner, Esquinas, Linterna, TarjetaEscaner } from './EscanerPartes'

export interface ResultadoLectura {
  ok: boolean
  titulo: string
  detalle?: string
  /** Cajas de ese producto que ya van en la venta */
  cantidad?: number
}

/** Venta en curso que se muestra bajo la cámara: así se cobra sin salir del escáner. */
export interface VentaEnEscaner {
  lineas: { id: string; nombre: string; detalle: string; cantidad: number; subtotal: string }[]
  total: string
  nCajas: number
  cambiar: (id: string, cantidad: number) => void
  cobrar: () => void
  puedeCobrar: boolean
  /** Sugerencias por nombre para el campo de escribir. */
  buscar: (texto: string) => { id: string; nombre: string; detalle: string; agotado: boolean }[]
  agregarProducto: (id: string) => ResultadoLectura
}

export default function EscanerCamara({ alLeer, cerrar, resumen, codigoInicial = '', carritoResumen, verCarrito, ingresarCodigo, textoManual = 'Ingresar código', sinEscanear, lista, venta, titulo = 'Escanear', guia = 'Centra el código de barras', sinDetalle = 'Pasa a contar sin leer el código', extra }: {
  /** Celular: título, indicación bajo el recuadro, texto de «Continuar sin escanear» y un enlace más. */
  titulo?: string
  guia?: string
  sinDetalle?: string
  extra?: { texto: string; onClick: () => void }
  /** Recibe el código leído y devuelve qué pasó, para mostrarlo sobre la cámara. */
  alLeer: (codigo: string) => ResultadoLectura
  cerrar: () => void
  resumen: string
  codigoInicial?: string
  carritoResumen?: string
  verCarrito?: () => void
  ingresarCodigo?: () => void
  textoManual?: string
  /** Celular: si se da, se ofrece «Continuar sin escanear» (solo en los conteos). */
  sinEscanear?: () => void
  /** Celular: productos que ya van en la lista, para mostrarlos como tarjeta. */
  lista?: string
  venta?: VentaEnEscaner
}) {
  const video = useRef<HTMLVideoElement>(null)
  const pista = useRef<MediaStreamTrack | null>(null)
  const alLeerRef = useRef(alLeer)
  const olvidar = useRef(0)
  const codigoInicialRef = useRef(codigoInicial)
  alLeerRef.current = alLeer
  const [estado, setEstado] = useState<'iniciando' | 'listo' | 'error'>('iniciando')
  const [error, setError] = useState('')
  const [ultimo, setUltimo] = useState<ResultadoLectura | null>(null)
  const [destello, setDestello] = useState<'ok' | 'mal' | null>(null)
  const [linterna, setLinterna] = useState<boolean | null>(null)
  const [escribiendo, setEscribiendo] = useState(false)
  const [texto, setTexto] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const escribiendoRef = useRef(false)
  useAtras(escribiendo, () => { setEscribiendo(false); setTexto('') })
  // El foco se pide dentro del toque para que el teclado abra de inmediato mientras la barra se alarga
  escribiendoRef.current = escribiendo
  const abrirBuscar = () => { campo.current?.focus(); setEscribiendo(true) }
  const cerrarBuscar = () => { setEscribiendo(false); setTexto(''); campo.current?.blur() }

  const movil = useMovil()
  const { ofrecer, fallos, registrar } = useSinEscanear(estado)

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
        mostrar(alLeerRef.current(codigo))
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
          soltarCamara(s)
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
        let ultimoAnalisis = 0
        const conCuadros = typeof v.requestVideoFrameCallback === 'function'
        const ciclo = async () => {
          if (!vivo || stream !== s) return
          // Un análisis cada ~70 ms basta para leer rápido y deja libre el hilo principal (antes cada cuadro congelaba la pantalla)
          const ahora = performance.now()
          // El vigilante solo reinicia la cámara si el video realmente se congeló, no si el análisis está en pausa
          if (v.readyState >= 2) ultimoCuadro = Date.now()
          if (v.readyState >= 2 && lector && !escribiendoRef.current && ahora - ultimoAnalisis >= 70) {
            ultimoAnalisis = ahora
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
      window.clearTimeout(olvidar.current)
      // Al cerrar no se apaga de una vez: el siguiente escaneo la reutiliza
      window.clearTimeout(temporizador)
      soltarCamara(stream)
      stream = null
    }
  }, [])

  const alternarLinterna = () => {
    const t = pista.current
    if (!t || linterna === null) return
    const nuevo = !linterna
    t.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] }).then(() => setLinterna(nuevo)).catch(() => setLinterna(null))
  }

  const linternaBtn = linterna !== null && (
    <button type="button" className={`cam-btn ${linterna ? 'on' : ''}`} aria-label={linterna ? 'Apagar linterna' : 'Encender linterna'} onClick={alternarLinterna}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 2L5 14h6l-1 8 8-12h-6z" />
      </svg>
    </button>
  )

  const mostrar = (r: ResultadoLectura) => {
    haptica.lectura(r.ok)
    registrar(r.ok)
    setUltimo(r)
    window.clearTimeout(olvidar.current)
    olvidar.current = window.setTimeout(() => setUltimo(null), 2600)
    setDestello(r.ok ? 'ok' : 'mal')
    window.setTimeout(() => setDestello(null), 350)
  }
  const sugerencias = venta && texto.trim() ? venta.buscar(texto) : []
  const enviarTexto = (id?: string) => {
    const t = texto.trim()
    if (!t || !venta) return
    const r = id ? venta.agregarProducto(id) : /^\d{6,14}$/.test(t) ? alLeer(t) : (() => {
      const primero = venta.buscar(t)[0]
      return primero ? venta.agregarProducto(primero.id) : { ok: false, titulo: 'Sin resultados', detalle: `Nada coincide con «${t}».` }
    })()
    mostrar(r)
    if (!r.ok) return
    // En el celular, agregado el producto se vuelve a la cámara; en el computador se sigue buscando
    if (movil) cerrarBuscar()
    else setTexto('')
  }

  // Con una venta en curso (Vender): cámara arriba y carrito en vivo abajo
  if (venta) {
    return createPortal(
      <div className={`cam cam3${movil ? ' cam-in' : ''}${escribiendo ? ' escribiendo' : ''}`} role="dialog" aria-modal="true" aria-label="Escanear con la cámara">
        <div className="cam3-vista">
          <video ref={video} playsInline muted className="cam-video" />
          <div className={`cam3-marco ${destello ?? (movil && fallos >= 2 ? 'mal' : '')}`}>
            <Esquinas />
            {estado === 'listo' && !destello && <span className="cam-linea" />}
          </div>
          {movil ? (
            <>
              <CabEscaner objeto="vender" mini="Estás en" titulo="Vender" cerrar={cerrar}>
                <button type="button" className="cam-cu" aria-label="Buscar o escribir el código" tabIndex={escribiendo ? -1 : 0} onClick={abrirBuscar}><IcBuscar size={20} /></button>
              </CabEscaner>
              {linterna !== null && <Linterna className="cam-luz" on={linterna} alternar={alternarLinterna} />}
              {ultimo?.ok && <em key={`${ultimo.titulo}|${ultimo.cantidad}`} className="cam-mas" aria-hidden="true">{ultimo.cantidad !== undefined ? '+1' : <IcChequeo size={24} />}</em>}
            </>
          ) : <div className="cam3-top">
            <button type="button" className="cam-btn" aria-label="Cerrar cámara" onClick={cerrar}><IcCerrar size={22} /></button>
            <span>
              <button type="button" className="cam-btn" aria-label="Buscar o escribir el código" tabIndex={escribiendo ? -1 : 0} onClick={abrirBuscar}><IcBuscar size={22} /></button>
              {linternaBtn}
            </span>
          </div>}
          {estado === 'iniciando' && <div className="cam3-estado">Abriendo la cámara…</div>}
          {estado === 'error' && <div className="cam3-estado mal">{error}</div>}
        </div>
        <div className="cam3-hoja">
          {/* La llave cambia con cada caja: cada lectura vuelve a entrar desde abajo */}
          {ultimo && estado === 'listo' && (
            <div key={`${ultimo.titulo}|${ultimo.cantidad}`} className={`cam3-aviso ${ultimo.ok ? 'ok' : 'mal'}`} role="status">
              <i aria-hidden="true">{ultimo.ok ? <IcChequeo size={20} /> : <IcAlerta size={20} />}</i>
              <div>
                <b>{ultimo.titulo}</b>
                {ultimo.detalle && <span>{ultimo.detalle}</span>}
              </div>
              {ultimo.cantidad !== undefined && <em><strong>{ultimo.cantidad}</strong>en la venta</em>}
            </div>
          )}
          <div className={`cam3-cab${escribiendo ? ' abierta' : ''}`}>
            <span className="cam3-tit">{venta.lineas.length} {venta.lineas.length === 1 ? 'producto' : 'productos'}</span>
            <span className="cam3-cuantas">{venta.nCajas} {venta.nCajas === 1 ? 'caja' : 'cajas'}</span>
            <form className="cam3-buscar" role="search" aria-hidden={!escribiendo} onSubmit={(e) => { e.preventDefault(); enviarTexto() }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <input
                ref={campo}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Nombre o código del producto"
                aria-label="Buscar por nombre o escribir el código"
                autoComplete="off"
                enterKeyHint="send"
                tabIndex={escribiendo ? 0 : -1}
              />
              <button type="button" className="cam3-buscar-x" aria-label="Cerrar búsqueda" tabIndex={escribiendo ? 0 : -1} onClick={cerrarBuscar}>×</button>
            </form>
          </div>
          {escribiendo && texto.trim() && (
            <div className="cam3-sugs" role="listbox" aria-label="Productos encontrados">
              {sugerencias.map((x, i) => (
                <button type="button" key={x.id} className={`cam3-sug${x.agotado ? ' agotado' : ''}`} style={{ animationDelay: `${i * 28}ms` }} onClick={() => enviarTexto(x.id)}>
                  <Miniatura producto={api.producto(x.id)} size={44} />
                  <b>{x.nombre}</b><small>{x.agotado ? 'Sin stock' : x.detalle}</small>
                </button>
              ))}
              {/^\d{6,14}$/.test(texto.trim()) && (
                <button type="button" className="cam3-sug codigo" onClick={() => enviarTexto()}>
                  <b>Agregar el código {texto.trim()}</b><small>Enter</small>
                </button>
              )}
              {!sugerencias.length && !/^\d{6,14}$/.test(texto.trim()) && <div className="cam3-sin">Sin resultados para «{texto.trim()}»</div>}
            </div>
          )}
          <ul className="cam3-lista">
            {venta.lineas.length === 0 && <li className="cam3-vacio">Escanea una caja y aparece aquí.</li>}
            {venta.lineas.map((l, i) => (
              <li key={l.id} className={i === 0 && ultimo?.ok ? 'nuevo' : ''}>
                <Miniatura producto={api.producto(l.id)} size={54} />
                <div className="cam3-nom"><b>{l.nombre}</b><small>{l.detalle}</small><span className="cam3-sub">{l.subtotal}</span></div>
                <div className="cam3-cant">
                  <button type="button" aria-label={`Quitar una caja de ${l.nombre}`} onClick={() => venta.cambiar(l.id, l.cantidad - 1)}>−</button>
                  <b>{l.cantidad}</b>
                  <button type="button" aria-label={`Agregar una caja de ${l.nombre}`} onClick={() => venta.cambiar(l.id, l.cantidad + 1)}>+</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="cam3-pie">
            {movil && <Objeto3D de="vender" />}
            <div><small>{movil ? `${venta.nCajas} ${venta.nCajas === 1 ? 'caja' : 'cajas'}` : 'Total'}</small><b>{venta.total}</b></div>
            <button type="button" className="cam3-cobrar" disabled={!venta.puedeCobrar} onClick={venta.cobrar}>{movil ? 'Cobrar ›' : 'Ir a pagar'}</button>
          </div>
        </div>
      </div>,
      document.body,
    )
  }

  if (movil) {
    return createPortal(
      <div className="cam cam-in" role="dialog" aria-modal="true" aria-label="Escanear con la cámara">
        <video ref={video} playsInline muted className="cam-video" />
        <div className={`cam-marco ${destello ?? (fallos >= 2 ? 'mal' : '')}`}>
          <Esquinas />
          {estado === 'listo' && <span className="cam-linea" />}
        </div>
        <CabEscaner objeto="op-conteos" mini="Estás en" titulo={titulo} cerrar={cerrar} />
        {linterna !== null && <Linterna className="cam-luz" on={linterna} alternar={alternarLinterna} />}
        {ultimo?.ok && <em key={`${ultimo.titulo}|${ultimo.cantidad}`} className="cam-mas" aria-hidden="true">{ultimo.cantidad !== undefined ? '+1' : <IcChequeo size={24} />}</em>}
        <p className="cam-guia">{guia}</p>

        <div className="cam-flota">
          {ultimo && estado === 'listo' ? (
            <div key={`${ultimo.titulo}|${ultimo.cantidad}`} className={`cam-pildora ${ultimo.ok ? 'ok' : 'mal'}`} role="status">
              <i aria-hidden="true">{ultimo.ok ? <IcChequeo size={16} /> : <IcAlerta size={16} />}</i>
              <span><b>{ultimo.titulo}</b>{ultimo.detalle && <small>{ultimo.detalle}</small>}</span>
            </div>
          ) : (
            <div className={`cam-pildora ${estado === 'error' || fallos >= 2 ? 'mal' : 'espera'}`} role="status">
              <i aria-hidden="true">{(estado === 'error' || fallos >= 2) && <IcAlerta size={16} />}</i>
              <span>
                <b>{estado === 'error' ? error : estado === 'iniciando' ? 'Abriendo la cámara…' : fallos >= 2 ? 'No se pudo leer' : ofrecer ? 'Aún no se lee ningún código' : 'Buscando el código…'}</b>
              </span>
            </div>
          )}
        </div>
        <div className="cam-hoja">
          <span className="cam-asa" aria-hidden="true" />
          {ofrecer && sinEscanear && (
            <TarjetaEscaner objeto="op-conteos" titulo="Continuar sin escanear" detalle={sinDetalle} destacada onClick={sinEscanear} />
          )}
          {/* Fuera de los conteos se conserva la salida para escribir el código */}
          {!sinEscanear && ingresarCodigo && <button type="button" className="cam-enlace" onClick={ingresarCodigo}>{textoManual}</button>}
          {extra && <button type="button" className="cam-enlace" onClick={extra.onClick}>{extra.texto}</button>}
          {carritoResumen && verCarrito && <TarjetaEscaner objeto="op-caja" titulo="Ver mi lista" detalle={carritoResumen} onClick={verCarrito} />}
          {lista
            ? <TarjetaEscaner objeto="op-caja" titulo="Ver mi lista" detalle={lista} onClick={cerrar} />
            : <button type="button" className="cam-enlace" onClick={cerrar}>{resumen}</button>}
        </div>
      </div>,
      document.body,
    )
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
          <button type="button" className="cam-manual" onClick={ingresarCodigo}>{textoManual}</button>
        )}
        <button type="button" className="b p lg cam-listo" onClick={cerrar}>{resumen}</button>
      </div>
    </div>,
    document.body,
  )
}
