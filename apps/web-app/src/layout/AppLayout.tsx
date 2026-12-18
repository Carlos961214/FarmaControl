import { Activity, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BarraEntrada, BarraInicio, BarraInventario, BarraMas, BarraVender } from '../components/iconosBarra'
import LimiteErrores from '../components/LimiteErrores'
import { JalarSincronizar } from '../components/Gestos'
import { recordarUso } from '../utils/busqueda'
import { Link as RouterLink, Outlet, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { Dialog, InputBase, List, ListItemButton, ListItemText, Menu, MenuItem, useMediaQuery, useTheme } from '@mui/material'
import { etiquetaGrupo, grupos, iconoGrupo, itemsBarra, itemsNav, type GrupoId } from './nav'
import { nombreRol, useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { Avatar, Marca, Tile } from '../components/ui'
import EstadoConexion from '../components/EstadoConexion'
import GuiaInicial from '../components/GuiaInicial'
import { guiaVista } from '../components/guiaEstado'
import { IcBuscar, IcCampana, IcCerrar, IcChevronAbajo, IcChevronIzquierda, IcPanel, IcSalir } from '../components/iconos'
import { diasRestantes, haceCuanto } from '../utils/formato'
import { fijarTema, useOscuro } from '../utils/tema'
import { fijarHaptica, hapticaActiva, hapticaDisponible } from '../utils/haptica'
import type { Notificacion } from '../api/types'
import { useAtras } from '../utils/atras'

const colorAviso: Record<Notificacion['tipo'], string> = {
  sin_separar: '#C98A12',
  cuarentena: '#C98A12',
  devolucion_pendiente: '#C98A12',
  sin_stock: '#B3261E',
  vencido: '#B3261E',
  stock_bajo: '#2C6DB0',
  faltante: '#2C6DB0',
  vence_pronto: '#A3A6A3',
  ambiente_fuera_rango: '#B3261E',
}

export default function AppLayout() {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMediaQuery(useTheme().breakpoints.down('md'))
  const items = itemsNav.filter((i) => i.roles.includes(usuario.rol))
  const loc = useLocation()
  const actual = items.find((i) => loc.pathname.startsWith(i.ruta))
  const [buscar, setBuscar] = useState(false)
  const [guia, setGuia] = useState(() => !guiaVista(usuario.id))

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setBuscar(true)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const contadores = {
    cuarentena: db.lotes.filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0).length,
    faltantes: db.faltantes.filter((f) => f.estado === 'abierto').length,
  }

  return (
    <div className="app">
      {!movil && <Riel items={items} contadores={contadores} />}
      <div className="main">
        <header className="top">
          {movil && <Marca size={30} />}
          <div className="crumb">
            {!movil && (
              <>
                <span>{db.configuracion.nombreDrogueria}</span>
                <i>/</i>
                {actual && actual.grupo !== 'inicio' && <><span>{etiquetaGrupo(actual.grupo)}</span><i>/</i></>}
              </>
            )}
            <b>{actual?.etiqueta ?? 'FarmaControl'}</b>
          </div>
          {movil ? (
            <button type="button" className="ib" aria-label="Buscar" onClick={() => setBuscar(true)}><IcBuscar size={18} /></button>
          ) : (
            <button type="button" className="sch" onClick={() => setBuscar(true)}>
              <IcBuscar size={16} />
              <span>Buscar producto, principio o lote</span>
              <kbd>Ctrl K</kbd>
            </button>
          )}
          <Campana />
          <Usuario movil={movil} abrirGuia={() => setGuia(true)} />
        </header>
        <main>
          <EstadoConexion />
          <Paginas />
        </main>
      </div>
      {movil && <JalarSincronizar />}
      {movil && <BarraInferior />}
      <Buscador abierto={buscar} cerrar={() => setBuscar(false)} movil={movil} />
      <GuiaInicial abierta={guia} uid={usuario.id} cerrar={() => setGuia(false)} />
    </div>
  )
}

/** Pantallas que se quedan abiertas (ocultas) al salir de ellas: volver es instantáneo y conservan lo que estabas haciendo. */
const SE_CONSERVAN = new Set(['/inicio', '/inventario', '/historial', '/cuarentena', '/ajustes', '/catalogo', '/ambiente', '/reportes', '/control-especial', '/usuarios', '/stickers', '/entrada'])
const MAX_ABIERTAS = 6

function Paginas() {
  const loc = useLocation()
  const salida = useOutlet()
  const ruta = loc.pathname.replace(/\/+$/, '') || '/'
  const conservar = SE_CONSERVAN.has(ruta)
  // Más reciente al final; si hay demasiadas, se descarta la más antigua
  const [abiertas] = useState(() => new Map<string, ReactNode>())
  const posiciones = useRef(new Map<string, number>())
  const actual = useRef(ruta)

  if (conservar) {
    abiertas.delete(ruta)
    abiertas.set(ruta, salida)
    while (abiertas.size > MAX_ABIERTAS) abiertas.delete(abiertas.keys().next().value as string)
  }

  // Cada pantalla recuerda hasta dónde habías bajado
  useEffect(() => {
    const guardar = () => posiciones.current.set(actual.current, window.scrollY)
    window.addEventListener('scroll', guardar, { passive: true })
    return () => window.removeEventListener('scroll', guardar)
  }, [])
  useLayoutEffect(() => {
    actual.current = ruta
    window.scrollTo(0, conservar ? (posiciones.current.get(ruta) ?? 0) : 0)
  }, [ruta, conservar])

  return (
    <>
      {[...abiertas.entries()].map(([k, el]) => (
        <Activity key={k} mode={conservar && k === ruta ? 'visible' : 'hidden'}>
          <div className="pagina-anim"><LimiteErrores clave={k}>{el}</LimiteErrores></div>
        </Activity>
      ))}
      {!conservar && <div key={ruta} className="pagina-anim"><LimiteErrores clave={ruta}><Outlet /></LimiteErrores></div>}
    </>
  )
}

const CLAVE_MENU = 'fc.menu'

function Riel({ items, contadores }: { items: typeof itemsNav; contadores: Record<'cuarentena' | 'faltantes', number> }) {
  const loc = useLocation()
  const db = api.useDb()
  const activo = items.find((i) => loc.pathname.startsWith(i.ruta))?.grupo
  const [abiertos, setAbiertos] = useState<Partial<Record<GrupoId, boolean>>>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_MENU) ?? '{}')
    } catch {
      return {}
    }
  })
  const estaAbierto = (g: GrupoId) => g === 'inicio' || abiertos[g] === true || g === activo
  const alternar = (g: GrupoId) => {
    const sig = { ...abiertos, [g]: !estaAbierto(g) }
    setAbiertos(sig)
    try {
      localStorage.setItem(CLAVE_MENU, JSON.stringify(sig))
    } catch {
      /* sin almacenamiento: el menú funciona igual */
    }
  }

  return (
    <div className="rail">
      <nav aria-label="Menú principal">
        <div className="in">
          <div className="lg">
            <Marca />
            <div className="lb">
              <b>FarmaControl</b>
              <small>{db.configuracion.nombreDrogueria}</small>
            </div>
          </div>
          {grupos.map((g) => {
            const del = items.filter((i) => i.grupo === g.id)
            if (del.length === 0) return null
            const abierto = estaAbierto(g.id)
            const pendientes = del.reduce((n, i) => n + (i.contador ? contadores[i.contador] : 0), 0)
            const enlaces = del.map((it) => {
              const on = loc.pathname.startsWith(it.ruta)
              const n = it.contador ? contadores[it.contador] : 0
              const clases = [on ? 'on' : '', it.proximamente ? 'ds' : ''].filter(Boolean).join(' ')
              return (
                <RouterLink key={it.ruta} to={it.ruta} title={it.etiqueta} className={clases} aria-current={on ? 'page' : undefined}>
                  {it.icono}
                  <span className="lb">{it.etiqueta}</span>
                  {it.proximamente && <span className="soon">Próximamente</span>}
                  {n > 0 && <><span className="pip" /><span className="ct">{n}</span></>}
                </RouterLink>
              )
            })
            if (g.id === 'inicio') return <div key={g.id}>{enlaces}</div>
            return (
              <div key={g.id} className="gr">
                <button
                  type="button"
                  className="gh"
                  aria-expanded={abierto}
                  aria-controls={`gr-${g.id}`}
                  title={g.etiqueta}
                  onClick={() => alternar(g.id)}
                >
                  <span className="gi" aria-hidden="true">{g.icono}</span>
                  <span className="lb gt">{g.etiqueta}</span>
                  {!abierto && pendientes > 0 && <span className="gp" aria-label={`${pendientes} pendientes`} />}
                  <span className="lb chev" aria-hidden="true"><IcChevronAbajo size={14} /></span>
                </button>
                <div id={`gr-${g.id}`} className={abierto ? 'gb open' : 'gb'}>
                  <div inert={!abierto}>{enlaces}</div>
                </div>
              </div>
            )
          })}
          <div className="sp" />
          <hr />
          <div className="it" title="Control del menú">
            <IcPanel />
            <span className="lb">Se expande al pasar el cursor</span>
          </div>
        </div>
      </nav>
    </div>
  )
}

