import { lazy, Suspense, useState, type ReactNode } from 'react'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import type { ResultadoLectura } from '../components/EscanerCamara'
import type { CampoLote } from '../components/EscanerTexto'
import { DeslizarDoble } from '../components/Gestos'
import { useAvisos } from '../components/Avisos'
import DeslizarConfirmar from '../components/DeslizarConfirmar'
import { BarraIngreso, Foto, IngresoCerrado, Pestanas, Registrados } from '../components/Recepcion'
import { MicIcono } from '../components/DictadoVoz'
import { IcAlerta, IcCamara } from '../components/iconos'
import { useAtras } from '../utils/atras'
import { recordarUso } from '../utils/busqueda'
import { diasRestantes, fecha } from '../utils/formato'
import { fechaEnLista, finDeMes, guardarBorrador, leerBorrador, ponerLinea, type BorradorIngreso, type LineaIngreso } from '../utils/ingresoCaja'
import { useMovil } from '../utils/useMovil'
import { vozDisponible } from '../utils/voz'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))
const EscanerTexto = lazy(() => import('../components/EscanerTexto'))
const DictadoVoz = lazy(() => import('../components/DictadoVoz'))

interface Formulario {
  productoId: string
  lote: string
  vence: string
  /** Texto AAAA-MM cuando la caja solo trae mes y año. */
  mes: string
  soloMes: boolean
  cajas: string
  /** Línea que se está corrigiendo. */
  edita?: string
}

const vacio = (productoId: string): Formulario => ({ productoId, lote: '', vence: '', mes: '', soloMes: false, cajas: '' })
const cajasTexto = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`
const productosTexto = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`

// El aviso con «Deshacer» dura unos segundos y puede pulsarse después de salir de la caja:
// siempre repone sobre la lista más reciente, no sobre la que había al eliminar.
let reponer: (linea: LineaIngreso, indice: number) => void = () => {}

