import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import * as api from '../api/store'
import { codigosDe, tieneEan } from '../api/store'
import * as conteos from '../api/conteos'
import type { Avance, ConteoPendiente, Grupo, PorAprobar, ResumenConteos } from '../api/conteos'
import type { ApiError, Producto } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import FotoProducto from '../components/FotoProducto'
import TarjetaDeslizar from '../components/TarjetaDeslizar'
import { FilasEsqueleto } from '../components/Esqueleto'
import { CabeceraSeccion, useSeccion } from '../components/Secciones'
import { Tag, Tile, Vacio } from '../components/ui'
import { IcAlerta, IcBuscar, IcChequeo, IcChevronDerecha, IcDataMatrix, IcEscanear, IcInventario, IcUsuarios } from '../components/iconos'
import { useAtras } from '../utils/atras'
import { fecha, fechaHora } from '../utils/formato'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

const ROTACIONES = [
  { id: 'alta', titulo: 'Alta rotación', plazo: 'Cada 7 días' },
  { id: 'media', titulo: 'Media rotación', plazo: 'Cada 30 días' },
  { id: 'baja', titulo: 'Baja rotación', plazo: 'Cada 90 días' },
] as const
const TITULOS: Record<string, string> = { alta: 'Alta rotación', media: 'Media rotación', baja: 'Baja rotación', general: 'Conteo general', libre: 'Conteo libre', aprobar: 'Por aprobar', personas: 'Quién aprueba' }
/** Lotes que hay por contar en un grupo. */
const delGrupo = (pendientes: ConteoPendiente[], g: string) => pendientes.filter((c) =>
  g === 'general' || g === 'libre' ? c.tipo === g : c.tipo === 'ciclico' && c.rotacion === g)