function Campana() {
  const usuario = useUsuario()
  const db = api.useDb()
  const nav = useNavigate()
  const caja = useRef<HTMLDetailsElement>(null)
  const [pestana, setPestana] = useState<'avisos' | 'vencer'>('avisos')
  const lista = api.notificacionesDe(usuario.rol).filter((n) => n.tipo !== 'vence_pronto')
  const sinLeer = lista.filter((n) => !n.leidaPor.includes(usuario.id)).length
  const leidas = lista.length - sinLeer
  // Por vencer sale de los lotes, no de avisos: se actualiza solo y no hay nada que borrar
  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      // Un botón que se quita al tocarlo (borrar un aviso) ya no está en el árbol: no cuenta como toque afuera
      const t = e.target as Node
      if (caja.current && t.isConnected && !caja.current.contains(t)) caja.current.open = false
    }
    document.addEventListener('click', fuera)
    return () => document.removeEventListener('click', fuera)
  }, [])

  return (
    <details className="nt" ref={caja}>
      <summary className="ib" aria-label={`Notificaciones, ${sinLeer} sin leer`}>
        <IcCampana size={18} />
        {sinLeer > 0 && <span className="cnt">{sinLeer}</span>}
      </summary>
      <div className="np">
        <div className="nh">
          <h2>Notificaciones</h2>
          {pestana === 'avisos' && (sinLeer > 0 ? (
            <button type="button" className="lnk" style={{ color: 'var(--pr)' }} onClick={() => void api.marcarTodasLeidas(usuario.rol, usuario.id)}>
              Marcar leídas
            </button>
          ) : (
            <span>Al día</span>
          ))}
        </div>
        <div className="ntabs" role="tablist">
          <button type="button" role="tab" aria-selected={pestana === 'avisos'} className={pestana === 'avisos' ? 'on' : undefined} onClick={() => setPestana('avisos')}>
            Avisos{sinLeer > 0 && <i>{sinLeer}</i>}
          </button>
          <button type="button" role="tab" aria-selected={pestana === 'vencer'} className={pestana === 'vencer' ? 'on' : undefined} onClick={() => setPestana('vencer')}>
            Por vencer{porVencer.length > 0 && <i className="am">{porVencer.length}</i>}
          </button>
        </div>
        {pestana === 'avisos' && (
          <>
            {lista.length === 0 && <div className="nft" style={{ textAlign: 'center', padding: 24 }}>Bandeja limpia. No tienes avisos.</div>}
            {lista.map((n) => {
              const leida = n.leidaPor.includes(usuario.id)
              return (
                <div key={n.id} className="nf">
                  <button type="button" className="nfm" onClick={() => void api.marcarLeida(n.id, usuario.id)}>
                    <span className="nk" style={{ background: colorAviso[n.tipo], opacity: leida ? 0.4 : 1 }} />
                    <div>
                      <b style={{ fontWeight: leida ? 400 : 600 }}>{n.titulo}{!leida && <i className="nn" aria-label="Nuevo" />}</b>
                      <span>{n.detalle}</span>
                      <time>{haceCuanto(n.creadaEn)}</time>
                    </div>
                  </button>
                  <button type="button" className="nfx" aria-label={`Quitar «${n.titulo}»`} onClick={() => void api.descartarNotificacion(n.id)}>×</button>
                </div>
              )
            })}
            {lista.length > 0 && (
              <div className="nacc">
                <button type="button" disabled={sinLeer === 0} onClick={() => void api.marcarTodasLeidas(usuario.rol, usuario.id)}>Marcar leídas</button>
                <button type="button" className="mal" disabled={leidas === 0} onClick={() => void api.descartarLeidas(usuario.rol, usuario.id)}>Borrar leídas{leidas > 0 ? ` (${leidas})` : ''}</button>
              </div>
            )}
          </>
        )}
        {pestana === 'vencer' && (
          <>
            {porVencer.length === 0 && <div className="nft" style={{ textAlign: 'center', padding: 24 }}>Ningún lote vence pronto.</div>}
            {porVencer.map((l) => {
              const p = api.producto(l.productoId)
              const d = diasRestantes(l.fechaVencimiento)
              const tono = d <= 15 ? 'rj' : d <= 45 ? 'am' : 'vd'
              return (
                <button type="button" key={l.id} className="nv" onClick={() => { if (caja.current) caja.current.open = false; nav(`/inventario?q=${encodeURIComponent(p.nombreComercial)}`) }}>
                  <span className={`nvd ${tono}`}><b>{Math.max(d, 0)}</b>días</span>
                  <span className="nvt"><b>{p.nombreComercial}</b><small>Lote {l.codigo} · {l.cantidad} {l.cantidad === 1 ? 'caja' : 'cajas'}</small></span>
                  <span aria-hidden="true" style={{ color: '#A5ADAA' }}>›</span>
                </button>
              )
            })}
            <div className="nft">Esta lista se actualiza sola: un lote sale cuando se vende, se devuelve o pasa a cuarentena.</div>
          </>
        )}
        {pestana === 'avisos' && <div className="nft">Ves los avisos de tu rol. Lo que borres solo se quita de tu bandeja.</div>}
      </div>
    </details>
  )
}