export default function IngresoCaja({ salir }: { salir: () => void }) {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const [borrador, setBorrador] = useState<BorradorIngreso>(() => leerBorrador(usuario.id))
  const [form, setForm] = useState<Formulario | null>(null)
  const [revisar, setRevisar] = useState(false)
  const [buscar, setBuscar] = useState('')
  const avisar = useAvisos()
  const [lupa, setLupa] = useState(false)
  const [camara, setCamara] = useState(false)
  const [lector, setLector] = useState<CampoLote | null>(null)
  const [dictado, setDictado] = useState<CampoLote | null>(null)
  const [hayVoz] = useState(vozDisponible)
  const [guardando, setGuardando] = useState(false)
  const [hecho, setHecho] = useState<{ titulo: string; lineas: LineaIngreso[] } | null>(null)
  const [cerrado, setCerrado] = useState<{ titulo: string; detalle: string; fotos: string[] } | null>(null)

  // «Atrás» del teléfono vuelve a la lista, y desde la lista a la entrada de un producto
  useAtras(true, salir)
  useAtras(!!form || revisar, () => { setForm(null); setRevisar(false) })

  const { lineas, documento } = borrador
  const cambiar = (b: BorradorIngreso) => { setBorrador(b); guardarBorrador(usuario.id, b) }
  const totalCajas = lineas.reduce((s, l) => s + l.cajas, 0)
  const deProducto = (id: string) => db.productos.find((p) => p.id === id)

  const producto = form ? deProducto(form.productoId) : undefined
  const sugerencias = buscar.trim() ? api.buscarProductos(buscar).filter((p) => p.activo).slice(0, 6) : []
  const lotesConocidos = producto
    ? api.lotesDe(producto.id).map((l) => ({ codigo: l.codigo, fechaVencimiento: l.fechaVencimiento }))
    : []

  const lote = form?.lote.trim().toUpperCase() ?? ''
  const vence = form ? (form.soloMes ? finDeMes(form.mes) : form.vence) : ''
  const cajas = Number(form?.cajas)
  const cajasValidas = Number.isInteger(cajas) && cajas > 0
  const fechaRegistrada = producto && lote
    ? db.lotes.find((l) => l.productoId === producto.id && l.codigo === lote)?.fechaVencimiento
      ?? fechaEnLista(lineas, producto.id, lote, form?.edita)
    : undefined
  const fechaDistinta = !!vence && !!fechaRegistrada && fechaRegistrada !== vence
  const porVencer = !!vence && diasRestantes(vence) <= db.configuracion.diasCuarentena
  const listo = !!(producto && lote && vence && cajasValidas && !fechaDistinta && !porVencer)

  reponer = (linea, indice) => {
    if (guardando) throw new Error('La caja se está registrando')
    if (lineas.some((x) => x.id === linea.id)) return
    const vuelta = [...lineas]
    vuelta.splice(indice, 0, linea)
    cambiar({ documento, lineas: vuelta })
  }
  const quitar = (l: LineaIngreso) => {
    const indice = lineas.indexOf(l)
    cambiar({ documento, lineas: lineas.filter((x) => x.id !== l.id) })
    avisar(`Eliminaste ${deProducto(l.productoId)?.nombreComercial ?? 'un producto'} · ${l.lote}`, { deshacer: async () => reponer(l, indice) })
  }

  const elegir = (p: Producto) => {
    recordarUso(p.id)
    setForm(vacio(p.id))
    setBuscar('')
    setLupa(false)
    setHecho(null)
  }

  const leerCodigo = (codigo: string): ResultadoLectura => {
    const p = db.productos.find((x) => x.activo && api.tieneEan(x, codigo))
    if (!p) return { ok: false, titulo: 'Producto no encontrado', detalle: 'No está en el catálogo. El regente debe crearlo primero.' }
    elegir(p)
    setCamara(false)
    return { ok: true, titulo: p.nombreComercial }
  }

  const poner = (patch: Partial<Formulario>) => setForm((f) => (f ? { ...f, ...patch } : f))
  const ponerVence = (v: string) => poner({ vence: v, mes: v.slice(0, 7), soloMes: false })
  const ponerLoteConocido = (codigo: string) => {
    const conocido = lotesConocidos.find((l) => l.codigo === codigo)
    poner({ lote: codigo, ...(conocido ? { vence: conocido.fechaVencimiento, mes: conocido.fechaVencimiento.slice(0, 7), soloMes: false } : {}) })
  }

  const agregar = (seguir: boolean) => {
    if (!form || !listo) return
    const linea: LineaIngreso = { id: crypto.randomUUID(), productoId: form.productoId, lote, vence, cajas }
    cambiar({ documento, lineas: ponerLinea(lineas, linea, form.edita) })
    setForm(null)
    if (seguir) setCamara(true)
  }

  const corregir = (l: LineaIngreso) => {
    setRevisar(false)
    setForm({ productoId: l.productoId, lote: l.lote, vence: l.vence, mes: l.vence.slice(0, 7), soloMes: false, cajas: String(l.cajas), edita: l.id })
  }

  const registrar = async () => {
    if (guardando || lineas.length === 0) return false
    setGuardando(true)
    let quedan = lineas.map((l) => ({ ...l, error: undefined as string | undefined }))
    let bien = 0
    let cajasBien = 0
    let pendientes = 0
    const entraron: LineaIngreso[] = []
    // Una por una: la que se guarda sale de la lista de inmediato, así un corte no la repite
    for (const l of quedan) {
      try {
        const mov = await api.registrarEntrada({ id: l.id, productoId: l.productoId, codigoLote: l.lote, fechaVencimiento: l.vence, cajas: l.cajas, documento })
        bien++
        cajasBien += l.cajas
        entraron.push(l)
        if (mov.id.startsWith('local-')) pendientes++
        quedan = quedan.filter((x) => x.id !== l.id)
      } catch (e) {
        quedan = quedan.map((x) => (x.id === l.id ? { ...x, error: (e as ApiError).message } : x))
      }
      cambiar({ documento, lineas: quedan })
    }
    if (quedan.length === 0) cambiar({ documento: '', lineas: [] })
    setGuardando(false)
    setRevisar(false)
    // Si algo falló se deja a la vista lo que sí entró; si entró todo, la pantalla queda limpia
    if (bien && quedan.length > 0) {
      setHecho({ titulo: `${productosTexto(bien)} y ${cajasTexto(cajasBien)} registrados${pendientes ? ` · ${pendientes} por enviar` : ''}`, lineas: entraron })
    }
    // El aviso del centro solo sale si la factura entró completa
    if (bien && quedan.length === 0) {
      navigator.vibrate?.([15, 60, 25])
      setCerrado({
        titulo: pendientes ? 'Ingreso guardado' : 'Ingreso cerrado',
        detalle: [
          `${productosTexto(bien)} · ${cajasTexto(cajasBien)} ${pendientes ? 'se enviarán al volver la conexión' : 'entraron al inventario'}`,
          documento.trim() && `Factura ${documento.trim().replace(/^factura\s*/i, '')}`,
        ].filter(Boolean).join(' · '),
        fotos: entraron.map((l) => deProducto(l.productoId)?.imagenUrl).filter((x): x is string => !!x),
      })
      setHecho(null)
      window.scrollTo(0, 0)
    }
    return quedan.length === 0
  }

  const filas = (vacia = false) => (
    <div className="rc-doc">
      <div className="rc-dh">
        <label>
          <small>Recepción de hoy</small>
          <input type="text" placeholder="Factura (opcional)" aria-label="Factura o remisión (opcional)" value={documento} disabled={guardando} onChange={(e) => cambiar({ documento: e.target.value, lineas })} />
        </label>
        <div><small>Recibe</small><b>{usuario.nombre.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</b></div>
      </div>
      <ul className="ic-lista">
        {lineas.map((l, i) => {
          const p = deProducto(l.productoId)
          return (
            <DeslizarDoble key={l.id} apagado={guardando} alEliminar={() => quitar(l)} alEditar={() => corregir(l)}>
              <div className="ic-fila">
                <em>{i + 1}</em>
                <Foto p={p} size={48} />
                <button type="button" className="rc-abrir" disabled={guardando} onClick={() => corregir(l)} onKeyDown={(e) => { if (e.key === 'Delete') quitar(l) }}>
                <span className="ic-tx">
                  <b>{p?.nombreComercial ?? 'Producto'}</b>
                  <small>{l.lote} · vence {fecha(l.vence)}</small>
                  {l.error && <small className="ic-error">{l.error}</small>}
                </span>
                <span className="ic-n">{l.cajas}<small>{l.cajas === 1 ? 'caja' : 'cajas'}</small></span>
                </button>
              </div>
            </DeslizarDoble>
          )
        })}
        {vacia && <li className="rc-hueco"><em>{lineas.length + 1}</em>Escanea el {lineas.length ? 'siguiente' : 'primer'} producto</li>}
      </ul>
      {lineas.length > 0 && <div className="rc-total"><span>{productosTexto(lineas.length)}</span><b>{cajasTexto(totalCajas)}</b></div>}
    </div>
  )

  const ayuda = (
    <>
      {lineas.length > 0 && <p className="rc-pista">Desliza a la derecha para eliminar · a la izquierda para editar</p>}
    </>
  )

  const pie = (hijos: ReactNode) => <div className={movil ? 'm-actbar m-actbar-2 ent-pie ic-pie' : 'ic-pie'}>{hijos}</div>

  let cuerpo: ReactNode
  if (form && producto) {
    cuerpo = (
      <>
        <div className="ic-prod">
          <Foto p={producto} size={84} />
          <div>
            <b>{producto.nombreComercial}</b>
            <span>{`${api.nombreForma(producto)} · ${api.textoPresentacion(producto)}`}</span>
          </div>
          <button type="button" className="b g sm" onClick={() => setForm(null)}>Cancelar</button>
        </div>

        {lotesConocidos.length > 0 && (
          <div className="ic-chips" aria-label="Lotes ya registrados">
            {lotesConocidos.slice(0, 4).map((l) => (
              <button type="button" key={l.codigo} className={lote === l.codigo ? 'on' : ''} onClick={() => ponerLoteConocido(l.codigo)}>{l.codigo}</button>
            ))}
          </div>
        )}
        <button type="button" className="b s ent-grande ic-escanear" onClick={() => setLector(!lote || vence ? 'lote' : 'vencimiento')}>
          <IcCamara size={20} /> Leer con la cámara
        </button>
        <div className="fl">
          <label htmlFor="ic-lote">Lote</label>
          <div className="campo-acc">
            <input id="ic-lote" className="mono" type="text" autoCapitalize="characters" autoCorrect="off" value={form.lote} onChange={(e) => poner({ lote: e.target.value.toUpperCase() })} />
            {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el lote" onClick={() => setDictado('lote')}><MicIcono size={18} /></button>}
          </div>
        </div>
        <div className={fechaDistinta || porVencer ? 'fl err' : 'fl'}>
          <label htmlFor="ic-vence">{form.soloMes ? 'Vencimiento (mes y año)' : 'Vencimiento (día, mes y año)'}</label>
          <div className="campo-acc">
            {form.soloMes
              ? <input id="ic-vence" type="month" value={form.mes} onChange={(e) => poner({ mes: e.target.value })} />
              : <input id="ic-vence" type="date" value={form.vence} onChange={(e) => poner({ vence: e.target.value, mes: e.target.value.slice(0, 7) })} />}
            {hayVoz && <button type="button" className="b s ic" aria-label="Dictar el vencimiento" onClick={() => setDictado('vencimiento')}><MicIcono size={18} /></button>}
          </div>
          {(fechaDistinta || porVencer || vence) && (
            <span className="h">
              {fechaDistinta ? `Este lote ya tiene vencimiento ${fecha(fechaRegistrada!)}`
                : porVencer ? `Vence en ${db.configuracion.diasCuarentena} días o menos: no se recibe`
                : `${form.soloMes ? `Se guarda ${fecha(vence)} · ` : ''}En ${diasRestantes(vence)} días`}
            </span>
          )}
        </div>
        <label className="ic-solomes">
          <input type="checkbox" checked={form.soloMes} onChange={(e) => poner({ soloMes: e.target.checked })} />
          La caja solo trae mes y año
        </label>
        <div className="fl">
          <label htmlFor="ic-cajas">Cajas</label>
          <div className="ic-cant">
            <button type="button" aria-label="Menos una caja" disabled={!cajasValidas || cajas <= 1} onClick={() => poner({ cajas: String(cajas - 1) })}>−</button>
            <input id="ic-cajas" type="text" inputMode="numeric" value={form.cajas} placeholder="0" onChange={(e) => poner({ cajas: e.target.value.replace(/\D/g, '') })} />
            <button type="button" aria-label="Más una caja" onClick={() => poner({ cajas: String((cajasValidas ? cajas : 0) + 1) })}>+</button>
          </div>
        </div>
        {pie(
          <>
            <button type="button" className="b s" disabled={!listo} onClick={() => agregar(false)}>{form.edita ? 'Guardar' : 'Agregar'}</button>
            <button type="button" className={`b ${listo ? 'p' : 'off'}`} disabled={!listo} onClick={() => agregar(true)}>{form.edita ? 'Guardar y escanear' : 'Agregar y escanear otro'}</button>
          </>,
        )}
      </>
    )
  } else if (revisar) {
    cuerpo = (
      <>
        <p className="ic-sub">Compara con el papel. Toca un producto para corregirlo; nada ha entrado al inventario todavía.</p>
        {filas()}
        {ayuda}
        <div className={movil ? 'm-actbar ent-pie rc-barra' : 'rc-barra'}>
          {lineas.length > 0 && <DeslizarConfirmar marca texto="Desliza para cerrar ingreso" hecho="Ingreso cerrado" alConfirmar={registrar} />}
          <button type="button" className="b s rc-seguir" disabled={guardando} onClick={() => setRevisar(false)}>Seguir agregando</button>
        </div>
      </>
    )
  } else {
    const conError = lineas.filter((l) => l.error).length
    cuerpo = (
      <>
        {hecho && (
          <Registrados titulo={hecho.titulo} cerrar={() => setHecho(null)}
            items={hecho.lineas.map((l) => ({ clave: l.id, producto: deProducto(l.productoId), lote: l.lote, cajas: l.cajas }))} />
        )}
        {conError > 0 && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{productosTexto(conError)} no se pudieron registrar. Revisa el motivo en la lista.</span></div>}
        {buscar.trim() ? (
          sugerencias.length > 0 ? (
            <ul className="ic-lista">
              {sugerencias.map((p) => (
                <li key={p.id} className="rc-res-caja">
                  <Foto p={p} />
                  <button type="button" className="ic-fila" onClick={() => elegir(p)}>
                    <span className="ic-tx"><b>{p.nombreComercial}</b><small>{p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="ic-sub">No está en el catálogo. El regente debe crearlo primero.</p>
        ) : (
          <>
            {lineas.length === 0 && (
              <div className="rc-nueva">
                <h1>Empieza una nueva caja</h1>
                <p>Escanea el primer producto o toca la lupa para buscarlo.</p>
              </div>
            )}
            {filas(true)}{ayuda}
          </>
        )}
        <BarraIngreso fija={movil} abierta={lupa} alAbrir={() => setLupa(true)} alCerrar={() => { setLupa(false); setBuscar('') }}
          texto={buscar} alCambiar={setBuscar} alEscanear={() => setCamara(true)}>
          {lineas.length > 0 && !lupa && <button type="button" className="b rc-cerrar" onClick={() => { setHecho(null); setRevisar(true) }}>Revisar factura ›</button>}
        </BarraIngreso>
      </>
    )
  }

  return (
    <div className="ic">
      {cerrado && <IngresoCerrado titulo={cerrado.titulo} detalle={cerrado.detalle} fotos={cerrado.fotos} cerrar={() => setCerrado(null)} />}
      {!form && !revisar && <Pestanas caja alUno={salir} alCaja={() => {}} />}
      {revisar && <div className="ic-cab"><h1>Revisa la factura</h1></div>}
      {cuerpo}
      {camara && (
        <Suspense fallback={<div role="status" className="msg">Preparando la cámara…</div>}>
          <EscanerCamara alLeer={leerCodigo} cerrar={() => setCamara(false)} resumen={lineas.length ? `Volver a la lista · ${productosTexto(lineas.length)}` : 'Volver a la lista'} />
        </Suspense>
      )}
      {lector && producto && (
        <Suspense fallback={<div role="status" className="msg">Preparando la cámara…</div>}>
          <EscanerTexto inicial={lector} lote={lote} vence={vence} lotesConocidos={lotesConocidos}
            alLote={(v) => poner({ lote: v })} alVence={ponerVence} cerrar={() => setLector(null)} />
        </Suspense>
      )}
      {dictado && producto && (
        <Suspense fallback={null}>
          <DictadoVoz campo={dictado} lotesConocidos={lotesConocidos}
            alElegir={(v) => (dictado === 'lote' ? ponerLoteConocido(v) : ponerVence(v))}
            cerrar={() => setDictado(null)} />
        </Suspense>
      )}
    </div>
  )
}
