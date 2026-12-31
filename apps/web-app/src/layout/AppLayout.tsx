import { Activity, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import LimiteErrores from '../components/LimiteErrores'
import { JalarSincronizar } from '../components/Gestos'
import { recordarUso } from '../utils/busqueda'
import { Outlet, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { Dialog, InputBase, List, ListItemButton, ListItemText, Menu as MenuMui, MenuItem, useMediaQuery, useTheme } from '@mui/material'
import { itemsNav } from './nav'
import { seccionesDe } from './secciones'
import Menu from './Menu'
import { nombreRol, useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { Avatar, Marca, Tile } from '../components/ui'
import EstadoConexion from '../components/EstadoConexion'
import GuiaInicial from '../components/GuiaInicial'
import { guiaVista } from '../components/guiaEstado'
import { IcBuscar, IcCampana, IcCerrar, IcChevronIzquierda, IcSalir } from '../components/iconos'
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

  const navegar = useNavigate()
  // Sin barra inferior: en el celular se vuelve con la flecha de arriba
  const enInicio = loc.pathname === '/inicio'
  const portada = loc.pathname.startsWith('/seccion/') ? seccionesDe(usuario.rol).find((s) => s.a === loc.pathname)?.etiqueta : undefined
  // Las secciones de Conteos (?s=) llevan su nombre en la barra
  const conteo = loc.pathname === '/conteos' ? CONTEOS[new URLSearchParams(loc.search).get('s') ?? ''] : undefined
  const titulo = enInicio ? 'FarmaControl' : portada ?? conteo ?? (loc.pathname === '/inventario' ? 'Existencias' : loc.pathname === '/entrada' && loc.search.includes('caja=1') ? 'Caja con varios' : loc.pathname === '/cuarentena' && loc.search.includes('devolver=') ? 'Registrar devolución' : loc.pathname === '/ambiente' ? (loc.search.includes('lectura=1') ? 'Registrar lectura' : 'Temperatura') : loc.pathname === '/diagnostico' ? 'Diagnóstico' : loc.pathname === '/tareas' ? 'Tareas para hoy' : loc.pathname.startsWith('/catalogo/') ? (loc.pathname.endsWith('/nuevo') ? 'Nuevo producto' : 'Editar producto') : actual?.etiqueta ?? 'FarmaControl')
  const flecha = movil && !enInicio
  const atras = () => ((window.history.state as { idx?: number } | null)?.idx ? navegar(-1) : navegar('/inicio'))

  return (
    <div className={enInicio ? 'app sin-barra en-inicio' : 'app sin-barra'}>
      {!movil && (
        <Menu
          pendientes={{ '/cuarentena': contadores.cuarentena, '/conteos': contadores.faltantes }}
          cuenta={(mini) => <Usuario movil={false} enMenu mini={mini} abrirGuia={() => setGuia(true)} />}
        />
      )}
      <div className="main">
        <header className="top">
          {flecha && <button type="button" className="ib fr-atras atras-top" aria-label="Volver" onClick={atras}><IcChevronIzquierda size={20} /></button>}
          {movil && enInicio && <Marca size={30} />}
          {movil && <div className="crumb"><b>{titulo}</b></div>}
          {movil ? (
            <button type="button" className="ib" aria-label="Buscar" onClick={() => setBuscar(true)}><IcBuscar size={18} /></button>
          ) : (
            <button type="button" className="sch" onClick={() => setBuscar(true)}>
              <IcBuscar size={16} />
              <span>Buscar producto, principio o lote</span>
              <kbd>Ctrl K</kbd>
            </button>
          )}
          {!movil && <span className="sede">{db.configuracion.nombreDrogueria}</span>}
          {movil && <div id="barra-acciones" />}
          <Campana />
          {movil && <Usuario movil abrirGuia={() => setGuia(true)} />}
        </header>
        <main>
          <EstadoConexion />
          <Paginas />
        </main>
      </div>
      {movil && <JalarSincronizar />}
      <Buscador abierto={buscar} cerrar={() => setBuscar(false)} movil={movil} />
      <GuiaInicial abierta={guia} uid={usuario.id} cerrar={() => setGuia(false)} />
    </div>
  )
}

/** Pantallas que se quedan abiertas (ocultas) al salir de ellas: volver es instantáneo y conservan lo que estabas haciendo. */
const CONTEOS: Record<string, string> = { meta: 'Meta', semanal: 'Conteo semanal', bisemanal: 'Conteo bisemanal', mensual: 'Conteo mensual', misiones: 'Misiones', aprobar: 'Por aprobar', diferencias: 'Diferencias', personas: 'Quién aprueba' }
const SE_CONSERVAN = new Set(['/inicio', '/tareas', '/inventario', '/historial', '/cuarentena', '/conteos', '/catalogo', '/ambiente', '/reportes', '/control-especial', '/usuarios', '/stickers', '/entrada'])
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

function Usuario({ movil, abrirGuia, enMenu, mini }: { movil: boolean; abrirGuia: () => void; enMenu?: boolean; mini?: boolean }) {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  const oscuro = useOscuro()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  // Primero se cierra el menú y se pinta; la acción (navegar, cambiar tema…) corre después, así el cierre no espera al trabajo de la pantalla
  const cerrarY = (accion: () => void) => { setAnchor(null); requestAnimationFrame(() => window.setTimeout(accion, 0)) }
  return (
    <>
      <button type="button" className="who" aria-label="Menú de usuario" title={mini ? usuario.nombre : undefined} onClick={(e) => setAnchor(e.currentTarget)}>
        <Avatar nombre={usuario.nombre} size={34} />
        {!movil && (
          <div className="tx">
            <b>{usuario.nombre}</b>
            <span>{nombreRol[usuario.rol]}</span>
          </div>
        )}
      </button>
      <MenuMui
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        transitionDuration={{ enter: 100, exit: 0 }}
        anchorOrigin={enMenu ? { vertical: 'top', horizontal: 'left' } : { vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={enMenu ? { vertical: 'bottom', horizontal: 'left' } : { vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 240, mt: 0.75, borderRadius: '14px', boxShadow: '0 8px 24px -10px rgba(46, 74, 79,.3)' } } }}
      >
        {movil && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px 12px', borderBottom: '1px solid var(--bd2)', marginBottom: 4 }}>
            <Avatar nombre={usuario.nombre} size={38} />
            <div style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontWeight: 600, fontSize: 14, color: 'var(--tx, #1B343A)' }}>{usuario.nombre}</b>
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
        <MenuItem sx={{ minHeight: 44, color: 'error.main', gap: 1.25 }} onClick={() => cerrarY(() => { salir(); nav('/ingreso') })}>
          <IcSalir size={18} />Cerrar sesión
        </MenuItem>
      </MenuMui>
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
