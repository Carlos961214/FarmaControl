import { Arte, Ficha as Dibujo } from '../components/Arte'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import * as api from '../api/store'
import { codigosDe, tieneEan } from '../api/store'
import * as conteos from '../api/conteos'
import type { Avance, Causa, ConteoPendiente, Diferencia, Grupo, PorAprobar, ResumenConteos } from '../api/conteos'
import type { ApiError, Producto } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import FotoProducto from '../components/FotoProducto'
import { useAvisos } from '../components/Avisos'
import { precalentarLector } from '../utils/lectorRapido'
import ConteoPartes, { usePartes } from '../components/ConteoPartes'
import DeslizarConfirmar from '../components/DeslizarConfirmar'
import TarjetaDeslizar from '../components/TarjetaDeslizar'
import { FilasEsqueleto } from '../components/Esqueleto'
import { CabeceraSeccion, useSeccion } from '../components/Secciones'
import { Tag, Tile, Vacio } from '../components/ui'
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
        {p.imagenUrl ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} size={88} /> : <Tile texto={p.nombreComercial} />}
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
  const avisar = useAvisos()
  const [activo, setActivo] = useState<ConteoPendiente | null>(null)
  const [buscar, setBuscar] = useState('')
  const [buscando, setBuscando] = useState(false)
  // Meta mensual: se escanea cualquier caja, en el orden que se quiera
  const [escaneando, setEscaneando] = useState(false)
  const [varios, setVarios] = useState<{ ean: string; lotes: ConteoPendiente[] } | null>(null)
  const [leido, setLeido] = useState('')

  const cargar = useCallback(() => conteos.listar()
    .then((d) => { setDatos(d); setError(null) })
    .catch((e: ApiError) => setError(e.message)), [])
  useEffect(() => { void cargar() }, [cargar])

  const salirDelConteo = () => { setActivo(null); setEscaneando(false); setLeido('') }
  useAtras(!!activo, salirDelConteo)
  useAtras(escaneando && !activo && !varios, () => setEscaneando(false))
  useAtras(!!varios, () => { setVarios(null); setEscaneando(false) })

  const producto = (id: string) => db.productos.find((p) => p.id === id)
  const de = (g: string) => delGrupo(datos?.pendientes ?? [], g)
  const q = buscar.trim().toLowerCase()
  const coincide = (p: Producto) => !q || p.nombreComercial.toLowerCase().includes(q) || codigosDe(p).some((e) => e.includes(q))

  const contarEscaneado = (c: ConteoPendiente, ean: string) => { setVarios(null); setLeido(ean); setActivo(c) }
  const alEscanear = (codigo: string) => {
    const suyos = de('mensual').filter((c) => { const p = producto(c.productoId); return p && tieneEan(p, codigo) })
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
          eanLeido={escaneando ? leido : ''}
          volver={salirDelConteo}
          recontar={() => { setActivo({ ...activo, estado: 'recontar' }); void cargar() }}
          terminado={(texto) => {
            // Se pasa solo al siguiente; en la mensual no hay orden: se vuelve al escáner o a la lista
            const resto = de(sec.actual ?? '').filter((c) => c.id !== activo.id)
            const siguiente = sec.actual === 'mensual' ? null : resto[0] ?? null
            if (!resto.length) setEscaneando(false)
            avisar(texto, { tono: texto.startsWith('Correcto') ? 'ok' : 'info', duracion: 5000 })
            setDatos((d) => d && { ...d, pendientes: d.pendientes.filter((c) => c.id !== activo.id) })
            setActivo(siguiente)
            void cargar()
          }}
        />
      )
    }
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
    const estado = n ? lotes(n) : a.total && a.hechos >= a.total ? 'Completada' : 'Nada pendiente'
    return <Fila key={r.id} icono={r.id === 'misiones' ? <IcDataMatrix /> : <IcInventario />} titulo={r.titulo} detalle={`${r.plazo} · ${estado}`} fin={<Anillo a={a} />} abrir={() => abrir(r.id)} />
  }
  if (!abierta) {
    const resumen = (g: (typeof GRUPOS)[number]) => {
      const a = datos?.avance?.[g.id]
      const n = de(g.id).length
      if (n) return lotes(n)
      return a?.total && a.hechos >= a.total ? 'Completada' : 'Nada pendiente'
    }
    const opciones = [
      ...GRUPOS.map((g) => ({ id: g.id as string, titulo: g.id === 'misiones' ? g.titulo : `Conteo ${g.titulo.toLowerCase()}`, detalle: g.plazo, nota: datos ? resumen(g) : '', ficha: g.id === 'misiones' ? 'Misiones' : `Conteo${g.titulo}` })),
      ...(datos?.puedeAprobar ? [
        { id: 'aprobar', titulo: 'Por aprobar', detalle: 'Conteos que no cuadraron', nota: datos.porAprobar ? `${datos.porAprobar} por revisar` : '', ficha: 'Aprobar' },
        { id: 'diferencias', titulo: 'Diferencias', detalle: 'Facturación, ingreso o sin explicación', nota: '', ficha: 'Diferencias' },
      ] : []),
      ...(usuario.rol === 'administrador' ? [{ id: 'personas', titulo: 'Quién aprueba', detalle: 'Permisos del equipo', nota: '', ficha: 'QuienAprueba' }] : []),
    ]
    return (
      <div className="portada" style={{ '--sec': '#2B5474', '--sec-suave': '#E4EDF4' } as CSSProperties}>
        <div className="portada-cab">
          <Arte de="inventario" />
          <h1 className="t-barra">Conteos</h1>
        </div>
        {mensajes}
        {!datos && !error && <FilasEsqueleto filas={3} etiqueta="Cargando conteos" />}
        {datos && (
          <nav className="portada-opciones" aria-label="Opciones de Conteos">
            {opciones.map((o) => (
              <button key={o.id} type="button" onClick={() => abrir(o.id)}>
                <span className="ico"><Dibujo de={o.ficha} /></span>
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
        <CabeceraSeccion titulo={TITULOS.meta} volver={sec.volver} />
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

  return (
    <div className="cto">
      <CabeceraSeccion titulo={TITULOS[abierta]} volver={() => { setBuscar(''); setBuscando(false); sec.volver() }}>
        {/* La búsqueda es solo una lupa; la casilla aparece al tocarla */}
        {esGrupo && (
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

      {datos && esGrupo && lista.length === 0 && <Vacio>{abierta === 'misiones' ? 'No hay misiones por ahora.' : 'Meta completada: no queda nada por contar.'}</Vacio>}
      {visibles.length > 0 && <p className="cto-guia">{abierta === 'mensual' ? 'Escanea cualquier producto, en el orden que quieras, o deslízalo para contarlo.' : 'Desliza el producto de derecha a izquierda para contarlo.'}</p>}
      {visibles.map((c) => {
        const p = producto(c.productoId)!
        return (
          <TarjetaDeslizar key={c.id} etiqueta={`Contar ${p.nombreComercial} lote ${c.lote}`} elegir={() => setActivo(c)}>
            <Ficha p={p} c={c} />
          </TarjetaDeslizar>
        )
      })}

      {visibles.length > 0 && (
        <div className="cto-pie">
          {abierta === 'mensual'
            ? <button type="button" className="b p lg" onClick={() => { setLeido(''); setEscaneando(true) }}><IcEscanear size={20} />Iniciar conteo</button>
            : <button type="button" className="b p lg" onClick={() => setActivo(visibles[0])}>Iniciar conteo</button>}
        </div>
      )}

      {escaneando && !varios && (
        <Suspense fallback={null}>
          <EscanerCamara
            cerrar={() => setEscaneando(false)}
            resumen="Terminar"
            textoManual="Buscar por nombre"
            codigoInicial={leido}
            ingresarCodigo={() => { setEscaneando(false); setBuscando(true) }}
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
function Contar({ p, c, eanLeido, volver, recontar, terminado }: {
  p: Producto
  c: ConteoPendiente
  /** Si se llegó escaneando, el producto ya está confirmado. */
  eanLeido: string
  volver: () => void
  recontar: () => void
  terminado: (texto: string) => void
}) {
  // La cámara se abre sola apenas se elige el producto
  const [camara, setCamara] = useState(!eanLeido)
  const campoEan = useRef<HTMLInputElement>(null)
  const [escrito, setEscrito] = useState('')
  const [ean, setEan] = useState(eanLeido)
  // El segundo conteo empieza de cero: se guarda aparte del primero
  const usuario = useUsuario()
  const [partes, setPartes] = usePartes(`farmacontrol.partes.${usuario.id}.${c.id}.${c.estado}`)
  const [guardando, setGuardando] = useState(false)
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
      if (resultado === 'correcto') terminado(`Correcto: ${p.nombreComercial} lote ${c.lote}.`)
      else if (resultado === 'por_aprobar') terminado(`${p.nombreComercial} lote ${c.lote} no cuadró en el segundo conteo y quedó enviado a aprobación.`)
      else {
        fallo('El conteo no coincide. Verifica y vuelve a contar.')
        navigator.vibrate?.([60, 60, 60])
        recontar()
      }
    } catch (e) {
      fallo((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="cto pt-contar">
      <CabeceraSeccion titulo={c.estado === 'recontar' ? 'Segundo conteo' : 'Contar'} volver={volver}>
        {ean && <span className="pt-verificado" role="status"><IcChequeo size={14} />Verificado</span>}
      </CabeceraSeccion>
      <div className="ent-tarjeta"><Ficha p={p} c={c} conLote /></div>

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
            <button type="button" className="b p lg" onClick={() => setCamara(true)}><IcEscanear size={20} />Escanear código para confirmar</button>
          </div>
        </>
      ) : (
        <ConteoPartes partes={partes} cambiar={setPartes} guardando={guardando} finalizar={(total) => void guardar(total)} />
      )}

      {camara && (
        <Suspense fallback={null}>
          <EscanerCamara
            cerrar={volver}
            resumen="Cancelar"
            textoManual="Ingreso manual"
            ingresarCodigo={() => { setCamara(false); campoEan.current?.focus() }}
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
  const [abierto, setAbierto] = useState(false)
  const [ver, setVer] = useState(false)
  const [causa, setCausa] = useState<Causa | null>(null)
  const [nota, setNota] = useState('')
  const p = db.productos.find((x) => x.id === f.productoId)
  const dif = f.segundo !== null && f.sistema !== null ? f.segundo - f.sistema : 0
  const movimientos = f.movimientos ?? []
  const despues = movimientos.filter((m) => m.despues).length

  return (
    <article className="ent-tarjeta">
      <button type="button" className="cto-abrir" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <div className="cto-ficha">
          {p && <Foto p={p} size={56} />}
          <div>
            <b>{p?.nombreComercial}</b>
            <small>Lote <span className="mono">{f.lote}</span></small>
            <small>Contó {(f.contadoPor && api.usuario(f.contadoPor)?.nombre) || '—'}{f.contadoEn ? ` · ${fechaHora(f.contadoEn)}` : ''}</small>
            {!f.propio && dif !== 0 && <Tag tono="ba">{dif < 0 ? 'Faltan' : 'Sobran'} {cajas(Math.abs(dif))}</Tag>}
          </div>
        </div>
        <span className={`cto-flecha${abierto ? ' on' : ''}`} aria-hidden="true"><IcChevronDerecha size={20} /></span>
      </button>
      {!abierto ? null : f.propio ? (
        <p className="mu">Tú hiciste este conteo: lo debe revisar otra persona.</p>
      ) : (
        <>
          <div className="ent-resumen">
            <div><span>{f.mio ? 'Contaste' : 'Contó'}</span><b>{cajas(f.segundo ?? 0)}</b></div>
            {f.primero !== null && f.primero !== f.segundo && <div><span>Primer conteo</span><b>{cajas(f.primero)}</b></div>}
            <div><span>El sistema dice</span><b>{cajas(f.sistema ?? 0)}</b></div>
            <div><span>{dif < 0 ? 'Faltan' : dif > 0 ? 'Sobran' : 'Diferencia'}</span><b>{cajas(Math.abs(dif))}</b></div>
          </div>
          <p className="mu">{f.ultimoCorrecto ? <>Último conteo correcto: <b>{fechaHora(f.ultimoCorrecto)}</b></> : 'Este lote nunca ha cuadrado: se muestran los últimos 90 días.'}</p>
          {f.cruzados?.map((c) => (
            <div key={c.lote} className="cto-aviso">Al lote <span className="mono">{c.lote}</span> del mismo producto le {c.diferencia > 0 ? 'sobran' : 'faltan'} {cajas(Math.abs(c.diferencia))}. Puede que se haya vendido el lote equivocado.</div>
          ))}
          {despues > 0 && <div className="cto-aviso">Hubo movimientos después del conteo. Si con ellos ya corregiste la diferencia, no apruebes: pide contar de nuevo.</div>}
          <button type="button" className="cto-ver" aria-expanded={ver} onClick={() => setVer(!ver)}>
            Ver movimientos del lote ({movimientos.length})<span aria-hidden="true">{ver ? '▲' : '▼'}</span>
          </button>
          {ver && (
            movimientos.length === 0 ? <p className="mu">No hay entradas ni ventas en este periodo.</p> : (
              <ul className="cto-movs">
                {movimientos.map((m) => (
                  <li key={m.id} className={m.despues ? 'despues' : ''}>
                    <em className={m.cantidad < 0 ? 'sale' : 'entra'}>{conSigno(m.cantidad)}</em>
                    <div>
                      <b>{NOMBRE_MOV[m.tipo] ?? m.tipo}{m.tipo === 'ajuste' ? ` · ${m.motivo ?? ''}` : m.documento ? ` · ${m.documento}` : m.tipo === 'entrada' ? ' · sin remisión' : ''}</b>
                      <small>{fechaHora(m.fecha)}{m.usuario ? ` · ${m.usuario}` : ''}{m.despues ? ' · después del conteo' : ''}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}
          <fieldset className="cto-causas">
            <legend>Motivo del ajuste</legend>
            {CAUSAS.map((c) => (
              <label key={c.id}>
                <input type="radio" name={`causa-${f.id}`} checked={causa === c.id} onChange={() => setCausa(c.id)} />
                <span><b>{c.titulo}</b><small>{c.detalle}</small></span>
              </label>
            ))}
          </fieldset>
          {causa && <input type="text" className="cto-nota" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} aria-label="Factura o dato que lo explica (opcional)" placeholder="Factura o dato que lo explica (opcional)" />}
          <DeslizarConfirmar
            texto={causa ? 'Desliza para aprobar y ajustar' : 'Elige el motivo del ajuste'}
            hecho="Ajuste aprobado"
            apagado={!causa || (!!ocupado && ocupado !== f.id)}
            alConfirmar={() => resolver(f.id, 'aprobar', causa!, nota)}
          />
          <button type="button" className="b g lg cto-quitar" disabled={!!ocupado} onClick={() => void resolver(f.id, 'recontar')}>Fue un error al digitar: quitar y contar de nuevo</button>
        </>
      )}
    </article>
  )
}

function Bandeja({ cambiada }: { cambiada: () => void }) {
  const [filas, setFilas] = useState<PorAprobar[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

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
      {filas?.length === 0 && <Vacio>No hay conteos por aprobar.</Vacio>}
      {filas?.map((f) => <Aprobacion key={f.id} f={f} ocupado={ocupado} resolver={resolver} />)}
    </>
  )
}

function Diferencias() {
  const [filas, setFilas] = useState<Diferencia[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { conteos.diferencias().then(setFilas).catch((e: ApiError) => setError(e.message)) }, [])

  return (
    <>
      {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      {!filas && !error && <FilasEsqueleto filas={3} etiqueta="Cargando diferencias" />}
      {filas && (
        <article className="ent-tarjeta">
          <p className="mu">Aprobadas en los últimos 90 días.</p>
          <div className="cto-totales">
            {CAUSAS.map((c) => (
              <div key={c.id}><b>{filas.filter((d) => d.causa === c.id).length}</b><small>{c.titulo.replace('Error de ', '')}</small></div>
            ))}
          </div>
          {filas.length === 0 ? <Vacio>Todavía no hay diferencias aprobadas.</Vacio> : (
            <ul className="cto-movs">
              {filas.map((d) => (
                <li key={d.id}>
                  <em className={d.cantidad < 0 ? 'sale' : 'entra'}>{conSigno(d.cantidad)}</em>
                  <div>
                    <b>{d.producto} · <span className="mono">{d.lote}</span></b>
                    <small>{CAUSAS.find((c) => c.id === d.causa)?.titulo} · {fechaHora(d.fecha)}{d.aprobo ? ` · aprobó ${d.aprobo}` : ''}</small>
                    {d.nota?.includes(' · ') && <small>{d.nota.slice(d.nota.indexOf(' · ') + 3)}</small>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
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
