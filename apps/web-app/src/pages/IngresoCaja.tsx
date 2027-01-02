import { lazy, Suspense, useRef, useState } from 'react'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import type { ResultadoLectura } from '../components/EscanerCamara'
import type { CampoLote } from '../components/EscanerTexto'
import { DeslizarDoble } from '../components/Gestos'
import { useAvisos } from '../components/Avisos'
import DeslizarConfirmar from '../components/DeslizarConfirmar'
import { Foto, IngresoCerrado, Registrados } from '../components/Recepcion'
import { MicIcono } from '../components/DictadoVoz'
import { Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import { IcAlerta, IcBuscar, IcCamara, IcCerrar, IcEscanear } from '../components/iconos'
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
  const campoBuscar = useRef<HTMLInputElement>(null)
  const [borrador, setBorrador] = useState<BorradorIngreso>(() => leerBorrador(usuario.id))
  const [form, setForm] = useState<Formulario | null>(null)
  const [buscar, setBuscar] = useState('')
  const avisar = useAvisos()
  const [camara, setCamara] = useState(false)
  const [lector, setLector] = useState<CampoLote | null>(null)
  const [dictado, setDictado] = useState<CampoLote | null>(null)
  const [hayVoz] = useState(vozDisponible)
  const [guardando, setGuardando] = useState(false)
  const [hecho, setHecho] = useState<{ titulo: string; lineas: LineaIngreso[] } | null>(null)
  const [cerrado, setCerrado] = useState<{ titulo: string; detalle: string; fotos: string[] } | null>(null)

  // «Atrás» del teléfono vuelve a la lista, y desde la lista a la entrada de un producto
  useAtras(!movil, salir)
  useAtras(!!form, () => setForm(null))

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

  const sumar = (l: LineaIngreso, n: number) => cambiar({ documento, lineas: lineas.map((x) => (x.id === l.id ? { ...x, cajas: n, error: undefined } : x)) })
  const conError = lineas.filter((l) => l.error).length
  const buscando = !!buscar.trim()

  const laCaja = (
    <Tarjeta>
      <h2>{lineas.length ? `${productosTexto(lineas.length)} en la caja` : 'Empieza una nueva caja'}</h2>
      <div className="d-caja d-ent-busca">
        <IcBuscar size={20} />
        <input ref={campoBuscar} type="search" aria-label="Nombre del producto" placeholder="Escanea o escribe el nombre" value={buscar} disabled={guardando} onChange={(e) => setBuscar(e.target.value)} />
        <button type="button" aria-label="Escanear" disabled={guardando} onClick={() => setCamara(true)}><IcEscanear size={22} /></button>
      </div>
      {buscando && (sugerencias.length > 0 ? (
        <div className="d-res">
          {sugerencias.map((p) => (
            <button key={p.id} type="button" onClick={() => elegir(p)}>
              <Miniatura producto={p} size={50} />
              <span><strong>{p.nombreComercial}</strong><small>{p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}</small></span>
            </button>
          ))}
        </div>
      ) : <p className="d-gris" style={{ margin: 0 }}>No está en el catálogo. El regente debe crearlo primero.</p>)}
      {!buscando && lineas.length === 0 && <p className="d-gris" style={{ margin: 0 }}>Escanea el primer producto de la caja.</p>}
      {!buscando && lineas.length > 0 && (
        <ul className="d-ic-lista">
          {lineas.map((l) => {
            const p = deProducto(l.productoId)
            const nombre = p?.nombreComercial ?? 'Producto'
            return (
              <li key={l.id}>
                <DeslizarDoble apagado={guardando} alEliminar={() => quitar(l)} alEditar={() => corregir(l)}>
                  <div className="d-ic-fila">
                    <Foto p={p} size={64} />
                    <button type="button" className="d-ic-tx" aria-label={`Corregir ${nombre} lote ${l.lote}`} disabled={guardando} onClick={() => corregir(l)} onKeyDown={(e) => { if (e.key === 'Delete') quitar(l) }}>
                      <strong>{nombre}</strong>
                      <span>Lote {l.lote}, vence {fecha(l.vence)}</span>
                      {l.error && <span className="ba">{l.error}</span>}
                    </button>
                    <span className="d-pasito">
                      <button type="button" aria-label={`Quitar una caja de ${nombre}`} disabled={guardando || l.cajas <= 1} onClick={() => sumar(l, l.cajas - 1)}>−</button>
                      <span aria-live="polite">{l.cajas}</span>
                      <button type="button" aria-label={`Agregar una caja de ${nombre}`} disabled={guardando} onClick={() => sumar(l, l.cajas + 1)}>+</button>
                    </span>
                    <button type="button" className="d-ic-x" aria-label={`Quitar de la caja ${nombre}`} disabled={guardando} onClick={() => quitar(l)}><IcCerrar size={18} /></button>
                  </div>
                </DeslizarDoble>
              </li>
            )
          })}
        </ul>
      )}
      {!movil && <button type="button" className="d-bt ancho" disabled={guardando} onClick={() => setCamara(true)}><IcEscanear size={20} />{lineas.length ? 'Agregar y escanear otro' : 'Escanear el primer producto'}</button>}
    </Tarjeta>
  )

  const factura = (lineas.length > 0 || guardando) && (
    <Tarjeta titulo="Revisa la factura">
      <label className="d-campo">Factura o remisión (opcional)
        <input type="text" value={documento} disabled={guardando} onChange={(e) => cambiar({ documento: e.target.value, lineas })} />
      </label>
      <dl className="d-datos">
        <div><dt>Recibe</dt><dd>{usuario.nombre}</dd></div>
        <div><dt>Productos</dt><dd>{productosTexto(lineas.length)}</dd></div>
        <div><dt>Cajas</dt><dd>{cajasTexto(totalCajas)}</dd></div>
      </dl>
      <p className="d-gris" style={{ margin: 0 }}>Compara con el papel. Nada entra al inventario hasta que cierres.</p>
      <DeslizarConfirmar marca texto="Desliza para cerrar ingreso" hecho="Ingreso cerrado" alConfirmar={registrar} />
    </Tarjeta>
  )

  const campos = form && producto && (
    <div className="d-pila d-ic-form">
      <Tarjeta>
        <div className="d-cto-ficha d-ent-ficha">
          <Foto p={producto} size={movil ? 84 : 110} />
          <div>
            <strong>{producto.nombreComercial}</strong>
            <span>{api.nombreForma(producto)}, {api.textoPresentacion(producto)}</span>
          </div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Lote y vencimiento">
        {lotesConocidos.length > 0 && (
          <div className="d-filtros" role="group" aria-label="Lotes ya registrados">
            {lotesConocidos.slice(0, 4).map((l) => (
              <button type="button" key={l.codigo} aria-pressed={lote === l.codigo} onClick={() => ponerLoteConocido(l.codigo)}>{l.codigo}</button>
            ))}
          </div>
        )}
        <button type="button" className="d-bt o g ancho" onClick={() => setLector(!lote || vence ? 'lote' : 'vencimiento')}>
          <IcCamara size={20} />Leer lote y vencimiento con la cámara
        </button>
        <div className="d-campos">
          <div>
            <label className="d-campo" htmlFor="ic-lote">Lote</label>
            <div className="d-caja d-ent-caja">
              <input id="ic-lote" type="text" autoCapitalize="characters" autoCorrect="off" placeholder="Como aparece en la caja" value={form.lote} onChange={(e) => poner({ lote: e.target.value.toUpperCase() })} />
              {hayVoz && <button type="button" aria-label="Dictar el lote" onClick={() => setDictado('lote')}><MicIcono size={20} /></button>}
            </div>
          </div>
          <div>
            <label className="d-campo" htmlFor="ic-vence">{form.soloMes ? 'Vencimiento (mes y año)' : 'Vencimiento (día, mes y año)'}</label>
            <div className="d-caja d-ent-caja">
              {form.soloMes
                ? <input id="ic-vence" type="month" value={form.mes} onChange={(e) => poner({ mes: e.target.value })} />
                : <input id="ic-vence" type="date" value={form.vence} onChange={(e) => poner({ vence: e.target.value, mes: e.target.value.slice(0, 7) })} />}
              {hayVoz && <button type="button" aria-label="Dictar el vencimiento" onClick={() => setDictado('vencimiento')}><MicIcono size={20} /></button>}
            </div>
            {vence && !fechaDistinta && !porVencer && <span className="d-ent-leido">{form.soloMes ? `Se guarda ${fecha(vence)}. ` : ''}En {diasRestantes(vence)} días.</span>}
          </div>
        </div>
        <label className="d-check-linea">
          <input type="checkbox" checked={form.soloMes} onChange={(e) => poner({ soloMes: e.target.checked })} />
          La caja solo trae mes y año
        </label>
        {fechaDistinta && <div role="alert" className="msg ba"><span>Este lote ya tiene vencimiento {fecha(fechaRegistrada!)}.</span></div>}
        {porVencer && <div role="alert" className="msg ba"><span>Vence en {db.configuracion.diasCuarentena} días o menos: no se puede recibir.</span></div>}
      </Tarjeta>
      <Tarjeta titulo="¿Cuántas cajas llegaron?">
        <div className="d-ent-cajas">
          <span className="d-pasito g">
            <button type="button" aria-label="Menos una caja" disabled={!cajasValidas || cajas <= 1} onClick={() => poner({ cajas: String(cajas - 1) })}>−</button>
            <input type="text" inputMode="numeric" aria-label="Cajas" value={form.cajas} placeholder="0" onChange={(e) => poner({ cajas: e.target.value.replace(/\D/g, '') })} />
            <button type="button" aria-label="Más una caja" onClick={() => poner({ cajas: String((cajasValidas ? cajas : 0) + 1) })}>+</button>
          </span>
        </div>
      </Tarjeta>
      <div className={movil ? 'd-pie d-navpasos' : 'd-navpasos'}>
        <button type="button" className="d-bt g" onClick={() => setForm(null)}>Cancelar</button>
        <button type="button" className="d-bt g" disabled={!listo} onClick={() => agregar(false)}>{form.edita ? 'Guardar' : 'Agregar'}</button>
        <button type="button" className="d-bt p g" disabled={!listo} onClick={() => agregar(true)}>{form.edita ? 'Guardar y escanear' : 'Agregar y escanear otro'}</button>
      </div>
    </div>
  )

  return (
    <div className="d-pila">
      {cerrado && <IngresoCerrado titulo={cerrado.titulo} detalle={cerrado.detalle} fotos={cerrado.fotos} cerrar={() => setCerrado(null)} />}
      {!movil && (
        <Encabezado titulo="Caja con varios productos">
          <button type="button" className="d-bt t" disabled={guardando} onClick={salir}>Un solo producto</button>
        </Encabezado>
      )}
      {campos || (
        <>
          {hecho && (
            <Registrados titulo={hecho.titulo} cerrar={() => setHecho(null)}
              items={hecho.lineas.map((l) => ({ clave: l.id, producto: deProducto(l.productoId), lote: l.lote, cajas: l.cajas }))} />
          )}
          {conError > 0 && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{productosTexto(conError)} no se pudieron registrar. Revisa el motivo en la lista.</span></div>}
          {movil && lineas.length > 0 && <button type="button" className="d-bt p g ancho" disabled={guardando} onClick={() => setCamara(true)}><IcEscanear size={20} />Agregar y escanear otro</button>}
          <div className={factura ? 'd-entrada' : 'd-860'}>
            {laCaja}
            {factura}
          </div>
        </>
      )}
      {camara && (
        <Suspense fallback={<div role="status" className="msg">Preparando la cámara…</div>}>
          <EscanerCamara alLeer={leerCodigo} lista={lineas.length ? productosTexto(lineas.length) : undefined}
            sinEscanear={() => { campoBuscar.current?.focus(); setCamara(false) }} cerrar={() => setCamara(false)} resumen={lineas.length ? `Volver a la lista · ${productosTexto(lineas.length)}` : 'Volver a la lista'} />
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