function Usuario({ movil, abrirGuia }: { movil: boolean; abrirGuia: () => void }) {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  const oscuro = useOscuro()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  // Primero se cierra el menú y se pinta; la acción (navegar, cambiar tema…) corre después, así el cierre no espera al trabajo de la pantalla
  const cerrarY = (accion: () => void) => { setAnchor(null); requestAnimationFrame(() => window.setTimeout(accion, 0)) }
  return (
    <>
      <button type="button" className="who" aria-label="Menú de usuario" onClick={(e) => setAnchor(e.currentTarget)}>
        <Avatar nombre={usuario.nombre} />
        {!movil && (
          <div>
            <b>{usuario.nombre}</b>
            <span>{nombreRol[usuario.rol]}</span>
          </div>
        )}
      </button>
      {!movil && (
        <button type="button" className="ib" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }}>
          <IcSalir size={18} />
        </button>
      )}
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        transitionDuration={{ enter: 100, exit: 0 }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 240, mt: 0.75, borderRadius: '14px', boxShadow: '0 8px 24px -10px rgba(20,50,58,.3)' } } }}
      >
        {movil && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px 12px', borderBottom: '1px solid var(--bd2)', marginBottom: 4 }}>
            <Avatar nombre={usuario.nombre} size={38} />
            <div style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontWeight: 600, fontSize: 14, color: 'var(--tx, #14323A)' }}>{usuario.nombre}</b>
              <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>{nombreRol[usuario.rol]}</span>
            </div>
          </div>
        )}
        {usuario.rol === 'auxiliar' && <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { nav('/modo') })}>Cambiar de modo</MenuItem>}
        {hapticaDisponible() && (
          <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => fijarHaptica(!hapticaActiva()))}>
            {hapticaActiva() ? 'Desactivar la vibración' : 'Activar la vibración'}
          </MenuItem>
        )}
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { abrirGuia() })}>Ver guía de uso</MenuItem>
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { nav('/diagnostico') })}>Diagnóstico de velocidad</MenuItem>
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => fijarTema(oscuro ? 'claro' : 'oscuro'))}>
          {oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        </MenuItem>
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { void api.recargar(true) })}>Recargar datos del servidor</MenuItem>
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { nav('/terminos') })}>Términos y condiciones</MenuItem>
        <MenuItem sx={{ minHeight: 44 }} onClick={() => cerrarY(() => { nav('/privacidad') })}>Política de privacidad</MenuItem>
        {movil && (
          <MenuItem sx={{ minHeight: 44, color: 'error.main', gap: 1.25 }} onClick={() => cerrarY(() => { salir(); nav('/ingreso') })}>
            <IcSalir size={18} />Cerrar sesión
          </MenuItem>
        )}
      </Menu>
    </>
  )
}

