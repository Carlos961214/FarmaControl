import { Arte, Ficha as Dibujo } from '../components/Arte'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import * as api from '../api/store'
import { codigosDe, tieneEan } from '../api/store'
import * as conteos from '../api/conteos'
import type { Avance, Causa, ConteoPendiente, Diferencia, Grupo, PorAprobar, ResumenConteos } from '../api/conteos'
import type { ApiError, Producto } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import { useAvisos } from '../components/Avisos'
import { Objeto3D } from '../components/Objeto3D'
import { precalentarLector } from '../utils/lectorRapido'
import ConteoPartes, { usePartes } from '../components/ConteoPartes'
import DeslizarConfirmar from '../components/DeslizarConfirmar'
import { FilasEsqueleto } from '../components/Esqueleto'
import { useSeccion } from '../components/Secciones'
import { EnBarra, Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import { useMovil } from '../utils/useMovil'
import { IcAlerta, IcBuscar, IcChequeo, IcChevronDerecha, IcDataMatrix, IcEscanear, IcInventario } from '../components/iconos'
import { useAtras } from '../utils/atras'
import { fecha, fechaHora } from '../utils/formato'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

const GRUPOS: { id: Grupo; titulo: string; plazo: string }[] = [
  { id: 'semanal', titulo: 'Semanal', plazo: 'Al azar · esta semana' },
  { id: 'bisemanal', titulo: 'Bisemanal', plazo: 'Al azar · cada 2 semanas' },
  { id: 'mensual', titulo: 'Mensual', plazo: 'Todos · este mes' },
  { id: 'misiones', titulo: 'Misiones', plazo: 'Quedan menos de 3' },
]
const TITULOS: Record<string, string> = { meta: 'Meta', semanal: 'Meta semanal', bisemanal: 'Meta bisemanal', mensual: 'Meta mensual', misiones: 'Misiones', aprobar: 'Por aprobar', diferencias: 'Diferencias', personas: 'Quién aprueba' }
/** Lotes que hay por contar en un grupo. */
const delGrupo = (pendientes: ConteoPendiente[], g: string) => pendientes.filter((c) => c.grupos.includes(g as Grupo))
const soloDigitos = (t: string) => t.replace(/\D/g, '')
const cajas = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`
const lotes = (n: number) => `${n} ${n === 1 ? 'lote' : 'lotes'}`

/** Foto que se amplía, nombre, lote y los 6 últimos dígitos del EAN. */
function Ficha({ p, c, size = 84 }: { p: Producto; c: { lote: string }; size?: number }) {
  return (
    <div className="d-cto-ficha">
      <Miniatura producto={p} size={size} />
      <div>
        <strong>{p.nombreComercial}</strong>
        <span>Lote {c.lote}, EAN …{codigosDe(p).map((e) => e.slice(-6)).join(' · …')}</span>
        {api.textoUbicacion(p) && <span>{api.textoUbicacion(p)}</span>}
      </div>
    </div>
  )
}

/** Anillo con el porcentaje contado. */
function Anillo({ a }: { a: Avance }) {
  // Solo marca 100 cuando de verdad no falta nada
  const pct = a.total ? Math.floor((a.hechos / a.total) * 100) : 0
  const largo = 2 * Math.PI * 24
  return (
    <span className="cto-anillo" role="img" aria-label={a.total ? `${a.hechos} de ${a.total} contados` : 'Sin conteos'}>
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="24" />
        {pct > 0 && <circle className="v" cx="28" cy="28" r="24" strokeDasharray={`${(largo * pct) / 100} ${largo}`} />}
      </svg>
      <b>{a.total ? pct : '—'}</b>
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
  useEffect(() => {
    void import('../components/EscanerCamara')
    precalentarLector()
  }, [])
  const usuario = useUsuario()
  const db = api.useDb()
  const sec = useSeccion()
  const [datos, setDatos] = useState<ResumenConteos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activo, setActivo] = useState<ConteoPendiente | null>(null)
  const [buscar, setBuscar] = useState('')
  const [buscando, setBuscando] = useState(false)
  // Meta mensual: se escanea cualquier caja, en el orden que se quiera
  const [escaneando, setEscaneando] = useState(false)
  const [varios, setVarios] = useState<{ ean: string; lotes: ConteoPendiente[] } | null>(null)
  const [leido, setLeido] = useState('')
  const [resultado, setResultado] = useState<{ tipo: 'bien' | 'aprobar'; texto: string; siguiente: ConteoPendiente | null } | null>(null)
  const movil = useMovil()

  const cargar = useCallback(() => conteos.listar()
    .then((d) => { setDatos(d); setError(null) })
    .catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  const salirDelConteo = () => { setActivo(null); setEscaneando(false); setLeido(''); setResultado(null) }
  useAtras(!!activo || !!resultado, salirDelConteo)
  useAtras(escaneando && !activo && !varios, () => setEscaneando(false))
  useAtras(!!varios, () => { setVarios(null); setEscaneando(false) })

  const producto = (id: string) => db.productos.find((p) => p.id === id)
  const de = (g: string) => delGrupo(datos?.pendientes ?? [], g)
  const q = buscar.trim().toLowerCase()
  const coincide = (p: Producto) => !q || p.nombreComercial.toLowerCase().includes(q) || codigosDe(p).some((e) => e.includes(q))

  // Tras «Continuar sin escanear», «Contar» lleva directo al conteo en esa meta
  const [sinEscaner, setSinEscaner] = useState(false)
  useEffect(() => setSinEscaner(false), [sec.actual])
  const contarEscaneado = (c: ConteoPendiente, ean: string) => { setVarios(null); setLeido(ean); setActivo(c) }
  const alEscanear = (codigo: string) => {
    const suyos = de(sec.actual ?? '').filter((c) => { const p = producto(c.productoId); return p && tieneEan(p, codigo) })
    if (!suyos.length) {
      const p = db.productos.find((x) => tieneEan(x, codigo))
      return p
        ? { ok: false, titulo: 'No está pendiente', detalle: `${p.nombreComercial} no tiene conteo por hacer.` }
        : { ok: false, titulo: 'Código no encontrado', detalle: 'No aparece en el catálogo.' }
    }
    if (suyos.length === 1) contarEscaneado(suyos[0], codigo)
    else setVarios({ ean: codigo, lotes: suyos })
    return { ok: true, titulo: 'Producto encontrado' }
  }

  if (activo) {
    const p = producto(activo.productoId)
    if (p) {
      return (
        <Contar
          key={activo.id}
          p={p}
          c={activo}
          titulo={sec.actual === 'misiones' ? 'Misiones' : `Conteo ${sec.actual}`}
          eanLeido={escaneando ? leido : ''}
          sinCamara={sinEscaner}
          volver={salirDelConteo}
          recontar={() => { setActivo({ ...activo, estado: 'recontar' }); void cargar() }}
          terminado={(tipo, texto) => {
            const resto = de(sec.actual ?? '').filter((c) => c.id !== activo.id)
            if (!resto.length) setEscaneando(false)
            setDatos((d) => d && { ...d, pendientes: d.pendientes.filter((c) => c.id !== activo.id) })
            setActivo(null)
            setResultado({ tipo, texto, siguiente: resto[0] ?? null })
            void cargar()
          }}
        />
      )
    }
  }

  if (resultado) {
    const seguir = () => {
      const sig = resultado.siguiente
      setResultado(null); setLeido('')
      // En la mensual no hay orden: se vuelve al escáner
      if (sec.actual === 'mensual') setEscaneando(!!sig)
      else setActivo(sig)
    }
    return (
      <section role="status" className={`d-listo${resultado.tipo === 'aprobar' ? ' wa' : ''}`}>
        <span className="d-check" aria-hidden="true">{resultado.tipo === 'bien' ? '✓' : '!'}</span>
        <h2>{resultado.tipo === 'bien' ? 'El conteo cuadra' : 'Quedó por aprobar'}</h2>
        <p>{resultado.texto}</p>
        <div>
          {resultado.siguiente && <button type="button" className="d-bt p g" onClick={seguir}>Contar el siguiente</button>}
          <button type="button" className="d-bt g" onClick={salirDelConteo}>Volver a la lista</button>
        </div>
      </section>
    )
  }

  const abierta = sec.actual && TITULOS[sec.actual] ? sec.actual : null
  const mensajes = (
    <>
      {error && (
        <div role="alert" className="msg ba">
          <IcAlerta size={18} /><div style={{ flex: 1 }}>{error}</div>
          <button type="button" className="b g sm" onClick={() => void cargar()}>Reintentar</button>
        </div>
      )}
    </>
  )

  const abrir = (id: string) => { setBuscar(''); setBuscando(false); sec.abrir(id) }

  const fila = (r: (typeof GRUPOS)[number]) => {
    const a = datos?.avance?.[r.id] ?? { hechos: 0, total: 0 }
    const n = de(r.id).length
    const estado = n ? `${lotes(n)} por contar` : a.total && a.hechos >= a.total ? 'Completada' : 'Nada pendiente'
    return <Fila key={r.id} icono={r.id === 'misiones' ? <IcDataMatrix /> : <IcInventario />} titulo={r.titulo} detalle={`${r.plazo} · ${estado}`} fin={<Anillo a={a} />} abrir={() => abrir(r.id)} />
  }
  if (!abierta) {
    const resumen = (g: (typeof GRUPOS)[number]) => {
      const a = datos?.avance?.[g.id]
      const n = de(g.id).length
      if (g.id === 'misiones') return n ? lotes(n) : 'Nada pendiente'
      if (a?.total) return a.hechos >= a.total ? 'Completada' : `${a.hechos} de ${a.total}`
      return n ? `${lotes(n)} por contar` : 'Nada pendiente'
    }
    const opciones = [
      ...GRUPOS.map((g) => ({ id: g.id as string, titulo: g.titulo, detalle: g.id === 'misiones' ? 'Faltantes y productos con pocas cajas' : g.plazo.replace(' · ', ', '), nota: datos ? resumen(g) : '', ficha: g.id === 'misiones' ? 'Misiones' : `Conteo${g.titulo}` })),
      ...(datos?.puedeAprobar ? [
        { id: 'aprobar', titulo: 'Por aprobar', detalle: 'Conteos que no cuadraron', nota: datos.porAprobar ? `${datos.porAprobar} ${datos.porAprobar === 1 ? 'conteo' : 'conteos'}` : '', ficha: 'Aprobar' },
        { id: 'diferencias', titulo: 'Diferencias', detalle: 'Facturación, ingreso o sin explicación', nota: '', ficha: 'Diferencias' },
      ] : []),
      ...(usuario.rol === 'administrador' ? [{ id: 'personas', titulo: 'Quién aprueba', detalle: 'Permisos del equipo', nota: '', ficha: 'QuienAprueba' }] : []),
    ]
    return (
      <div className="portada" style={{ '--sec': '#2B5474', '--sec-suave': '#E4EDF4' } as CSSProperties}>
        {/* En el celular el nombre ya está en la barra de arriba */}
        {movil ? <h1 className="t-barra solo-pc">Conteos</h1> : (
          <div className="portada-cab">
            <Arte de="inventario" />
            <h1 className="t-barra">Conteos</h1>
          </div>
        )}
        {mensajes}
        {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}
        {datos && (
          <nav className="portada-opciones" aria-label="Opciones de Conteos">
            {opciones.map((o) => (
              <button key={o.id} type="button" onClick={() => abrir(o.id)}>
                {movil ? <Objeto3D de={`cto-${o.id}`} /> : <span className="ico"><Dibujo de={o.ficha} /></span>}
                <span className="tx"><strong>{o.titulo}</strong><span>{o.detalle}</span>{o.nota && <em>{o.nota}</em>}</span>
                <span className="ir"><IcChevronDerecha size={18} /></span>
              </button>
            ))}
          </nav>
        )}
      </div>
    )
  }

  if (abierta === 'meta') {
    const primero = (['semanal', 'bisemanal', 'mensual'] as const)
      .flatMap((g) => de(g).map((c) => ({ g, c })))[0]
    return (
      <div className="cto">
        {!movil && <Encabezado titulo={TITULOS.meta}><button type="button" className="d-bt t" onClick={sec.volver}>Todos los conteos</button></Encabezado>}
        {mensajes}
        {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}
        {datos && (
          <>
            {GRUPOS.filter((g) => g.id !== 'misiones').map(fila)}
            <div className="cto-pie">
              <button type="button" className={`b lg ${primero ? 'p' : 'off'}`} disabled={!primero} onClick={() => { abrir(primero.g); if (primero.g === 'mensual') setEscaneando(true); else setActivo(primero.c) }}>
                {primero ? 'Iniciar meta' : 'Estás al día'}
              </button>
            </div>
          </>
        )}
      </div>
    )
  }

  const esGrupo = GRUPOS.some((g) => g.id === abierta)
  const lista = esGrupo ? de(abierta) : []
  const visibles = lista.filter((c) => { const p = producto(c.productoId); return p && coincide(p) })
  const avance = esGrupo ? datos?.avance?.[abierta as Grupo] : undefined
  const tituloVista = esGrupo ? (abierta === 'misiones' ? 'Misiones' : `Conteo ${abierta}`) : TITULOS[abierta]
  const escanear = () => { setLeido(''); setSinEscaner(false); setEscaneando(true) }
  const volverAConteos = () => { setBuscar(''); setBuscando(false); sec.volver() }
  const botonEscanear = lista.length > 0 && (
    <button type="button" className={movil ? 'd-bt p g ancho' : 'd-bt p'} onClick={escanear}><IcEscanear size={20} />Escanear para contar</button>
  )

  return (
    <div className="d-pila">
      {movil ? (
        // La búsqueda es solo una lupa arriba; la casilla aparece al tocarla
        esGrupo && !buscando && <EnBarra><button type="button" aria-label="Buscar en el conteo" onClick={() => setBuscando(true)}><IcBuscar size={22} /></button></EnBarra>
      ) : (
        <Encabezado titulo={tituloVista}>
          {abierta === 'aprobar' && usuario.rol === 'administrador' && <button type="button" className="d-bt" onClick={() => abrir('personas')}>Quién aprueba</button>}
          {esGrupo && !buscando && <button type="button" className="d-bt" onClick={() => setBuscando(true)}><IcBuscar size={20} />Buscar</button>}
          <button type="button" className="d-bt t" onClick={volverAConteos}>Todos los conteos</button>
        </Encabezado>
      )}
      {mensajes}
      {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}

      {esGrupo && buscando && (
        <label className="d-campo">Buscar producto
          <span className="d-fila">
            <input type="search" autoFocus value={buscar} placeholder="Nombre o EAN" onChange={(e) => setBuscar(e.target.value)} style={{ flex: 1 }} />
            <button type="button" className="d-bt" onClick={() => { setBuscar(''); setBuscando(false) }}>Cerrar</button>
          </span>
        </label>
      )}

      {datos && esGrupo && (
        <Tarjeta>
          <div className="d-cto-resumen">
            {avance && <Anillo a={avance} />}
            <div>
              <strong>{avance?.total ? `${avance.hechos} de ${avance.total} contados` : `${lotes(lista.length)} por contar`}</strong>
              <span>Escanea cualquier producto, en el orden que quieras.</span>
            </div>
            {!movil && botonEscanear}
          </div>
        </Tarjeta>
      )}

      {datos && esGrupo && lista.length === 0 && (
        abierta === 'misiones' && !avance?.total
          ? <Tarjeta><p className="d-gris" style={{ margin: 0 }}>No hay misiones por ahora.</p></Tarjeta>
          : <div role="status" className="msg ok"><span><b>Meta completada.</b> No queda nada por contar.</span></div>
      )}

      {visibles.length > 0 && (
        <ul className="d-cto-lista">
          {visibles.map((c) => {
            const p = producto(c.productoId)!
            return (
              <li key={c.id}>
                <Miniatura producto={p} size={movil ? 60 : 72} />
                <span>
                  <strong>{p.nombreComercial}</strong>
                  <small>Lote {c.lote}, EAN …{codigosDe(p).map((e) => e.slice(-6)).join(' · …')}</small>
                  {c.estado === 'recontar' && <span className="d-p wa">Segundo conteo</span>}
                </span>
                <button type="button" className="d-bt" aria-label={`Contar ${p.nombreComercial} lote ${c.lote}`} onClick={() => { setLeido(''); setActivo(c) }}>Contar</button>
              </li>
            )
          })}
        </ul>
      )}

      {movil && botonEscanear && <div className="d-pie">{botonEscanear}</div>}

      {escaneando && !varios && (
        <Suspense fallback={null}>
          <EscanerCamara
            cerrar={() => setEscaneando(false)}
            resumen="Terminar"
            textoManual="Buscar por nombre"
            codigoInicial={leido}
            ingresarCodigo={() => { setEscaneando(false); setBuscando(true) }}
            sinEscanear={() => { setEscaneando(false); setSinEscaner(true) }}
            alLeer={alEscanear}
          />
        </Suspense>
      )}

      {varios && (
        <div className="pt-velo" onClick={() => { setVarios(null); setEscaneando(false) }}>
          <div className="pt-hoja" role="dialog" aria-modal="true" aria-label="Elegir lote" onClick={(e) => e.stopPropagation()}>
            <i className="pt-asa" />
            <p>¿Qué lote vas a contar?</p>
            <small className="cto-lote-de">{producto(varios.lotes[0].productoId)?.nombreComercial}</small>
            {varios.lotes.map((c) => (
              <button key={c.id} type="button" className="cto-lote" onClick={() => contarEscaneado(c, varios.ean)}>
                <b>Lote <span className="mono">{c.lote}</span></b><small>Vence {fecha(c.vence)}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {abierta === 'aprobar' && <Bandeja cambiada={() => void cargar()} />}
      {abierta === 'diferencias' && <Diferencias />}
      {abierta === 'personas' && usuario.rol === 'administrador' && <Personas />}
    </div>
  )
}

/** Un lote: confirmar el producto con su EAN y escribir lo que hay en físico. No muestra lo que dice el sistema. */
function Contar({ p, c, titulo, eanLeido, sinCamara, volver, recontar, terminado }: {
  p: Producto
  c: ConteoPendiente
  /** Si se llegó escaneando, el producto ya está confirmado. */
  titulo: string
  eanLeido: string
  /** Ya se eligió contar sin escanear. */
  sinCamara: boolean
  volver: () => void
  recontar: () => void
  terminado: (tipo: 'bien' | 'aprobar', texto: string) => void
}) {
  // La cámara se abre sola apenas se elige el producto
  const [camara, setCamara] = useState(!eanLeido && !sinCamara)
  const campoEan = useRef<HTMLInputElement>(null)
  const [escrito, setEscrito] = useState('')
  // El servidor pide el código del producto: sin escanear se envía el registrado
  const codigoRegistrado = codigosDe(p)[0] || '0'
  const [omitido, setOmitido] = useState(sinCamara && !eanLeido)
  const [ean, setEan] = useState(eanLeido || (sinCamara ? codigoRegistrado : ''))
  // El segundo conteo empieza de cero: se guarda aparte del primero
  const usuario = useUsuario()
  const [partes, setPartes] = usePartes(`farmacontrol.partes.${usuario.id}.${c.id}.${c.estado}`)
  const [guardando, setGuardando] = useState(false)
  const movil = useMovil()
  const avisar = useAvisos()
  const fallo = useCallback((texto: string) => avisar(texto, { tono: 'mal' }), [avisar])

  const terminaciones = codigosDe(p).map((e) => e.slice(-6)).join(' o ')

  const confirmar = (codigo: string) => {
    if (!tieneEan(p, codigo)) {
      fallo(`Ese código no es de ${p.nombreComercial}. Busca el EAN que termina en ${terminaciones}.`)
      return false
    }
    setEan(codigo); navigator.vibrate?.(30)
    return true
  }

  const guardar = async (total: number) => {
    if (!ean || guardando) return
    setGuardando(true)
    try {
      const { resultado } = await conteos.contar(c.id, total, ean)
      setPartes([])
      if (resultado === 'correcto') terminado('bien', `${p.nombreComercial}, lote ${c.lote}: ${cajas(total)}, igual que en el sistema.`)
      else if (resultado === 'por_aprobar') terminado('aprobar', `${p.nombreComercial} no cuadró en el segundo conteo. Contaste ${cajas(total)} y otra persona lo va a revisar.`)
      else {
        navigator.vibrate?.([60, 60, 60])
        recontar()
      }
    } catch (e) {
      fallo((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  const camaraUi = camara && (
    <Suspense fallback={null}>
      <EscanerCamara
        cerrar={() => setCamara(false)}
        resumen="Cancelar"
        textoManual="Ingreso manual"
        ingresarCodigo={() => { setCamara(false); campoEan.current?.focus() }}
        sinEscanear={() => { setCamara(false); setOmitido(true); setEan(codigoRegistrado) }}
        alLeer={(codigo) => {
          if (!confirmar(codigo)) return { ok: false, titulo: 'No es este producto', detalle: `El EAN debe terminar en ${terminaciones}.` }
          setCamara(false)
          return { ok: true, titulo: 'Producto confirmado' }
        }}
      />
    </Suspense>
  )
  const formEan = (
    <form className="d-pila" onSubmit={(e) => { e.preventDefault(); if (confirmar(escrito)) setEscrito('') }}>
      <label className="d-campo">O escribe el EAN completo<input ref={campoEan} type="text" inputMode="numeric" placeholder={`Termina en ${terminaciones}`} value={escrito} onChange={(e) => setEscrito(soloDigitos(e.target.value))} /></label>
      <button type="submit" className="d-bt ancho" disabled={escrito.length < 8}>Confirmar</button>
    </form>
  )
  const total = partes.reduce((s, x) => s + x.n, 0)

  // Celular: producto y total arriba; debajo, la hoja con lo contado
  if (movil) {
    return createPortal(
      <div className="ct" aria-label="Contar producto">
        <div className="ct-cima">
          <header>
            <button type="button" className="ct-atras" aria-label="Volver a la lista" onClick={volver}><IcChevronDerecha size={22} /></button>
            <span>{c.estado === 'recontar' ? 'Segundo conteo' : titulo}</span>
            {ean && (omitido ? <em className="aviso">Sin escanear</em> : <em className="ok" role="status"><IcChequeo size={14} />Verificado</em>)}
          </header>
          <div className="ct-ficha">
            {p.imagenUrl ? <Miniatura producto={p} size={96} /> : <Objeto3D de="op-conteos" />}
            <h1>{p.nombreComercial}</h1>
            <p>Lote {c.lote} · EAN …{codigosDe(p).map((e) => e.slice(-6)).join(' · …')}</p>
            {api.textoUbicacion(p) && <p><b>{api.textoUbicacion(p)}</b></p>}
          </div>
          {ean && <div className="ct-total" role="status"><strong>{total}</strong><span>{total === 1 ? 'caja' : 'cajas'}<br />{total === 1 ? 'contada' : 'contadas'}</span></div>}
        </div>
        <div className="ct-hoja">
          {c.estado === 'recontar' && <div role="status" className="msg wa"><span><b>El conteo no coincide.</b> Verifica y vuelve a contar.</span></div>}
          {ean ? (
            <ConteoPartes movil partes={partes} cambiar={setPartes} guardando={guardando} finalizar={(n) => void guardar(n)} volver={volver} />
          ) : (
            <>
              <button type="button" className="ct-pri" onClick={() => setCamara(true)}><IcEscanear size={20} />Escanear código para confirmar</button>
              <div className="ct-tarjeta">{formEan}</div>
            </>
          )}
        </div>
        {camaraUi}
      </div>,
      document.body,
    )
  }

  return (
    <div className="d-pila d-cto-contar">
      {!movil && <Encabezado titulo={c.estado === 'recontar' ? 'Segundo conteo' : 'Contar'}><button type="button" className="d-bt t" onClick={volver}>Volver a la lista</button></Encabezado>}
      <Tarjeta><Ficha p={p} c={c} />{ean && (omitido
        ? <span className="d-p wa" role="status">Sin escanear</span>
        : <span className="d-p ok" role="status"><IcChequeo size={14} />Verificado</span>)}</Tarjeta>
      {c.estado === 'recontar' && <div role="status" className="msg wa"><span><b>El conteo no coincide.</b> Verifica y vuelve a contar.</span></div>}

      {!ean ? (
        <>
          <button type="button" className="d-bt p g ancho" onClick={() => setCamara(true)}><IcEscanear size={20} />Escanear código para confirmar</button>
          <Tarjeta>{formEan}</Tarjeta>
          <button type="button" className="d-bt t ancho" onClick={volver}>Cancelar</button>
        </>
      ) : (
        <ConteoPartes partes={partes} cambiar={setPartes} guardando={guardando} finalizar={(total) => void guardar(total)} volver={volver} />
      )}

      {camaraUi}
    </div>
  )
}

const CAUSAS: { id: Causa; titulo: string; detalle: string }[] = [
  { id: 'facturacion', titulo: 'Error de facturación', detalle: 'No se facturó o se facturó mal' },
  { id: 'ingreso', titulo: 'Error de ingreso', detalle: 'La mercancía se recibió o registró mal' },
  { id: 'sin_explicacion', titulo: 'Sin explicación', detalle: 'Se revisó y no aparece' },
]
const conSigno = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`
const NOMBRE_MOV: Record<string, string> = { entrada: 'Entrada', salida: 'Venta', ajuste: 'Ajuste', devolucion: 'Devolución' }

/** Un conteo que no cuadró: se revisan los movimientos, se dice qué pasó y se aprueba. */
function Aprobacion({ f, ocupado, resolver }: {
  f: PorAprobar
  ocupado: string | null
  resolver: (id: string, accion: 'aprobar' | 'recontar', causa?: Causa, nota?: string) => Promise<boolean>
}) {
  const db = api.useDb()
  const [causa, setCausa] = useState<Causa | null>(null)
  const [nota, setNota] = useState('')
  const p = db.productos.find((x) => x.id === f.productoId)
  const dif = f.segundo !== null && f.sistema !== null ? f.segundo - f.sistema : 0
  const movimientos = f.movimientos ?? []
  const despues = movimientos.filter((m) => m.despues).length

  return (
    <Tarjeta className="d-aprobar-detalle">
      <div className="d-cto-ficha">
        <Miniatura producto={p} size={84} />
        <div>
          <strong>{p?.nombreComercial}</strong>
          <span>Lote {f.lote}</span>
          <span>Contó {(f.contadoPor && api.usuario(f.contadoPor)?.nombre) || '—'}{f.contadoEn ? `, ${fechaHora(f.contadoEn)}` : ''}</span>
        </div>
      </div>
      {f.propio ? (
        <p className="d-gris" style={{ margin: 0 }}>Tú hiciste este conteo: lo debe revisar otra persona.</p>
      ) : (
        <>
          <div className="d-cifras3">
            <div><span>{f.mio ? 'Contaste' : 'Contó'}</span><strong>{f.segundo ?? 0}</strong></div>
            <div><span>El sistema dice</span><strong>{f.sistema ?? 0}</strong></div>
            <div className="dif"><span>Diferencia</span><strong>{conSigno(dif)}</strong></div>
          </div>
          {f.primero !== null && f.primero !== f.segundo && <span className="d-gris">Primer conteo: {cajas(f.primero)}.</span>}
          {f.cruzados?.map((c) => (
            <div key={c.lote} className="msg wa"><span>Al lote {c.lote} del mismo producto le {c.diferencia > 0 ? 'sobran' : 'faltan'} {cajas(Math.abs(c.diferencia))}. Puede que se haya vendido el lote equivocado.</span></div>
          ))}
          {despues > 0 && <div className="msg wa"><span>Hubo movimientos después del conteo. Si con ellos ya corregiste la diferencia, no apruebes: pide contar de nuevo.</span></div>}
          <div>
            <strong className="d-sub">{f.ultimoCorrecto ? 'Desde el último conteo correcto' : 'Movimientos de los últimos 90 días'}</strong>
            {f.ultimoCorrecto && <span className="d-gris">{fechaHora(f.ultimoCorrecto)}</span>}
            {movimientos.length === 0 ? <p className="d-gris">No hay entradas ni ventas en este periodo.</p> : (
              <ul className="d-movs">
                {movimientos.map((m) => (
                  <li key={m.id}>
                    <strong>{conSigno(m.cantidad)}</strong>
                    <span>{NOMBRE_MOV[m.tipo] ?? m.tipo}{m.tipo === 'ajuste' ? `, ${m.motivo ?? ''}` : m.documento ? `, ${m.documento}` : m.tipo === 'entrada' ? ', sin remisión' : ''}{m.despues ? ' (después del conteo)' : ''}</span>
                    <small>{fechaHora(m.fecha)}{m.usuario ? `, ${m.usuario}` : ''}</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <strong className="d-sub">Motivo del ajuste</strong>
          <div className="d-elegir">
            {CAUSAS.map((c) => (
              <button key={c.id} type="button" aria-pressed={causa === c.id} onClick={() => setCausa(c.id)}>
                <span><strong>{c.titulo}</strong><small>{c.detalle}</small></span>
              </button>
            ))}
          </div>
          <label className="d-campo">Factura o dato que lo explica (opcional)<input type="text" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
          <DeslizarConfirmar
            texto={causa ? 'Desliza para aprobar y ajustar' : 'Elige el motivo del ajuste'}
            hecho="Ajuste aprobado"
            apagado={!causa || (!!ocupado && ocupado !== f.id)}
            alConfirmar={() => resolver(f.id, 'aprobar', causa!, nota)}
          />
          <button type="button" className="d-bt t ancho" disabled={!!ocupado} onClick={() => void resolver(f.id, 'recontar')}>Fue un error al digitar: contar de nuevo</button>
        </>
      )}
    </Tarjeta>
  )
}

function Bandeja({ cambiada }: { cambiada: () => void }) {
  const [filas, setFilas] = useState<PorAprobar[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const db = api.useDb()
  const elegida = filas?.find((f) => f.id === sel) ?? filas?.[0]

  const cargar = useCallback(() => conteos.bandeja().then(setFilas).catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  const resolver = async (id: string, accion: 'aprobar' | 'recontar', causa?: Causa, nota?: string) => {
    setOcupado(id); setError(null)
    const refrescar = async () => {
      // Se deja ver «Ajuste aprobado» antes de que la tarjeta salga de la bandeja
      if (accion === 'aprobar') { await new Promise((ok) => setTimeout(ok, 1100)); await api.recargar() }
      await cargar()
      cambiada()
      setOcupado(null)
    }
    try {
      await conteos.resolver(id, accion, causa, nota)
    } catch (e) {
      setError((e as ApiError).message)
      await cargar()
      cambiada()
      setOcupado(null)
      return false
    }
    void refrescar().catch((e: ApiError) => { setError(e.message); setOcupado(null) })
    return true
  }

  return (
    <>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {!filas && !error && <FilasEsqueleto filas={2} etiqueta="Cargando aprobaciones" />}
      {filas?.length === 0 && (
        <Tarjeta>
          <div className="d-vacio-centro"><strong>No hay conteos por aprobar</strong><span>Nadie aprueba sus propios conteos.</span></div>
        </Tarjeta>
      )}
      {filas && elegida && (
        <div className="d-aprobar">
          <div className="d-cola">
            {filas.map((f) => {
              const p = db.productos.find((x) => x.id === f.productoId)
              const dif = f.segundo !== null && f.sistema !== null ? f.segundo - f.sistema : 0
              return (
                <button key={f.id} type="button" aria-pressed={f.id === elegida.id} onClick={() => setSel(f.id)}>
                  <Miniatura producto={p} size={56} />
                  <span><strong>{p?.nombreComercial}</strong><small>Lote {f.lote}{f.contadoEn ? `, ${fechaHora(f.contadoEn)}` : ''}</small></span>
                  {!f.propio && dif !== 0 && <span className="d-p wa">{conSigno(dif)}</span>}
                </button>
              )
            })}
          </div>
          <Aprobacion key={elegida.id} f={elegida} ocupado={ocupado} resolver={resolver} />
        </div>
      )}
    </>
  )
}

function Diferencias() {
  const [filas, setFilas] = useState<Diferencia[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { conteos.diferencias().then(setFilas).catch((e: ApiError) => setError(e.message)) }, [])

  const db = api.useDb()

  return (
    <>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {!filas && !error && <FilasEsqueleto filas={3} etiqueta="Cargando diferencias" />}
      {filas && (
        <>
          <div className="d-cifras3 sueltas">
            {CAUSAS.map((c) => (
              <div key={c.id}><strong>{filas.filter((d) => d.causa === c.id).length}</strong><span>{c.id === 'facturacion' ? 'Facturación' : c.id === 'ingreso' ? 'Ingreso' : c.titulo}</span></div>
            ))}
          </div>
          <Tarjeta titulo="Aprobadas en los últimos 90 días">
            {filas.length === 0 ? <p className="d-gris" style={{ margin: 0 }}>Todavía no hay diferencias aprobadas.</p> : (
              <ul className="d-devueltos">
                {filas.map((d) => (
                  <li key={d.id}>
                    <Miniatura producto={db.productos.find((p) => p.nombreComercial === d.producto)} size={60} />
                    <span>
                      <strong>{d.producto}</strong>
                      <small>{CAUSAS.find((c) => c.id === d.causa)?.titulo}, {fechaHora(d.fecha)}. Lote {d.lote}{d.aprobo ? `, aprobó ${d.aprobo}` : ''}</small>
                      {d.nota?.includes(' · ') && <small>{d.nota.slice(d.nota.indexOf(' · ') + 3)}</small>}
                    </span>
                    <strong>{conSigno(d.cantidad)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </>
      )}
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
    <Tarjeta className="d-860">
      <p style={{ margin: 0 }}>El administrador siempre puede aprobar. Marca a quién más le permites hacerlo.</p>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {asignados && personas.length === 0 && <p className="d-gris" style={{ margin: 0 }}>No hay más personas activas.</p>}
      {asignados && (
        <ul className="d-personas">
          {personas.map((u) => (
            <li key={u.id}>
              <span><strong>{u.nombre}</strong><small>{u.rol === 'regente' ? 'Regente' : 'Auxiliar'}</small></span>
              <button type="button" role="switch" aria-checked={asignados.includes(u.id)} aria-label={`Puede aprobar ${u.nombre}`} className="d-sw" onClick={() => void cambiar(u.id, !asignados.includes(u.id))}><span /></button>
            </li>
          ))}
        </ul>
      )}
      <span className="d-gris">Nadie aprueba sus propios conteos.</span>
    </Tarjeta>
  )
}
