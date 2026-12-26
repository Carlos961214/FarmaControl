import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { Panel, Tag, Tile } from '../components/ui'
import FotoProducto from '../components/FotoProducto'
import { infoFoto } from '../components/fotoInfo'
import type { ResultadoLectura } from '../components/EscanerCamara'
import type { CampoLote } from '../components/EscanerTexto'
import { MicIcono } from '../components/DictadoVoz'
import { IcAlerta, IcCaja, IcCamara, IcChequeo, IcEscanear } from '../components/iconos'
import { diasRestantes, fecha } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { vozDisponible } from '../utils/voz'
import { recordarUso } from '../utils/busqueda'
import { leerBorrador } from '../utils/ingresoCaja'
import { BarraIngreso, Pestanas } from '../components/Recepcion'
import IngresoCaja from './IngresoCaja'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))
const EscanerTexto = lazy(() => import('../components/EscanerTexto'))
const DictadoVoz = lazy(() => import('../components/DictadoVoz'))

type Origen = 'camara' | 'voz'

/** Miniatura del producto para listas (la foto si la tiene, si no la inicial). */
function Miniatura({ p, size = 40 }: { p: Producto; size?: number }) {
  return p.imagenUrl
    ? <img className="ent-foto" src={p.imagenUrl} alt="" loading="lazy" decoding="async" width={size} height={size} style={{ width: size, height: size }} />
    : <Tile texto={p.nombreComercial} />
}

