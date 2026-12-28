import { lazy, Suspense, useEffect, useState } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import type { ResultadoLectura } from '../components/EscanerCamara'
import type { CampoLote } from '../components/EscanerTexto'
import { MicIcono } from '../components/DictadoVoz'
import { IcAlerta, IcBuscar, IcCaja, IcCamara, IcEscanear } from '../components/iconos'
import { diasRestantes, fecha } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { vozDisponible } from '../utils/voz'
import { recordarUso } from '../utils/busqueda'
import { leerBorrador } from '../utils/ingresoCaja'
import { Foto } from '../components/Recepcion'
import IngresoCaja from './IngresoCaja'
import { precalentarLector } from '../utils/lectorRapido'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))
const EscanerTexto = lazy(() => import('../components/EscanerTexto'))
const DictadoVoz = lazy(() => import('../components/DictadoVoz'))

type Origen = 'camara' | 'voz'

export default function Entrada() {
  // El escáner y su lector se cargan apenas se abre la pantalla: al tocar «Escanear» ya están listos
  useEffect(() => {
    void import('../components/EscanerCamara')
    void import('../components/EscanerTexto')
    precalentarLector()
  }, [])
  const usuario = useUsuario()
  const db = api.useDb()
  const [buscar, setBuscar] = useState('')
  const [producto, setProducto] = useState<Producto | null>(null)
  const [lote, setLote] = useState('')
  const [vence, setVence] = useState('')
  const [cajas, setCajas] = useState('')
  const [documento, setDocumento] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<{ producto: Producto; lote: string; cajas: number; pendiente: boolean } | null>(null)
  const [camara, setCamara] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [lector, setLector] = useState<CampoLote | null>(null)
  const [dictado, setDictado] = useState<CampoLote | null>(null)
  const [origen, setOrigen] = useState<{ lote?: Origen; vence?: Origen }>({})
  const [hayVoz] = useState(vozDisponible)
  const [vista, setVista] = useState(1)
  // Desde el menú se entra directo a «Caja con varios» con ?caja=1
  const [params, setParams] = useSearchParams()
  const pideCaja = params.get('caja') === '1'
  const [enCaja, setEnCaja] = useState(pideCaja)
  const [pidio, setPidio] = useState(pideCaja)
  if (pideCaja !== pidio) {
    setPidio(pideCaja)
    setEnCaja(pideCaja)
  }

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
  const seleccionarProducto = (p: Producto) => {
    recordarUso(p.id)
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
      const mov = await api.registrarEntrada({ productoId: producto.id, codigoLote: lote, fechaVencimiento: vence, cajas: nCajas, documento })
      setHecho({ producto, lote: lote.trim().toUpperCase(), cajas: nCajas, pendiente: mov.id.startsWith('local-') })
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

  const movil = useMovil()

  useEffect(() => {
    if (!movil) return
    document.documentElement.classList.add('cab-clara')
    return () => document.documentElement.classList.remove('cab-clara')
  }, [movil])

  if (enCaja) return <IngresoCaja salir={() => { setEnCaja(false); if (pideCaja) setParams({}, { replace: true }) }} />

  const abiertas = leerBorrador(usuario.id).lineas.length
  const abrirCaja = () => { limpiar(); setHecho(null); setEnCaja(true); setParams({ caja: '1' }, { replace: true }) }
  const textoCaja = abiertas ? `Continuar la caja (${abiertas})` : 'Llegó una caja con varios'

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
  const principios = producto?.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')

  const fichaProducto = producto && (
    <div className="d-cto-ficha d-ent-ficha">
      <Foto p={producto} size={movil ? 96 : 132} />
      <div>
        <strong>{producto.nombreComercial}</strong>
        <span className="pa">{principios}</span>
        <span>{api.nombreForma(producto)}, {api.textoPresentacion(producto)}, {producto.laboratorio}</span>
        <small>EAN {api.codigosDe(producto).join(' · ')}{producto.registroInvima ? `. INVIMA ${producto.registroInvima}` : ''}</small>
      </div>
    </div>
  )

  const busqueda = (
    <>
      <div className="d-caja d-ent-busca">
        <IcBuscar size={20} />
        <input
          type="search"
          autoFocus={!window.matchMedia('(pointer: coarse)').matches}
          aria-label="Escanea el código de barras o escribe el nombre"
          placeholder="Escanea o escribe el nombre"
          value={buscar}
          onChange={(e) => { setProducto(null); setBuscar(e.target.value) }}
        />
        <button type="button" aria-label="Escanear con la cámara" onClick={() => { setError(null); setCamara(true) }}><IcEscanear size={22} /></button>
      </div>
      {sugerencias.length > 0 && (
        <div className="d-res">
          {sugerencias.map((p) => (
            <button key={p.id} type="button" onClick={() => seleccionarProducto(p)}>
              <Miniatura producto={p} size={50} />
              <span><strong>{p.nombreComercial}</strong><small>{p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}</small></span>
            </button>
          ))}
        </div>
      )}
      {noEncontrado && (
        <div role="alert" className="msg ba">
          <IcAlerta size={18} />
          <span style={{ flex: 1 }}><b>Este producto no está en el catálogo.</b> El regente debe crearlo primero.</span>
          {usuario.rol !== 'auxiliar' && <RouterLink className="d-bt" to="/catalogo/nuevo">Ir al catálogo</RouterLink>}
        </div>
      )}
      <p className="d-gris d-ent-nota">Solo se reciben productos que ya están en el catálogo.</p>
    </>
  )

  const campoLote = (
    <>
      <button type="button" className="d-bt o g ancho" onClick={() => setLector(!lote.trim() || vence ? 'lote' : 'vencimiento')}>
        <IcCamara size={20} />Leer lote y vencimiento con la cámara
      </button>
      <div className="d-campos">
        <div>
          <label className="d-campo" htmlFor="ent-lote">Lote</label>
          <div className="d-caja d-ent-caja">
            <input id="ent-lote" type="text" autoCapitalize="characters" autoCorrect="off" placeholder="Como aparece en la caja" value={lote}
              onChange={(e) => { setLote(e.target.value.toUpperCase()); setOrigen((x) => ({ ...x, lote: undefined })) }} />
            <button type="button" aria-label="Leer el lote con la cámara" onClick={() => setLector('lote')}><IcCamara size={20} /></button>
            {hayVoz && <button type="button" aria-label="Dictar el lote" onClick={() => setDictado('lote')}><MicIcono size={20} /></button>}
          </div>
          {origen.lote && lote && <span className="d-ent-leido">{textoOrigen(origen.lote)}. Revisa que coincida con la caja.</span>}
        </div>
        <div>
          <label className="d-campo" htmlFor="ent-vence">Vencimiento</label>
          <div className="d-caja d-ent-caja">
            <input id="ent-vence" type="date" value={vence} onChange={(e) => { setVence(e.target.value); setOrigen((x) => ({ ...x, vence: undefined })) }} />
            <button type="button" aria-label="Leer el vencimiento con la cámara" onClick={() => setLector('vencimiento')}><IcCamara size={20} /></button>
            {hayVoz && <button type="button" aria-label="Dictar el vencimiento" onClick={() => setDictado('vencimiento')}><MicIcono size={20} /></button>}
          </div>
          {vence && !fechaDistinta && !porVencer && <span className="d-ent-leido">{origen.vence ? `${textoOrigen(origen.vence)}: ${fecha(vence)}. ` : ''}En {diasRestantes(vence)} días.</span>}
        </div>
      </div>
      {loteExistente && !fechaDistinta && <div role="status" className="msg ok"><span>Este lote ya está registrado: las cajas se suman a su saldo.</span></div>}
      {fechaDistinta && <div role="alert" className="msg ba"><span>El lote ya existe con vencimiento {fecha(loteExistente!.fechaVencimiento)}. Verifica la fecha.</span></div>}
      {porVencer && <div role="alert" className="msg ba"><span>Vence en {db.configuracion.diasCuarentena} días o menos: no se puede recibir.</span></div>}
    </>
  )

  const campoCajas = (
    <>
      <div className="d-ent-cajas">
        <span className="d-pasito g">
          <button type="button" aria-label="Menos una caja" disabled={!cajasValidas || nCajas <= 1} onClick={() => setCajas(String(Math.max(1, nCajas - 1)))}>−</button>
          <input type="text" inputMode="numeric" aria-label="Cajas recibidas" value={cajas} placeholder="0" onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
          <button type="button" aria-label="Más una caja" onClick={() => setCajas(String((cajasValidas ? nCajas : 0) + 1))}>+</button>
        </span>
      </div>
      <label className="d-campo">Documento (opcional)
        <input type="text" placeholder="Factura FV-8812" value={documento} onChange={(e) => setDocumento(e.target.value)} />
      </label>
    </>
  )

  const revision = producto && (
    <dl className="d-datos">
      <div><dt>Producto</dt><dd>{producto.nombreComercial}</dd></div>
      <div><dt>Lote</dt><dd>{lote.trim().toUpperCase() || '—'}</dd></div>
      <div><dt>Vence</dt><dd>{vence ? fecha(vence) : '—'}</dd></div>
      <div><dt>Saldo actual del lote</dt><dd>{loteExistente?.cantidad ?? 0} cajas</dd></div>
      <div><dt>Cantidad recibida</dt><dd>{cajasValidas ? `+${nCajas}` : '—'}</dd></div>
      <div><dt>Quedará en</dt><dd>{cajasValidas ? `${(loteExistente?.cantidad ?? 0) + nCajas} cajas` : '—'}</dd></div>
      {documento.trim() && <div><dt>Documento</dt><dd>{documento.trim()}</dd></div>}
    </dl>
  )

  const fallo = error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>
  const botonGuardar = (
    <button type="button" className="d-bt p g ancho" disabled={!listo || guardando} onClick={() => void guardar()}>
      {guardando ? 'Guardando…' : 'Registrar entrada'}
    </button>
  )

  const registrada = hecho && (
    <section role="status" className="d-listo">
      <Foto p={hecho.producto} size={140} />
      <h2>{hecho.pendiente ? 'Guardado: se enviará al volver la conexión' : 'Entrada registrada'}</h2>
      <p>+{hecho.cajas} {hecho.cajas === 1 ? 'caja' : 'cajas'} de {hecho.producto.nombreComercial}, lote {hecho.lote}.</p>
      <div>
        <button type="button" className="d-bt p g" onClick={() => setHecho(null)}>Registrar otra</button>
        <RouterLink className="d-bt g" to="/inventario">Ver en inventario</RouterLink>
      </div>
    </section>
  )

  if (movil) {
    if (registrada) return <div className="d-pila">{registrada}</div>
    const siguiente = vista === 4 ? botonGuardar : (
      <button type="button" className="d-bt p g ancho" disabled={vista === 1 ? !producto : vista === 2 ? !loteOk : !cajasValidas} onClick={() => setVista(vista + 1)}>Continuar</button>
    )
    return (
      <div className="d-pila">
        <div className="d-pasos" aria-label={`Paso ${vista} de 4: ${etapas[vista - 1]}`}>
          <div aria-hidden="true">{etapas.map((e, i) => <i key={e} className={i < vista ? 'on' : ''} />)}</div>
          <span>Paso {vista} de 4: {etapas[vista - 1]}</span>
        </div>

        {vista === 1 && !producto && (
          <>
            <button type="button" className="d-visor" onClick={() => { setError(null); setCamara(true) }}>
              <span aria-hidden="true"><i /><i /><i /><i /></span>
              Toca para escanear el código
            </button>
            {busqueda}
            <button type="button" className="d-bt ancho" onClick={abrirCaja}><IcCaja size={20} />{textoCaja}</button>
          </>
        )}
        {vista === 1 && producto && (
          <Tarjeta>
            {fichaProducto}
            <button type="button" className="d-bt ancho" onClick={limpiar}>Elegir otro producto</button>
          </Tarjeta>
        )}
        {vista === 2 && producto && <Tarjeta titulo="Están impresos en la caja">{campoLote}</Tarjeta>}
        {vista === 3 && producto && <Tarjeta titulo="¿Cuántas cajas llegaron?">{campoCajas}</Tarjeta>}
        {vista === 4 && producto && <Tarjeta>{fichaProducto}{revision}{fallo}</Tarjeta>}

        {producto && (
          <div className="d-pie d-navpasos">
            {vista > 1 && <button type="button" className="d-bt g" onClick={() => setVista(vista - 1)}>Atrás</button>}
            {siguiente}
          </div>
        )}
        {overlays}
      </div>
    )
  }

  return (
    <div className="d-pila">
      <Encabezado titulo="Registrar entrada">
        <button type="button" className="d-bt" onClick={abrirCaja}><IcCaja size={20} />{textoCaja}</button>
      </Encabezado>
      {registrada ?? (
        <div className="d-entrada">
          <div className="d-pila">
            <Tarjeta>
              <div className="d-tj-cab">
                <h2>1. Producto</h2>
                {producto && <button type="button" className="d-bt t" aria-label="Cambiar de producto" disabled={guardando} onClick={limpiar}>Cambiar</button>}
              </div>
              {producto ? fichaProducto : busqueda}
            </Tarjeta>
            <Tarjeta titulo="2. Lote y vencimiento" className={producto ? '' : 'apagada'}>
              <fieldset disabled={!producto}>{campoLote}</fieldset>
            </Tarjeta>
            <Tarjeta titulo="3. ¿Cuántas cajas llegaron?" className={producto ? '' : 'apagada'}>
              <fieldset disabled={!producto}>{campoCajas}</fieldset>
            </Tarjeta>
          </div>
          <Tarjeta titulo="Revisión" className="d-ent-revision">
            {revision || <p className="d-gris" style={{ margin: 0 }}>Escanea o busca un producto para comenzar.</p>}
            {fallo}
            {botonGuardar}
          </Tarjeta>
        </div>
      )}
      {overlays}
    </div>
  )
}