const soloDigitos = (t: string) => t.replace(/\D/g, '')
const cajas = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`
const lotes = (n: number) => `${n} ${n === 1 ? 'lote' : 'lotes'} por contar`

function Foto({ p, size }: { p: Producto; size: number }) {
  return p.imagenUrl
    ? <img className="ent-foto" src={p.imagenUrl} alt="" loading="lazy" decoding="async" draggable={false} style={{ width: size, height: size }} />
    : <Tile texto={p.nombreComercial} />
}

const Barras = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M8 9v6M12 9v6M16 9v6" /></svg>
)

/** Producto con foto que se amplía, nombre, lote y los 6 últimos dígitos del EAN. */
function Ficha({ p, c, conLote }: { p: Producto; c: ConteoPendiente; /** Al contar hace falta saber qué lote es. */ conLote?: boolean }) {
  return (
    <div className="cto-prod">
      {/* Tocar la foto la amplía; no debe contar como deslizar la tarjeta */}
      <div className="cto-foto" onPointerDown={(e) => e.stopPropagation()}>
        {p.imagenUrl ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} size={88} directa /> : <Tile texto={p.nombreComercial} />}
      </div>
      <div className="cto-datos">
        <p>{p.nombreComercial}{p.principios.some((x) => p.nombreComercial.includes(String(x.concentracion))) ? '' : ` ${p.principios.map((x) => `${x.concentracion}${x.unidad}`).join(' / ')}`}</p>
        {conLote && <small>Lote <span className="mono">{c.lote}</span> · vence {fecha(c.vence)}</small>}
        <span className="cto-ean"><Barras /><span className="mono">{codigosDe(p).map((e) => e.slice(-6)).join(' · ')}</span></span>
        {c.estado === 'recontar' && <Tag tono="wa">Segundo conteo</Tag>}
      </div>
    </div>
  )
}

/** Anillo con el porcentaje contado. */
function Anillo({ a }: { a: Avance }) {
  const pct = a.total ? Math.round((a.hechos / a.total) * 100) : 0
  const largo = 2 * Math.PI * 24
  return (
    <span className="cto-anillo" role="img" aria-label={`${pct} por ciento contado`}>
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="24" />
        {pct > 0 && <circle className="v" cx="28" cy="28" r="24" strokeDasharray={`${(largo * pct) / 100} ${largo}`} />}
      </svg>
      <b>{pct}</b>
    </span>
  )
}

function Fila({ icono, titulo, detalle, fin, abrir }: { icono: ReactNode; titulo: string; detalle: string; fin?: ReactNode; abrir: () => void }) {
  return (
    <button type="button" className="cto-fila" onClick={abrir}>
      <span className="cto-ic">{icono}</span>
      <span className="cto-tx"><b>{titulo}</b><small>{detalle}</small></span>
      {fin ?? <IcChevronDerecha size={20} />}
    </button>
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
  const [buscando, setBuscando] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(() => conteos.listar()
    .then((d) => { setDatos(d); setError(null) })
    .catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  useAtras(!!activo, () => setActivo(null))

  const producto = (id: string) => db.productos.find((p) => p.id === id)
  const de = (g: string) => delGrupo(datos?.pendientes ?? [], g)
  const q = buscar.trim().toLowerCase()
  const coincide = (p: Producto) => !q || p.nombreComercial.toLowerCase().includes(q) || codigosDe(p).some((e) => e.includes(q))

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
          terminado={(texto) => {
            // Como una meta: se pasa solo al siguiente del mismo grupo
            const grupo = activo.tipo === 'ciclico' ? activo.rotacion : activo.tipo
            const siguiente = de(grupo).find((c) => c.id !== activo.id) ?? null
            setAviso(texto)
            setDatos((d) => d && { ...d, pendientes: d.pendientes.filter((c) => c.id !== activo.id) })
            setActivo(siguiente)
            void cargar()
          }}
          aviso={aviso}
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

  const abrir = (id: string) => { setAviso(null); setBuscar(''); setBuscando(false); sec.abrir(id) }

  if (!abierta) {
    const pendientes = datos?.pendientes ?? []
    // «Iniciar conteo» empieza por lo que más rota
    const primero = [...ROTACIONES.map((r) => r.id), 'general', 'libre'].flatMap((g) => delGrupo(pendientes, g))[0]
    const porContar = (g: string) => { const n = de(g).length; return n ? lotes(n) : 'Nada pendiente hoy' }
    const avanceDe = (g: Grupo) => datos?.avance?.[g] ?? { hechos: 0, total: 0 }
    return (
      <div className="cto">
        <div className="cto-cab">
          <h1>Progreso de conteos</h1>
          {usuario.rol === 'administrador' && <button type="button" className="b g sm" onClick={() => abrir('personas')}><IcUsuarios size={18} />Quién aprueba</button>}
        </div>
        {mensajes}
        {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}
        {datos && (
          <>
            {ROTACIONES.map((r) => (
              <Fila key={r.id} icono={<IcInventario />} titulo={r.titulo} detalle={`${r.plazo} · ${porContar(r.id)}`} fin={<Anillo a={avanceDe(r.id)} />} abrir={() => abrir(r.id)} />
            ))}
            <Fila icono={<IcDataMatrix />} titulo="Conteo general" detalle={de('general').length ? lotes(de('general').length) : 'Todos los productos'} fin={avanceDe('general').total ? <Anillo a={avanceDe('general')} /> : undefined} abrir={() => abrir('general')} />
            <Fila icono={<IcBuscar />} titulo="Conteo libre" detalle={de('libre').length ? lotes(de('libre').length) : 'El producto que tú elijas'} abrir={() => abrir('libre')} />
            {datos.puedeAprobar && <Fila icono={<IcChequeo />} titulo="Por aprobar" detalle="Conteos que no cuadraron" fin={datos.porAprobar ? <Tag tono="ba">{datos.porAprobar}</Tag> : undefined} abrir={() => abrir('aprobar')} />}
            <div className="cto-pie">
              <button type="button" className={`b lg ${primero ? 'p' : 'off'}`} disabled={!primero} onClick={() => { abrir(primero.tipo === 'ciclico' ? primero.rotacion : primero.tipo); setActivo(primero) }}>
                {primero ? 'Iniciar conteo' : 'Estás al día por hoy'}
              </button>
            </div>
          </>
        )}
      </div>
    )
  }

  const esRotacion = ROTACIONES.some((r) => r.id === abierta)
  const lista = esRotacion || abierta === 'general' || abierta === 'libre' ? de(abierta) : []
  const visibles = lista.filter((c) => { const p = producto(c.productoId); return p && coincide(p) })

  return (
    <div className="cto">
      <CabeceraSeccion titulo={TITULOS[abierta]} volver={() => { setBuscar(''); setBuscando(false); sec.volver() }}>
        {/* La búsqueda es solo una lupa; la casilla aparece al tocarla */}
        {(esRotacion || abierta === 'general' || abierta === 'libre') && (
          buscando ? (
            <div className="cto-busca">
              <input type="search" autoFocus aria-label="Buscar producto" value={buscar} placeholder="Nombre o EAN" onChange={(e) => setBuscar(e.target.value)} />
              <button type="button" aria-label="Cerrar búsqueda" onClick={() => { setBuscar(''); setBuscando(false) }}>×</button>
            </div>
          ) : (
            <button type="button" className="cto-lupa" aria-label="Buscar producto" onClick={() => setBuscando(true)}><IcBuscar size={22} /></button>
          )
        )}
      </CabeceraSeccion>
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

      {abierta === 'libre' && !q && lista.length === 0 && <Vacio>Toca la lupa para buscar el producto que quieres contar.</Vacio>}
      {abierta === 'libre' && q && (
        <div className="ent-lista">
          {db.productos.filter(coincide).slice(0, 8).map((p) => (
            <button key={p.id} type="button" disabled={ocupado} onClick={() => void hacer(async () => { await conteos.iniciarLibre(p.id); setBuscar(''); setBuscando(false) })}>
              <Foto p={p} size={40} />
              <div><b>{p.nombreComercial}</b><span>EAN …{p.ean.slice(-6)}</span></div>
            </button>
          ))}
          {!db.productos.some(coincide) && <Vacio>Ningún producto coincide.</Vacio>}
        </div>
      )}

      {datos && esRotacion && lista.length === 0 && <Vacio>Hoy no hay lotes asignados en este grupo.</Vacio>}
      {visibles.length > 0 && <p className="cto-guia">Desliza el producto de derecha a izquierda para contarlo.</p>}
      {(abierta === 'libre' && q ? [] : visibles).map((c) => {
        const p = producto(c.productoId)!
        return (
          <TarjetaDeslizar key={c.id} etiqueta={`Contar ${p.nombreComercial} lote ${c.lote}`} elegir={() => { setAviso(null); setActivo(c) }}>
            <Ficha p={p} c={c} />
          </TarjetaDeslizar>
        )
      })}

      {visibles.length > 0 && !(abierta === 'libre' && q) && (
        <div className="cto-pie">
          <button type="button" className="b p lg" onClick={() => { setAviso(null); setActivo(visibles[0]) }}>Iniciar conteo</button>
        </div>
      )}

      {abierta === 'aprobar' && <Bandeja cambiada={() => void cargar()} />}
      {abierta === 'personas' && usuario.rol === 'administrador' && <Personas />}
    </div>
  )
}

/** Un lote: confirmar el producto con su EAN y escribir lo que hay en físico. No muestra lo que dice el sistema. */
function Contar({ p, c, aviso, volver, recontar, terminado }: {
  p: Producto
  c: ConteoPendiente
  /** Resultado del lote anterior. */
  aviso: string | null
  volver: () => void
  recontar: () => void
  terminado: (texto: string) => void
}) {
  // La cámara se abre sola apenas se elige el producto
  const [camara, setCamara] = useState(true)
  const campoEan = useRef<HTMLInputElement>(null)
  const [escrito, setEscrito] = useState('')
  const [ean, setEan] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [noCuadra, setNoCuadra] = useState(c.estado === 'recontar')

  const terminaciones = codigosDe(p).map((e) => e.slice(-6)).join(' o ')

  const confirmar = (codigo: string) => {
    if (!tieneEan(p, codigo)) {
      setError(`Ese código no es de ${p.nombreComercial}. Busca el EAN que termina en ${terminaciones}.`)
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
      {aviso && <div role="status" className="msg ok"><IcChequeo size={18} /><span>{aviso}</span></div>}
      <div className="ent-tarjeta"><Ficha p={p} c={c} conLote /></div>

      {noCuadra && (
        <div role="alert" className="msg ba"><IcAlerta size={18} /><span>El conteo no coincide. Verifica y vuelve a contar.</span></div>
      )}

      {!ean ? (
        <>
          <form className="cto-escribir" onSubmit={(e) => { e.preventDefault(); if (confirmar(escrito)) setEscrito('') }}>
            <label className="fl">
              O escribe el EAN completo
              <input ref={campoEan} type="text" inputMode="numeric" value={escrito} onChange={(e) => setEscrito(soloDigitos(e.target.value))} />
            </label>
            <button type="submit" className={`b ${escrito.length >= 8 ? 's' : 'off'}`} disabled={escrito.length < 8}>Confirmar</button>
          </form>
          <div className="cto-pie">
            <button type="button" className="b p lg" onClick={() => { setError(null); setCamara(true) }}><IcEscanear size={20} />Escanear código para confirmar</button>
          </div>
        </>
      ) : (
        <form className="cto-cantidad" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
          <div role="status" className="msg ok"><IcChequeo size={18} /><span>Producto confirmado</span></div>
          <label className="fl">
            ¿Cuántas cajas hay en físico?
            <input type="text" inputMode="numeric" autoFocus className="cto-num" value={cantidad} onChange={(e) => setCantidad(soloDigitos(e.target.value).slice(0, 5))} />
          </label>
          <div className="cto-pie">
            <button type="submit" className={`b lg ${cantidad !== '' && !guardando ? 'p' : 'off'}`} disabled={cantidad === '' || guardando}>{guardando ? 'Comparando…' : 'Guardar conteo'}</button>
          </div>
        </form>
      )}
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

      {camara && (
        <Suspense fallback={null}>
          <EscanerCamara
            cerrar={volver}
            resumen="Cancelar"
            textoManual="Ingreso manual"
            ingresarCodigo={() => { setCamara(false); setError(null); campoEan.current?.focus() }}
            alLeer={(codigo) => {
              if (!confirmar(codigo)) return { ok: false, titulo: 'No es este producto', detalle: `El EAN debe terminar en ${terminaciones}.` }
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