export default function Entrada() {
  const usuario = useUsuario()
  const db = api.useDb()
  const paso1Ref = useRef<HTMLDivElement>(null)
  const paso2Ref = useRef<HTMLDivElement>(null)
  const paso3Ref = useRef<HTMLDivElement>(null)
  const pasoAnterior = useRef(1)
  const [buscar, setBuscar] = useState('')
  const [producto, setProducto] = useState<Producto | null>(null)
  const [lote, setLote] = useState('')
  const [vence, setVence] = useState('')
  const [cajas, setCajas] = useState('')
  const [documento, setDocumento] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)
  const [camara, setCamara] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [lector, setLector] = useState<CampoLote | null>(null)
  const [dictado, setDictado] = useState<CampoLote | null>(null)
  const [origen, setOrigen] = useState<{ lote?: Origen; vence?: Origen }>({})
  const [hayVoz] = useState(vozDisponible)
  const [vista, setVista] = useState(1)
  const [enCaja, setEnCaja] = useState(false)
  const [lupa, setLupa] = useState(false)

  const activos = db.productos.filter((p) => p.activo)
  const texto = buscar.trim().toLowerCase()
  const sugerencias = texto && !producto ? api.buscarProductos(buscar).filter((p) => p.activo).slice(0, 6) : []
  const noEncontrado = texto.length >= 3 && !producto && sugerencias.length === 0

  const lotesConocidos = producto
    ? api.lotesDe(producto.id).map((l) => ({ codigo: l.codigo, fechaVencimiento: l.fechaVencimiento }))
    : []
  const ponerLote = (valor: string, o: Origen) => { setLote(valor); setOrigen((x) => ({ ...x, lote: o })) }
  const ponerVence = (valor: string, o: Origen) => { setVence(valor); setOrigen((x) => ({ ...x, vence: o })) }
  const textoOrigen = (o?: Origen) => (o === 'camara' ? 'Leído con la cámara' : o === 'voz' ? 'Dictado' : '')

  const loteExistente = producto ? db.lotes.find((l) => l.productoId === producto.id && l.codigo === lote.trim().toUpperCase()) : undefined
  const nCajas = Number(cajas)
  const cajasValidas = Number.isInteger(nCajas) && nCajas > 0
  const fechaDistinta = !!loteExistente && !!vence && loteExistente.fechaVencimiento !== vence
  const porVencer = !!vence && diasRestantes(vence) <= db.configuracion.diasCuarentena
  const listo = !!(producto && lote.trim() && vence && cajasValidas && !fechaDistinta && !porVencer)
  const paso = !producto ? 1 : !listo ? 2 : 3
  const indicacion = !lote.trim()
    ? 'Escribe, escanea o dicta el número de lote que aparece en la caja.'
    : !vence
      ? 'Indica la fecha de vencimiento impresa en el producto.'
      : fechaDistinta
        ? 'Verifica la fecha: este lote ya está registrado con otra fecha de vencimiento.'
        : porVencer
          ? `Este producto vence en ${db.configuracion.diasCuarentena} días o menos y no se puede recibir.`
          : !cajasValidas
            ? 'Indica cuántas cajas llegaron.'
            : ''

  const seleccionarProducto = (p: Producto) => {
    recordarUso(p.id)
    setLupa(false)
    if (producto?.id !== p.id) {
      setOrigen({})
      setLote('')
      setVence('')
      setCajas('')
      setDocumento('')
    }
    setProducto(p)
    setBuscar(p.nombreComercial)
    setError(null)
    if (window.matchMedia('(max-width: 900px)').matches) setVista(2)
  }

  const leerCodigo = (codigo: string): ResultadoLectura => {
    const encontrado = activos.find((p) => api.tieneEan(p, codigo))
    if (!encontrado) {
      setProducto(null)
      setBuscar(codigo)
      return {
        ok: false,
        titulo: 'Producto no encontrado',
        detalle: 'No está en el catálogo. Verifica el código o solicita que lo registren.',
      }
    }
    seleccionarProducto(encontrado)
    setCamara(false)
    return { ok: true, titulo: encontrado.nombreComercial, detalle: 'Producto seleccionado. Completa los datos del lote.' }
  }

  const guardar = async () => {
    if (!producto || !listo || guardando) return
    setGuardando(true)
    setError(null)
    try {
      await api.registrarEntrada({ productoId: producto.id, codigoLote: lote, fechaVencimiento: vence, cajas: nCajas, documento })
      setHecho(`${nCajas} cajas de ${producto.nombreComercial} · lote ${lote.trim().toUpperCase()} registradas en el kardex.`)
      setLote(''); setVence(''); setCajas(''); setDocumento(''); setProducto(null); setBuscar(''); setOrigen({}); setVista(1)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  const limpiar = () => {
    setProducto(null); setBuscar(''); setLote(''); setVence(''); setCajas(''); setDocumento(''); setError(null); setCamara(false); setOrigen({}); setVista(1)
  }

  const pasos = ['Producto', 'Lote y cantidad', 'Revisión']
  const movil = useMovil()

  useEffect(() => {
    if (pasoAnterior.current === paso) return
    pasoAnterior.current = paso
    if (!window.matchMedia('(max-width: 900px)').matches) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (paso === 1 && hecho) {
      window.scrollTo({ top: 0, behavior })
      return
    }
    const destino = paso === 1 ? paso1Ref.current : paso === 2 ? paso2Ref.current : paso3Ref.current
    destino?.scrollIntoView({
      behavior,
      block: 'center',
    })
  }, [paso, hecho])

  const botonGuardar = (
    <button
      type="button"
      className={`b lg ${listo && !guardando ? 'p' : 'off'}`}
      style={{ width: '100%' }}
      onClick={() => void guardar()}
      disabled={!listo || guardando}
    >
      {guardando ? 'Guardando…' : listo ? 'Confirmar y registrar entrada' : !producto ? 'Selecciona un producto' : 'Completa el paso 2'}
    </button>
  )

  const indicadorPasos = (
    <div className="wz" aria-label="Progreso del registro">
      {pasos.map((p, i) => (
        <span key={p} style={{ display: 'contents' }}>
          <span className={i + 1 < paso ? 'dn' : i + 1 === paso ? 'cu' : ''} aria-current={i + 1 === paso ? 'step' : undefined}>
            <em>{i + 1 < paso ? '✓' : i + 1}</em>{p}
          </span>
          {i < pasos.length - 1 && <i />}
        </span>
      ))}
    </div>
  )

  useEffect(() => {
    if (!movil) return
    document.documentElement.classList.add('cab-clara')
    return () => document.documentElement.classList.remove('cab-clara')
  }, [movil])

  if (enCaja) return <IngresoCaja salir={() => setEnCaja(false)} />

  const abiertas = leerBorrador(usuario.id).lineas.length
  const abrirCaja = () => { limpiar(); setHecho(null); setLupa(false); setEnCaja(true) }
  const botonCaja = (
    <button type="button" className="b s ic-abrir" onClick={abrirCaja}>
      <IcCaja size={20} />
      <span>
        <b>{abiertas ? 'Continuar el ingreso de la caja' : 'Llegó una caja con varios productos'}</b>
        <small>{abiertas ? `Tienes ${abiertas} ${abiertas === 1 ? 'producto' : 'productos'} sin registrar` : 'Agrégalos todos y registra al final'}</small>
      </span>
    </button>
  )

  const overlays = (
    <>
      {camara && (
        <Suspense fallback={<div role="status" className="msg">Preparando la cámara…</div>}>
          <EscanerCamara alLeer={leerCodigo} cerrar={() => setCamara(false)} resumen="Volver a la entrada" />
        </Suspense>
      )}
      {lector && producto && (
        <Suspense fallback={<div role="status" className="msg">Preparando la cámara…</div>}>
          <EscanerTexto
            inicial={lector}
            lote={lote.trim()}
            vence={vence}
            lotesConocidos={lotesConocidos}
            alLote={(v) => ponerLote(v, 'camara')}
            alVence={(v) => ponerVence(v, 'camara')}
            cerrar={() => setLector(null)}
          />
        </Suspense>
      )}
      {dictado && producto && (
        <Suspense fallback={null}>
          <DictadoVoz
            campo={dictado}
            lotesConocidos={lotesConocidos}
            alElegir={(v) => {
              if (dictado === 'lote') {
                ponerLote(v, 'voz')
                const conocido = lotesConocidos.find((l) => l.codigo === v)
                if (conocido && !vence) ponerVence(conocido.fechaVencimiento, 'voz')
              } else ponerVence(v, 'voz')
            }}
            cerrar={() => setDictado(null)}
          />
        </Suspense>
      )}
    </>
  )

  const etapas = ['Producto', 'Lote', 'Cantidad', 'Revisión']
  const loteOk = !!lote.trim() && !!vence && !fechaDistinta && !porVencer
  const pie = (atras: (() => void) | null, siguiente: ReactNode) => (
    <div className="m-actbar m-actbar-2 ent-pie">
      {atras && <button type="button" className="b s" onClick={atras}>Atrás</button>}
      {siguiente}
    </div>
  )
  const continuar = (ok: boolean, alPulsar: () => void, texto = 'Continuar') => (
    <button type="button" className={`b ${ok ? 'p' : 'off'}`} disabled={!ok} onClick={alPulsar}>{texto}</button>
  )
  const resumenProducto = producto && (
    <div className="ent-chip ent-chip-prod">
      {producto.imagenUrl
        ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={64} info={infoFoto(producto)} />
        : <span className="ent-sinfoto"><Tile texto={producto.nombreComercial} /><i>Sin foto</i></span>}
      <div>
        <b>{producto.nombreComercial}</b>
        <span>{producto.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}</span>
        <span>{producto.laboratorio}</span>
        {producto.ean && <span className="ent-ean">{producto.ean}</span>}
      </div>
      {vista < 4 && <button type="button" className="b g sm" onClick={() => { setVista(1); }}>Cambiar</button>}
    </div>
  )

  if (movil) {
    return (
      <>
        {vista === 1 && !producto ? (
          <Pestanas caja={false} alUno={() => {}} alCaja={abrirCaja} pendientes={abiertas} />
        ) : (
          <div className="ent-prog" aria-label={`Paso ${vista} de 4: ${etapas[vista - 1]}`}>
            <div className="ent-barras">{etapas.map((e, i) => <i key={e} className={i + 1 < vista ? 'hecho' : i + 1 === vista ? 'act' : ''} />)}</div>
            <p><b>Paso {vista} de 4</b> · {etapas[vista - 1]}</p>
          </div>
        )}

        {hecho && (
          <div role="status" className="msg ok">
            <IcChequeo size={18} />
            <div style={{ flex: 1 }}>{hecho}</div>
            <button type="button" className="b g sm" onClick={() => setHecho(null)}>Cerrar</button>
          </div>
        )}

        <div key={vista} className="ent-vista pagina-anim">
          {vista === 1 && !producto && (
            <>
              {!buscar.trim() ? (
                <div className="rc-vacio">
                  <h1>Escanea la caja que tienes en la mano</h1>
                  <p>O toca la lupa para buscar el producto por su nombre.</p>
                </div>
              ) : sugerencias.length > 0 ? (
                <div className="ent-lista">
                  {sugerencias.map((p) => (
                    <button key={p.id} type="button" onClick={() => seleccionarProducto(p)}>
                      <Miniatura p={p} />
                      <div><b>{p.nombreComercial}</b><span>{p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}</span></div>
                    </button>
                  ))}
                </div>
              ) : noEncontrado ? (
                <div role="alert" className="msg ba">
                  <IcAlerta size={18} />
                  <div style={{ flex: 1 }}>
                    <b>Este producto no está en el catálogo</b><br />
                    El regente debe crearlo primero.
                  </div>
                </div>
              ) : null}
              <BarraIngreso fija abierta={lupa || !!buscar} alAbrir={() => setLupa(true)} alCerrar={() => { setLupa(false); setBuscar('') }}
                texto={buscar} alCambiar={setBuscar} alEscanear={() => { setError(null); setCamara(true) }} />
            </>
          )}

          {vista === 1 && producto && (
            <>
              <h1>¿Qué producto llegó?</h1>
              <div className="ent-tarjeta">
                {resumenProducto}
                <div className="dl">
                  <Dato etiqueta="Principio activo" valor={producto.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} />
                  <Dato etiqueta="Presentación" valor={`${api.nombreForma(producto)} · ${api.textoPresentacion(producto)}`} />
                </div>
                <button type="button" className="b g" onClick={limpiar}>Elegir otro producto</button>
              </div>
              {pie(null, continuar(true, () => setVista(2)))}
            </>
          )}

          {vista === 2 && producto && (
            <>
              {resumenProducto}
              <h1>Lote y vencimiento</h1>
              <p className="ent-sub">Están impresos en la caja. Puedes leerlos con la cámara o escribirlos.</p>
              <button type="button" className="b s ent-grande" onClick={() => setLector(!lote.trim() || vence ? 'lote' : 'vencimiento')}>
                <IcCamara size={20} /> Leer con la cámara
              </button>
              <div className="fl">
                <label htmlFor="ent-lote">Lote</label>
                <div className="campo-acc">
                  <input id="ent-lote" className="mono" type="text" autoCapitalize="characters" autoCorrect="off" value={lote}
                    onChange={(e) => { setLote(e.target.value.toUpperCase()); setOrigen((x) => ({ ...x, lote: undefined })) }} />
                  {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el lote" onClick={() => setDictado('lote')}><MicIcono size={18} /></button>}
                </div>
                <span className="h">
                  {origen.lote && lote ? `${textoOrigen(origen.lote)} · revisa que coincida con la caja` : loteExistente ? 'Lote ya registrado: se suma a su saldo' : 'Como aparece impreso en la caja'}
                </span>
              </div>
              <div className={fechaDistinta || porVencer ? 'fl err' : 'fl'}>
                <label htmlFor="ent-vence">Vencimiento</label>
                <div className="campo-acc">
                  <input id="ent-vence" type="date" value={vence} onChange={(e) => { setVence(e.target.value); setOrigen((x) => ({ ...x, vence: undefined })) }} />
                  {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el vencimiento" onClick={() => setDictado('vencimiento')}><MicIcono size={18} /></button>}
                </div>
                <span className="h">
                  {fechaDistinta ? `El lote ya existe con vencimiento ${fecha(loteExistente!.fechaVencimiento)}`
                    : porVencer ? `Vence en ${db.configuracion.diasCuarentena} días o menos: no se recibe`
                    : vence ? `${origen.vence ? `${textoOrigen(origen.vence)}: ${fecha(vence)} · ` : ''}En ${diasRestantes(vence)} días` : 'Fecha impresa en la caja'}
                </span>
              </div>
              {pie(() => setVista(1), continuar(loteOk, () => setVista(3)))}
            </>
          )}

          {vista === 3 && producto && (
            <>
              {resumenProducto}
              <h1>¿Cuántas cajas llegaron?</h1>
              <p className="ent-sub">Lote <b className="mono">{lote.trim().toUpperCase()}</b> · vence {fecha(vence)}</p>
              <div className="ent-cant">
                <button type="button" aria-label="Menos una caja" disabled={!cajasValidas || nCajas <= 1} onClick={() => setCajas(String(Math.max(1, nCajas - 1)))}>−</button>
                <input type="text" inputMode="numeric" aria-label="Cajas recibidas" value={cajas} placeholder="0" onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
                <button type="button" aria-label="Más una caja" onClick={() => setCajas(String((cajasValidas ? nCajas : 0) + 1))}>+</button>
              </div>
              <label className="fl">
                Documento (opcional)
                <input type="text" placeholder="Factura FV-8812" value={documento} onChange={(e) => setDocumento(e.target.value)} />
              </label>
              {pie(() => setVista(2), continuar(cajasValidas, () => setVista(4)))}
            </>
          )}

          {vista === 4 && producto && (
            <>
              <h1>Revisa y confirma</h1>
              <p className="ent-sub">Si todo coincide con la caja, registra la entrada.</p>
              <div className="ent-tarjeta ent-resumen">
                <div><span>Producto</span><b>{producto.nombreComercial}</b></div>
                <div><span>Lote</span><b className="mono">{lote.trim().toUpperCase()}</b></div>
                <div><span>Vencimiento</span><b>{fecha(vence)}</b></div>
                <div><span>Saldo actual del lote</span><b>{loteExistente?.cantidad ?? 0} cajas</b></div>
                <div><span>Cantidad recibida</span><b className="pos">+{nCajas} cajas</b></div>
                {documento.trim() && <div><span>Documento</span><b>{documento.trim()}</b></div>}
                <div className="total"><span>Quedará en</span><b>{(loteExistente?.cantidad ?? 0) + nCajas} cajas</b></div>
              </div>
              {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
              {pie(() => setVista(3), <button type="button" className={`b ${!guardando ? 'p' : 'off'}`} disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Registrar entrada'}</button>)}
            </>
          )}
        </div>
        {overlays}
      </>
    )
  }

  return (
    <>
      <div className="hd ent-hd">
        <div>
          <h1>Registrar entrada</h1>
          <p>Solo se reciben productos que ya están en el catálogo.</p>
        </div>
        <div className="wz-esc">{indicadorPasos}</div>
      </div>
      {/* En celular el progreso queda fijo bajo la barra superior mientras se baja por el formulario */}
      <div className="wz-mov" aria-hidden="true">{indicadorPasos}</div>

      {hecho && (
        <div role="status" className="msg ok">
          <IcChequeo size={18} />
          <div style={{ flex: 1 }}>{hecho}</div>
          <button type="button" className="b g sm" onClick={() => setHecho(null)}>Cerrar</button>
        </div>
      )}

      {!producto && botonCaja}

      <div className="col2 ent" style={{ '--c1': '1.7fr' } as CSSProperties}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Panel
            titulo="1. Producto"
            className={!producto ? (paso === 1 ? 'entrada-activo' : 'apagado') : 'entrada-completo'}
            acciones={producto && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Tag tono="ok">Confirmado</Tag>
                <button type="button" className="b g sm" aria-label="Cancelar ingreso" title="Cancelar ingreso" disabled={guardando} onClick={limpiar}>Cancelar</button>
              </div>
            )}
          >
            {!producto ? (
              <div ref={paso1Ref} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label className="fl">
                    Escanea el código de barras o escribe el nombre
                    <input
                      className="mono"
                      type="text"
                      autoFocus={!window.matchMedia('(pointer: coarse)').matches}
                      value={buscar}
                      onChange={(e) => { setProducto(null); setBuscar(e.target.value) }}
                    />
                  </label>
                  <button
                    type="button"
                    className="b s"
                    style={{ width: '100%', minHeight: 46, justifyContent: 'center', marginTop: 10 }}
                    onClick={() => { setError(null); setCamara(true) }}
                  >
                    <IcEscanear size={18} />
                    Escanear con la cámara
                  </button>
                </div>

                {sugerencias.length > 0 && (
                  <div style={{ border: '1px solid var(--bd2)', borderRadius: 8, overflow: 'hidden' }}>
                    {sugerencias.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => seleccionarProducto(p)}
                        style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '10px 14px', border: 0, borderBottom: '1px solid var(--bd2)', background: 'var(--sf)', color: 'var(--tx)', textAlign: 'left', cursor: 'pointer' }}
                      >
                        <Miniatura p={p} />
                        <div>
                          <b style={{ fontWeight: 500 }}>{p.nombreComercial}</b>
                          <div className="mu" style={{ fontSize: 12.5 }}>
                            {p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} · {p.ean}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {noEncontrado && (
                  <div role="alert" className="msg ba">
                    <IcAlerta size={18} />
                    <div style={{ flex: 1 }}>
                      <b>Este producto no está en el catálogo</b><br />
                      El regente debe crearlo primero; luego podrás registrar su entrada.
                    </div>
                    {usuario.rol !== 'auxiliar' && <RouterLink className="b s sm" to="/catalogo/nuevo">Ir al catálogo</RouterLink>}
                  </div>
                )}
              </div>
            ) : (
              <div ref={paso1Ref} style={{ border: '1px solid var(--bd2)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 14, background: 'var(--mub)', color: 'var(--tx)' }} role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {producto.imagenUrl ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={56} info={infoFoto(producto)} /> : <Tile texto={producto.nombreComercial} />}
                  <div style={{ flex: 1 }}>
                    <b style={{ fontWeight: 500 }}>{producto.nombreComercial}</b>
                    <div className="mu" style={{ fontSize: 12.5 }}>{producto.laboratorio}</div>
                  </div>
                </div>
                <div className="dl">
                  <Dato etiqueta="Principio activo" valor={producto.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} />
                  <Dato etiqueta="Presentación" valor={`${api.nombreForma(producto)} · ${api.textoPresentacion(producto)}`} />
                  <Dato etiqueta="Registro INVIMA" valor={<span className="mono" style={{ color: 'var(--tx)', fontSize: 13 }}>{producto.registroInvima}</span>} />
                  <Dato etiqueta="Código de barras" valor={<span className="mono" style={{ color: 'var(--tx)', fontSize: 13 }}>{api.codigosDe(producto).join(' · ')}</span>} />
                </div>
                <div className="mu" style={{ fontSize: 12.5 }}>Producto confirmado. Ahora completa los datos del lote.</div>
              </div>
            )}
          </Panel>

          <Panel
            titulo="2. Lote, vencimiento y cantidad"
            className={!producto ? 'apagado' : paso === 2 ? 'entrada-activo' : 'entrada-completo'}
            subtitulo={producto ? 'Usa la información impresa en las cajas recibidas.' : undefined}
          >
            {producto && (
              <div className="ent-leer">
                <button type="button" className="b s" onClick={() => setLector(!lote.trim() || vence ? 'lote' : 'vencimiento')}>
                  <IcCamara size={18} />
                  Leer lote y vencimiento con la cámara
                </button>
              </div>
            )}
            <div ref={paso2Ref} className="g2 ent-campos" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="fl ent-lote">
                <label htmlFor="ent-lote">Lote</label>
                <div className="campo-acc">
                  <input id="ent-lote" className="mono" type="text" autoCapitalize="characters" autoCorrect="off" value={lote}
                    onChange={(e) => { setLote(e.target.value.toUpperCase()); setOrigen((x) => ({ ...x, lote: undefined })) }} />
                  <button type="button" className="b s ic" aria-label="Leer el lote con la cámara" title="Leer con la cámara" disabled={!producto} onClick={() => setLector('lote')}><IcCamara size={18} /></button>
                  {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el lote" title="Dictar por voz" disabled={!producto} onClick={() => setDictado('lote')}><MicIcono size={18} /></button>}
                </div>
                <span className="h">
                  {origen.lote && lote ? `${textoOrigen(origen.lote)} · revisa que coincida con la caja` : loteExistente ? 'Lote ya registrado: se suma a su saldo' : 'Como aparece impreso en la caja'}
                </span>
              </div>
              <div className={`${fechaDistinta || porVencer ? 'fl err' : 'fl'} ent-vence`}>
                <label htmlFor="ent-vence">Vencimiento</label>
                <div className="campo-acc">
                  <input id="ent-vence" type="date" value={vence} onChange={(e) => { setVence(e.target.value); setOrigen((x) => ({ ...x, vence: undefined })) }} />
                  <button type="button" className="b s ic" aria-label="Leer el vencimiento con la cámara" title="Leer con la cámara" disabled={!producto} onClick={() => setLector('vencimiento')}><IcCamara size={18} /></button>
                  {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el vencimiento" title="Dictar por voz" disabled={!producto} onClick={() => setDictado('vencimiento')}><MicIcono size={18} /></button>}
                </div>
                <span className="h">
                  {fechaDistinta ? `El lote ya existe con vencimiento ${fecha(loteExistente!.fechaVencimiento)}`
                    : porVencer ? `Vence en ${db.configuracion.diasCuarentena} días o menos: no se recibe`
                    : vence ? `${origen.vence ? `${textoOrigen(origen.vence)}: ${fecha(vence)} · ` : ''}En ${diasRestantes(vence)} días` : 'Fecha impresa en la caja'}
                </span>
              </div>
              <label className={`${cajas && !cajasValidas ? 'fl err' : 'fl'} ent-cajas`}>
                Cajas
                <input type="text" inputMode="numeric" value={cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
                <span className="h">Número entero mayor que cero</span>
              </label>
              <label className="fl ent-doc" style={{ gridColumn: '1 / -1' }}>
                Documento (opcional)
                <input type="text" placeholder="Factura FV-8812" value={documento} onChange={(e) => setDocumento(e.target.value)} />
              </label>
            </div>
          </Panel>
        </div>

        <Panel titulo="3. Revisión y guardar" className={paso === 3 ? 'entrada-activo' : 'apagado'}>
          <div ref={paso3Ref} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!producto ? (
              <div className="msg">
                <b>Paso 1 de 3</b>
                <span>Escanea o busca un producto para comenzar.</span>
              </div>
            ) : !listo ? (
              <>
                <div className="msg">
                  <b>Paso 2 de 3 · Siguiente</b>
                  <span>{indicacion}</span>
                </div>
                <p className="mu" style={{ fontSize: 13 }}>La revisión y el registro se habilitan cuando completes estos datos.</p>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span className="mu">Producto</span>
                  <b style={{ textAlign: 'right', fontWeight: 500 }}>{producto.nombreComercial}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span className="mu">Lote · vencimiento</span>
                  <span className="num" style={{ textAlign: 'right' }}>{lote.trim().toUpperCase()} · {fecha(vence)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mu">Saldo actual del lote</span>
                  <span className="num">{loteExistente?.cantidad ?? 0} cajas</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mu">Cantidad recibida</span>
                  <span className="num pos">{cajasValidas ? `+${nCajas} cajas` : '—'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--bd2)', paddingTop: 8 }}>
                  <span>Quedará en</span>
                  <b className="num" style={{ fontSize: 18, fontWeight: 600 }}>{cajasValidas ? (loteExistente?.cantidad ?? 0) + nCajas : '—'}</b>
                </div>
                {documento.trim() && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span className="mu">Documento</span>
                    <span style={{ textAlign: 'right' }}>{documento.trim()}</span>
                  </div>
                )}
                {loteExistente && !fechaDistinta && vence && (
                  <p className="mu" style={{ fontSize: 12.5 }}>El lote ya existe con la misma fecha: las cajas se suman a ese lote.</p>
                )}
              </div>
            )}

            {(fechaDistinta || porVencer) && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <Tag tono="ba">No se puede guardar</Tag>
                <span className="mu">Corrige el dato marcado.</span>
              </div>
            )}
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

            {!movil && botonGuardar}
          </div>
        </Panel>
      </div>
      {movil && producto && (
        <div className="m-actbar">
          {listo && cajasValidas && <span className="m-actbar-tx"><b className="num">+{nCajas}</b> cajas de {producto.nombreComercial} · lote <span className="mono">{lote.trim().toUpperCase()}</span></span>}
          {botonGuardar}
        </div>
      )}
      {overlays}
    </>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div>
      <span>{etiqueta}</span>
      {valor}
    </div>
  )
}