function BarraInferior() {
  const usuario = useUsuario()
  const loc = useLocation()
  const [mas, setMas] = useState(false)
  useAtras(mas, () => setMas(false))
  const hoja = useRef<HTMLDivElement>(null)
  const todos = itemsNav.filter((i) => i.roles.includes(usuario.rol))
  // Caben cinco botones; si hay más secciones, la quinta es «Más» con el resto
  const base = itemsBarra(todos)
  // «Vender» es lo que más se usa: va en el centro de la barra y resaltado
  const botones = base.length + (todos.length > base.length ? 1 : 0)
  const visibles = base.includes(todos.find((i) => i.ruta === '/vender')!) && botones >= 3
    ? (() => {
        const v = base.find((i) => i.ruta === '/vender')!
        const otros = base.filter((i) => i !== v)
        otros.splice(Math.floor(botones / 2), 0, v)
        return otros
      })()
    : base
  const iconoBarra = (ruta: string, def: ReactNode) => {
    switch (ruta) {
      case '/inicio': return <BarraInicio />
      case '/vender': return <BarraVender />
      case '/entrada': return <BarraEntrada />
      case '/inventario': return <BarraInventario />
      default: return def
    }
  }
  const resto = todos.filter((i) => !visibles.includes(i))
  const corta = (t: string) => ({ 'Registrar entrada': 'Entrada', 'Ajustes y conteo': 'Ajustes', 'Usuarios y ajustes': 'Usuarios' }[t] ?? t)
  const enResto = resto.some((i) => loc.pathname.startsWith(i.ruta))
  const gruposResto = resto.reduce<[GrupoId, typeof resto][]>((acc, it) => {
    const g = acc.find(([id]) => id === it.grupo)
    if (g) g[1].push(it); else acc.push([it.grupo, [it]])
    return acc
  }, [])
  const [cerrados, setCerrados] = useState<GrupoId[]>(() => {
    try { return JSON.parse(localStorage.getItem('farmacontrol.mas.cerrados') ?? '[]') } catch { return [] }
  })
  const alternar = (g: GrupoId) => setCerrados((c) => {
    const n = c.includes(g) ? c.filter((x) => x !== g) : [...c, g]
    try { localStorage.setItem('farmacontrol.mas.cerrados', JSON.stringify(n)) } catch { /* sin almacenamiento */ }
    return n
  })
  // Al abrir «Más» se muestra el bloque de la sección en la que estás; después puedes plegarlo como cualquier otro
  const abrirMas = () => {
    const activos = gruposResto.filter(([, its]) => its.some((it) => loc.pathname.startsWith(it.ruta))).map(([g]) => g)
    if (activos.some((g) => cerrados.includes(g))) setCerrados((c) => c.filter((g) => !activos.includes(g)))
    setMas(true)
    requestAnimationFrame(() => hoja.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <nav aria-label="Menú" className="bnav">
        {visibles.map((it) => {
          const on = loc.pathname.startsWith(it.ruta)
          return (
            <RouterLink key={it.ruta} to={it.ruta} className={`bn${on ? ' on' : ''}${it.ruta === '/vender' ? ' bn-c' : ''}`} aria-current={on ? 'page' : undefined}>
              <i className="bn-ic">{iconoBarra(it.ruta, it.icono)}</i>
              <span>{corta(it.etiqueta)}</span>
            </RouterLink>
          )
        })}
        {resto.length > 0 && (
          <button type="button" className={enResto ? 'bn on' : 'bn'} onClick={abrirMas} style={{ border: 0, background: 'transparent', cursor: 'pointer', fontFamily: 'inherit' }}>
            <i className="bn-ic"><BarraMas /></i>
            <span>Más</span>
          </button>
        )}
      </nav>
      {/* Hoja propia (sin Modal ni Drawer de MUI): abrir y cerrar solo mueve una capa con CSS, sin trabajo de React ni del árbol de accesibilidad */}
      <div className={`hoja-fondo${mas ? ' on' : ''}`} onClick={() => setMas(false)} aria-hidden="true" />
      <div
        ref={hoja}
        className={`hoja${mas ? ' on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Más secciones"
        tabIndex={-1}
        inert={!mas}
        onKeyDown={(e) => { if (e.key === 'Escape') setMas(false) }}
      >
        <div style={{ width: 36, height: 4, borderRadius: 4, background: 'var(--bd, #CFD9D6)', margin: '10px auto 4px' }} aria-hidden="true" />
        <div style={{ padding: '8px 20px 8px', fontWeight: 600, fontSize: 16, color: 'var(--tx, #14323A)' }}>Más secciones</div>
        {gruposResto.map(([g, items]) => {
          const abierto = !cerrados.includes(g)
          return (
            <div key={g}>
              <button
                type="button"
                aria-expanded={abierto}
                onClick={() => alternar(g)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 22px 6px', fontSize: 12, fontWeight: 700, letterSpacing: '.04em', color: 'var(--pr)', background: 'transparent', border: 0, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
              >
                <span style={{ display: 'grid', placeItems: 'center', width: 24, flex: 'none' }}>{iconoGrupo(g)}</span>
                <span style={{ flex: 1 }}>{etiquetaGrupo(g)}</span>
                <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', transition: 'transform .12s ease-out', transform: abierto ? 'rotate(0)' : 'rotate(-90deg)' }}><IcChevronAbajo size={16} /></span>
              </button>
              <div hidden={!abierto}>
                <div>
                  {items.map((it) => {
                    const on = loc.pathname.startsWith(it.ruta)
                    return (
                      <RouterLink
                        key={it.ruta}
                        to={it.ruta}
                        onClick={() => setMas(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 52, margin: '0 10px', padding: '0 12px', borderRadius: 12, background: on ? 'var(--prs)' : undefined, color: on ? 'var(--pr)' : 'var(--tx)', fontWeight: on ? 600 : 500, fontSize: 15, textDecoration: 'none' }}
                      >
                        <span style={{ display: 'grid', placeItems: 'center', width: 24, height: 24, flex: 'none' }}>{it.icono}</span>
                        <span style={{ flex: 1 }}>{it.etiqueta}</span>
                        {it.proximamente && <span className="t mu">Próximamente</span>}
                      </RouterLink>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Buscador({ abierto, cerrar, movil }: { abierto: boolean; cerrar: () => void; movil: boolean }) {
  const [q, setQ] = useState('')
  useAtras(abierto, cerrar)
  const nav = useNavigate()
  api.useDb()
  const res = q.trim() ? api.buscarProductos(q).slice(0, 8) : []
  const ir = (texto: string) => {
    const p = res.find((x) => x.nombreComercial === texto)
    if (p) recordarUso(p.id)
    cerrar()
    setQ('')
    nav(`/inventario?q=${encodeURIComponent(texto)}`)
  }

  if (movil) {
    return (
      <Dialog open={abierto} onClose={cerrar} fullScreen className="m-busca-dlg" slotProps={{ paper: { className: 'm-busca' } }}>
        <div className="m-busca-top">
          <button type="button" className="m-icb" aria-label="Cerrar búsqueda" onClick={cerrar}><IcChevronIzquierda size={20} /></button>
          <label className="m-search">
            <IcBuscar size={18} />
            <input
              autoFocus
              type="search"
              enterKeyHint="search"
              placeholder="Producto, principio, código o lote"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && res[0]) { e.preventDefault(); ir(res[0].nombreComercial) } }}
            />
            {q && <button type="button" aria-label="Limpiar" onClick={() => setQ('')}><IcCerrar size={16} /></button>}
          </label>
        </div>
        <div className="m-busca-body">
          {!q.trim() && (
            <div className="m-vacio plano"><IcBuscar size={22} /><span>Busca por nombre comercial, principio activo, código de barras o lote.</span></div>
          )}
          {q.trim() && res.length === 0 && (
            <div className="m-vacio plano"><IcBuscar size={22} /><span>Sin resultados para «{q}».</span></div>
          )}
          {res.length > 0 && (
            <>
              <div className="m-busca-n">{res.length} {res.length === 1 ? 'resultado' : 'resultados'}</div>
              <div className="m-card m-list">
                {res.map((p) => {
                  const lotes = api.lotesDe(p.id).filter((l) => l.cantidad > 0)
                  const st = api.stock(p.id)
                  return (
                    <button key={p.id} type="button" className="m-row m-tap m-busca-it" onClick={() => ir(p.nombreComercial)}>
                      <Tile texto={p.nombreComercial} />
                      <div className="m-row-tx">
                        <b>{p.nombreComercial}</b>
                        <small>{p.principios.map((x) => x.nombre).join(' · ')}</small>
                        {lotes.length > 0 && <small className="mono">{lotes.map((l) => l.codigo).join(' · ')}</small>}
                      </div>
                      <div className="m-row-end">
                        <b className={`num ${st.disponibles === 0 ? 'neg' : ''}`}>{st.disponibles}</b>
                        <small>disponibles</small>
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { alignSelf: 'flex-start', mt: 10, borderRadius: '12px' } } }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderBottom: '1px solid var(--bd2)', color: 'var(--mu)' }}>
        <IcBuscar size={18} />
        <InputBase
          autoFocus
          fullWidth
          placeholder="Buscar producto, principio activo, código de barras o lote"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && res[0]) { e.preventDefault(); ir(res[0].nombreComercial) } }}
          sx={{ py: 1.5, fontSize: 15 }}
        />
      </div>
      <List dense sx={{ py: 0.5 }}>
        {q.trim() && res.length === 0 && <div className="nft">Sin resultados para «{q}».</div>}
        {res.map((p) => {
          const lotes = api.lotesDe(p.id).filter((l) => l.cantidad > 0).map((l) => l.codigo).join(' · ')
          return (
            <ListItemButton key={p.id} onClick={() => ir(p.nombreComercial)}>
              <ListItemText primary={p.nombreComercial} secondary={`${p.principios.map((x) => x.nombre).join(' · ')}${lotes ? ` — lotes ${lotes}` : ''}`} />
            </ListItemButton>
          )
        })}
        {!q.trim() && <div className="nft">Escribe para buscar. Enter abre el primero en Inventario.</div>}
      </List>
    </Dialog>
  )
}
