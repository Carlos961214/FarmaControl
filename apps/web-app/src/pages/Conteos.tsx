import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import * as api from '../api/store'
import * as conteos from '../api/conteos'
import type { ConteoPendiente, PorAprobar, ResumenConteos, TipoConteo } from '../api/conteos'
import type { ApiError, Producto } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import TarjetaDeslizar from '../components/TarjetaDeslizar'
import { FilasEsqueleto } from '../components/Esqueleto'
import { CabeceraSeccion, MenuSecciones, useSeccion, type ItemHub } from '../components/Secciones'
import { Tag, Tile, Vacio } from '../components/ui'
import { IcAlerta, IcBuscar, IcChequeo, IcEscanear, IcHistorial, IcInventario, IcUsuarios } from '../components/iconos'
import { useAtras } from '../utils/atras'
import { fecha, fechaHora } from '../utils/formato'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

const TITULOS: Record<string, string> = { ciclico: 'Conteos cíclicos', general: 'Conteo general', libre: 'Conteo libre', aprobar: 'Por aprobar', personas: 'Quién aprueba' }
const soloDigitos = (t: string) => t.replace(/\D/g, '')
const mismoEan = (a: string, b: string) => a.replace(/^0+/, '') === b.replace(/^0+/, '')
const cajas = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`
const lotes = (n: number) => `${n} ${n === 1 ? 'lote' : 'lotes'} por contar`

function Foto({ p, size }: { p: Producto; size: number }) {
  return p.imagenUrl
    ? <img className="ent-foto" src={p.imagenUrl} alt="" loading="lazy" decoding="async" draggable={false} style={{ width: size, height: size }} />
    : <Tile texto={p.nombreComercial} />
}

/** Producto con foto, lote y los 6 últimos dígitos del EAN. */
function Ficha({ p, c, size = 72 }: { p: Producto; c: ConteoPendiente; size?: number }) {
  return (
    <div className="cto-ficha">
      <Foto p={p} size={size} />
      <div>
        <b>{p.nombreComercial}</b>
        <small>Lote <span className="mono">{c.lote}</span> · vence {fecha(c.vence)}</small>
        <span className="cto-ean">EAN …<span className="mono">{p.ean.slice(-6)}</span></span>
        {c.estado === 'recontar' && <Tag tono="wa">Segundo conteo</Tag>}
      </div>
    </div>
  )
}

export default function Conteos() {
  const usuario = useUsuario()
  const db = api.useDb()
  const sec = useSeccion()
  const [datos, setDatos] = useState<ResumenConteos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [activo, setActivo] = useState<ConteoPendiente | null>(null)
  const [buscar, setBuscar] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(() => conteos.listar()
    .then((d) => { setDatos(d); setError(null) })
    .catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  useAtras(!!activo, () => setActivo(null))

  const producto = (id: string) => db.productos.find((p) => p.id === id)
  const de = (tipo: TipoConteo) => (datos?.pendientes ?? []).filter((c) => c.tipo === tipo)
  const q = buscar.trim().toLowerCase()
  const coincide = (p: Producto) => !q || p.nombreComercial.toLowerCase().includes(q) || p.ean.includes(q)

  const hacer = async (accion: () => Promise<unknown>) => {
    setOcupado(true); setError(null)
    try { await accion(); await cargar() } catch (e) { setError((e as ApiError).message) } finally { setOcupado(false) }
  }

  if (activo) {
    const p = producto(activo.productoId)
    if (p) {
      return (
        <Contar
          key={activo.id}
          p={p}
          c={activo}
          volver={() => setActivo(null)}
          recontar={() => { setActivo({ ...activo, estado: 'recontar' }); void cargar() }}
          terminado={(texto) => { setAviso(texto); setActivo(null); void cargar() }}
        />
      )
    }
  }

  const abierta = sec.actual && TITULOS[sec.actual] ? sec.actual : null
  const mensajes = (
    <>
      {aviso && (
        <div role="status" className="msg ok">
          <IcChequeo size={18} /><div style={{ flex: 1 }}>{aviso}</div>
          <button type="button" className="b g sm" onClick={() => setAviso(null)}>Cerrar</button>
        </div>
      )}
      {error && (
        <div role="alert" className="msg ba">
          <IcAlerta size={18} /><div style={{ flex: 1 }}>{error}</div>
          <button type="button" className="b g sm" onClick={() => void cargar()}>Reintentar</button>
        </div>
      )}
    </>
  )

  if (!abierta) {
    const items: ItemHub[] = [
      { id: 'ciclico', titulo: 'Conteos cíclicos', detalle: datos ? lotes(de('ciclico').length) : 'Asignados por rotación', icono: <IcHistorial /> },
      { id: 'general', titulo: 'Conteo general', detalle: datos && de('general').length ? lotes(de('general').length) : 'Todos los productos', icono: <IcInventario /> },
      { id: 'libre', titulo: 'Conteo libre', detalle: 'El producto que tú elijas', icono: <IcBuscar /> },
      ...(datos?.puedeAprobar ? [{ id: 'aprobar', titulo: 'Por aprobar', detalle: 'Conteos que no cuadraron', icono: <IcChequeo />, aviso: datos.porAprobar ? <Tag tono="ba">{datos.porAprobar}</Tag> : undefined }] : []),
      ...(usuario.rol === 'administrador' ? [{ id: 'personas', titulo: 'Quién aprueba', detalle: 'Además del administrador', icono: <IcUsuarios /> }] : []),
    ]
    return (
      <div className="cto">
        <div className="hd"><div><h1>Conteos de inventario</h1><p>Cuentas lo que hay en el estante y el sistema lo compara.</p></div></div>
        {mensajes}
        <MenuSecciones items={items} onElegir={(id) => { setAviso(null); setBuscar(''); sec.abrir(id) }} />
      </div>
    )
  }

  const lista = abierta === 'ciclico' || abierta === 'general' || abierta === 'libre' ? de(abierta) : []
  const visibles = lista.filter((c) => { const p = producto(c.productoId); return p && coincide(p) })

  return (
    <div className="cto">
      <CabeceraSeccion titulo={TITULOS[abierta]} volver={sec.volver} />
      {mensajes}
      {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}

      {abierta === 'general' && datos && lista.length === 0 && (
        usuario.rol === 'auxiliar'
          ? <Vacio>No hay un conteo general abierto. Lo inicia el regente o el administrador.</Vacio>
          : (
            <div className="ent-tarjeta">
              <b>Contar todos los productos</b>
              <p className="mu">Se crea un conteo por cada lote con existencias. Puedes hacerlo entre varias personas.</p>
              <button type="button" className={`b lg ${ocupado ? 'off' : 'p'}`} disabled={ocupado} onClick={() => void hacer(conteos.iniciarGeneral)}>{ocupado ? 'Preparando…' : 'Iniciar conteo general'}</button>
            </div>
          )
      )}

      {abierta === 'libre' && (
        <>
          <label className="fl">
            Busca el producto
            <input type="text" value={buscar} placeholder="Nombre o EAN" onChange={(e) => setBuscar(e.target.value)} />
          </label>
          {q && (
            <div className="ent-lista">
              {db.productos.filter(coincide).slice(0, 8).map((p) => (
                <button key={p.id} type="button" disabled={ocupado} onClick={() => void hacer(async () => { await conteos.iniciarLibre(p.id); setBuscar('') })}>
                  <Foto p={p} size={40} />
                  <div><b>{p.nombreComercial}</b><span>EAN …{p.ean.slice(-6)}</span></div>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {(abierta === 'ciclico' || abierta === 'general') && lista.length > 6 && (
        <input type="text" className="cto-filtro" aria-label="Filtrar productos" value={buscar} placeholder="Filtrar por nombre o EAN" onChange={(e) => setBuscar(e.target.value)} />
      )}
      {datos && abierta === 'ciclico' && lista.length === 0 && <Vacio>No tienes conteos cíclicos pendientes por hoy.</Vacio>}
      {visibles.length > 0 && <p className="cto-guia">Desliza el producto de derecha a izquierda para contarlo.</p>}
      {(abierta === 'libre' && q ? [] : visibles).map((c) => {
        const p = producto(c.productoId)!
        return (
          <TarjetaDeslizar key={c.id} etiqueta={`Contar ${p.nombreComercial} lote ${c.lote}`} elegir={() => { setAviso(null); setActivo(c) }}>
            <Ficha p={p} c={c} />
          </TarjetaDeslizar>
        )
      })}

      {abierta === 'aprobar' && <Bandeja cambiada={() => void cargar()} />}
      {abierta === 'personas' && usuario.rol === 'administrador' && <Personas />}
    </div>
  )
}

/** Un lote: confirmar el producto con su EAN y escribir lo que hay en físico. No muestra lo que dice el sistema. */
function Contar({ p, c, volver, recontar, terminado }: {
  p: Producto
  c: ConteoPendiente
  volver: () => void
  recontar: () => void
  terminado: (texto: string) => void
}) {
  const [camara, setCamara] = useState(false)
  const [escrito, setEscrito] = useState('')
  const [ean, setEan] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [noCuadra, setNoCuadra] = useState(c.estado === 'recontar')

  const confirmar = (codigo: string) => {
    if (!mismoEan(codigo, p.ean)) {
      setError(`Ese código no es de ${p.nombreComercial}. Busca el EAN que termina en ${p.ean.slice(-6)}.`)
      return false
    }
    setEan(codigo); setError(null); navigator.vibrate?.(30)
    return true
  }

  const guardar = async () => {
    if (!ean || cantidad === '' || guardando) return
    setGuardando(true); setError(null)
    try {
      const { resultado } = await conteos.contar(c.id, Number(cantidad), ean)
      if (resultado === 'correcto') terminado(`✓ Correcto: ${p.nombreComercial} lote ${c.lote}.`)
      else if (resultado === 'por_aprobar') terminado(`${p.nombreComercial} lote ${c.lote} no cuadró en el segundo conteo y quedó enviado a aprobación.`)
      else {
        setNoCuadra(true); setCantidad('')
        navigator.vibrate?.([60, 60, 60])
        recontar()
      }
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="cto">
      <CabeceraSeccion titulo={c.estado === 'recontar' ? 'Segundo conteo' : 'Contar'} volver={volver} />
      <div className="ent-tarjeta"><Ficha p={p} c={c} size={96} /></div>

      {noCuadra && (
        <div role="alert" className="msg ba"><IcAlerta size={18} /><span>El conteo no coincide. Verifica y vuelve a contar.</span></div>
      )}

      {!ean ? (
        <>
          <button type="button" className="b p lg" onClick={() => { setError(null); setCamara(true) }}><IcEscanear size={20} />Escanear código para confirmar</button>
          <form className="cto-escribir" onSubmit={(e) => { e.preventDefault(); if (confirmar(escrito)) setEscrito('') }}>
            <label className="fl">
              O escribe el EAN completo
              <input type="text" inputMode="numeric" value={escrito} onChange={(e) => setEscrito(soloDigitos(e.target.value))} />
            </label>
            <button type="submit" className={`b ${escrito.length >= 8 ? 's' : 'off'}`} disabled={escrito.length < 8}>Confirmar</button>
          </form>
        </>
      ) : (
        <form className="cto-cantidad" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
          <div role="status" className="msg ok"><IcChequeo size={18} /><span>Producto confirmado</span></div>
          <label className="fl">
            ¿Cuántas cajas hay en físico?
            <input type="text" inputMode="numeric" autoFocus className="cto-num" value={cantidad} onChange={(e) => setCantidad(soloDigitos(e.target.value).slice(0, 5))} />
          </label>
          <button type="submit" className={`b lg ${cantidad !== '' && !guardando ? 'p' : 'off'}`} disabled={cantidad === '' || guardando}>{guardando ? 'Comparando…' : 'Guardar conteo'}</button>
        </form>
      )}
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

      {camara && (
        <Suspense fallback={null}>
          <EscanerCamara
            cerrar={() => setCamara(false)}
            resumen="Cerrar cámara"
            alLeer={(codigo) => {
              if (!confirmar(codigo)) return { ok: false, titulo: 'No es este producto', detalle: `El EAN debe terminar en ${p.ean.slice(-6)}.` }
              setCamara(false)
              return { ok: true, titulo: 'Producto confirmado' }
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

function Bandeja({ cambiada }: { cambiada: () => void }) {
  const db = api.useDb()
  const [filas, setFilas] = useState<PorAprobar[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const cargar = useCallback(() => conteos.bandeja().then(setFilas).catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  const resolver = async (id: string, accion: 'aprobar' | 'recontar') => {
    setOcupado(id); setError(null)
    try {
      await conteos.resolver(id, accion)
      if (accion === 'aprobar') await api.recargar()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      await cargar()
      cambiada()
      setOcupado(null)
    }
  }

  return (
    <>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {!filas && !error && <FilasEsqueleto filas={2} etiqueta="Cargando aprobaciones" />}
      {filas?.length === 0 && <Vacio>No hay conteos por aprobar.</Vacio>}
      {filas?.map((f) => {
        const p = db.productos.find((x) => x.id === f.productoId)
        const dif = f.segundo !== null && f.sistema !== null ? f.segundo - f.sistema : 0
        return (
          <article key={f.id} className="ent-tarjeta">
            <div className="cto-ficha">
              {p && <Foto p={p} size={56} />}
              <div>
                <b>{p?.nombreComercial}</b>
                <small>Lote <span className="mono">{f.lote}</span></small>
                <small>Contó {(f.contadoPor && api.usuario(f.contadoPor)?.nombre) || '—'}{f.contadoEn ? ` · ${fechaHora(f.contadoEn)}` : ''}</small>
              </div>
            </div>
            {f.propio ? (
              <p className="mu">Tú hiciste este conteo: lo debe revisar otra persona.</p>
            ) : (
              <>
                <div className="ent-resumen">
                  <div><span>Sistema</span><b>{cajas(f.sistema ?? 0)}</b></div>
                  <div><span>Primer conteo</span><b>{cajas(f.primero ?? 0)}</b></div>
                  <div><span>Segundo conteo</span><b>{cajas(f.segundo ?? 0)}</b></div>
                  <div><span>{dif < 0 ? 'Faltan' : dif > 0 ? 'Sobran' : 'Diferencia'}</span><b>{cajas(Math.abs(dif))}</b></div>
                </div>
                <div className="cto-acciones">
                  <button type="button" className="b s" disabled={!!ocupado} onClick={() => void resolver(f.id, 'recontar')}>Pedir recontar</button>
                  <button type="button" className="b p" disabled={!!ocupado} onClick={() => void resolver(f.id, 'aprobar')}>{ocupado === f.id ? 'Guardando…' : 'Aprobar y ajustar'}</button>
                </div>
              </>
            )}
          </article>
        )
      })}
    </>
  )
}

function Personas() {
  const db = api.useDb()
  const [asignados, setAsignados] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { conteos.aprobadores().then(setAsignados).catch((e: ApiError) => setError(e.message)) }, [])

  const cambiar = (id: string, activo: boolean) => conteos.fijarAprobador(id, activo)
    .then((r) => { setAsignados(r); setError(null) })
    .catch((e: ApiError) => setError(e.message))

  const personas = db.usuarios.filter((u) => u.activo && u.rol !== 'administrador')
  return (
    <>
      <p className="mu">El administrador siempre puede aprobar. Marca a quién más le permites hacerlo. Nadie aprueba sus propios conteos.</p>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {asignados && personas.length === 0 && <Vacio>No hay más personas activas.</Vacio>}
      {asignados && personas.map((u) => (
        <label key={u.id} className="cto-persona">
          <span><b>{u.nombre}</b><small>{u.rol === 'regente' ? 'Regente' : 'Auxiliar'}</small></span>
          <input type="checkbox" checked={asignados.includes(u.id)} onChange={(e) => void cambiar(u.id, e.target.checked)} />
        </label>
      ))}
    </>
  )
}
