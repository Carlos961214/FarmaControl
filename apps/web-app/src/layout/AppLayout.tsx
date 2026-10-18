import { useEffect, useState } from 'react'
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Badge, Box, ButtonBase, Dialog, Divider, IconButton, InputBase, List, ListItemButton, ListItemText, Menu, MenuItem,
  Popover, Typography, useMediaQuery,
} from '@mui/material'
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import LogoutOutlined from '@mui/icons-material/LogoutOutlined'
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined'
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined'
import { c, theme } from '../theme'
import { itemsNav } from './nav'
import { nombreRol, useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { Avatar, Logo, MarcaIcono } from '../components/ui'
import { haceCuanto } from '../utils/formato'
import type { Notificacion } from '../api/types'

const colorAviso: Record<Notificacion['tipo'], string> = {
  vence_pronto: '#E2A336',
  cuarentena: c.ba,
  sin_separar: c.ba,
  devolucion_pendiente: c.ba,
  vencido: '#7A1A14',
  stock_bajo: '#E2A336',
  sin_stock: c.ba,
  faltante: c.in,
}

export default function AppLayout() {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMediaQuery(theme.breakpoints.down('md'))
  const items = itemsNav.filter((i) => i.roles.includes(usuario.rol))
  const loc = useLocation()
  const actual = items.find((i) => loc.pathname.startsWith(i.ruta))
  const [buscar, setBuscar] = useState(false)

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
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: c.bg }}>
      {!movil && <Riel items={items} contadores={contadores} />}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Box component="header" sx={{ height: 52, display: 'flex', alignItems: 'center', gap: 1.5, px: { xs: 2, md: 3 }, pl: { md: 3.5 }, borderBottom: `1px solid ${c.bd}`, bgcolor: c.sf, position: 'sticky', top: 0, zIndex: 20 }}>
          {movil && <MarcaIcono size={26} />}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13.5, color: c.mu, flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden' }}>
            {!movil && <><span>{db.configuracion.nombreDrogueria}</span><Box component="i" sx={{ fontStyle: 'normal', color: '#C9C6BF' }}>/</Box></>}
            {actual && actual.seccion !== 'Inicio' && !movil && <><span>{actual.seccion}</span><Box component="i" sx={{ fontStyle: 'normal', color: '#C9C6BF' }}>/</Box></>}
            <Box component="b" sx={{ color: c.tx, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>{actual?.etiqueta ?? 'FarmaControl'}</Box>
          </Box>
          {movil ? (
            <IconButton size="small" aria-label="Buscar" onClick={() => setBuscar(true)}><SearchOutlined fontSize="small" /></IconButton>
          ) : (
            <ButtonBase onClick={() => setBuscar(true)} sx={{ display: 'flex', alignItems: 'center', gap: 1, width: 260, height: 32, px: 1.25, border: `1px solid ${c.bd}`, borderRadius: '6px', color: c.mu, fontSize: 13, bgcolor: c.bg, justifyContent: 'flex-start' }}>
              <SearchOutlined sx={{ fontSize: 16 }} />
              <Box component="span" sx={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Buscar producto, principio o lote</Box>
              <Box component="kbd" sx={{ font: "500 11px 'Geist Mono', monospace", color: c.mu, border: `1px solid ${c.bd}`, borderRadius: '4px', px: '5px', bgcolor: '#fff' }}>Ctrl K</Box>
            </ButtonBase>
          )}
          <Campana />
          <Usuario />
        </Box>
        <Box component="main" sx={{ px: { xs: 2, md: 4.5 }, pt: { xs: 2.5, md: 3.5 }, pb: { xs: 10, md: 6 }, display: 'flex', flexDirection: 'column', gap: 2.5, width: '100%', maxWidth: 1320 }}>
          <Outlet />
        </Box>
      </Box>
      {movil && <BarraInferior />}
      <Buscador abierto={buscar} cerrar={() => setBuscar(false)} />
    </Box>
  )
}

function Riel({ items, contadores }: { items: typeof itemsNav; contadores: Record<'cuarentena' | 'faltantes', number> }) {
  const loc = useLocation()
  const db = api.useDb()
  return (
    <Box sx={{ width: 56, flex: 'none', position: 'relative', zIndex: 30 }}>
      <Box
        component="nav"
        aria-label="Menú principal"
        sx={{
          position: 'fixed', top: 0, left: 0, bottom: 0, width: 56, overflow: 'hidden',
          background: `linear-gradient(180deg, ${c.brand} 0%, ${c.brand2} 100%)`,
          transition: 'width .16s cubic-bezier(.2,.8,.2,1), box-shadow .16s',
          '&:hover, &:focus-within': { width: 232, boxShadow: '12px 0 32px -12px rgba(20,30,28,.36)' },
          '&:hover .lb, &:focus-within .lb': { opacity: 1 },
          '&:hover .pip, &:focus-within .pip': { opacity: 0 },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', py: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 40, px: 1.5, mb: 1, whiteSpace: 'nowrap' }}>
            <MarcaIcono />
            <Box className="lb" sx={{ opacity: 0, transition: 'opacity .12s' }}>
              <Logo claro />
              <Typography sx={{ fontSize: 11.5, color: 'rgba(255,255,255,.6)', mt: '-2px' }}>{db.configuracion.nombreDrogueria}</Typography>
            </Box>
          </Box>
          {items.map((it, i) => {
            const on = loc.pathname.startsWith(it.ruta)
            const n = it.contador ? contadores[it.contador] : 0
            const nuevaSeccion = i > 0 && items[i - 1].seccion !== it.seccion
            return (
              <Box key={it.ruta}>
                {nuevaSeccion && <Box sx={{ borderTop: '1px solid rgba(255,255,255,.08)', mx: 2, my: 1 }} />}
                <Box
                  component={RouterLink}
                  to={it.ruta}
                  aria-current={on ? 'page' : undefined}
                  sx={{
                    position: 'relative', display: 'flex', alignItems: 'center', gap: 1.75, height: 36, mx: 1, my: '1px', px: 1.25, borderRadius: '6px',
                    color: on ? '#fff' : 'rgba(255,255,255,.66)', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap',
                    bgcolor: on ? c.pr : 'transparent', boxShadow: on ? 'inset 0 1px 0 rgba(255,255,255,.12)' : 'none',
                    '&:hover': { bgcolor: on ? c.pr : 'rgba(255,255,255,.07)', color: '#fff' },
                  }}
                >
                  {it.icono}
                  <Box className="lb" component="span" sx={{ opacity: 0, transition: 'opacity .12s', flex: 1 }}>{it.etiqueta}</Box>
                  {it.proximamente && <Box className="lb" component="span" sx={{ opacity: 0, fontSize: 10.5, color: 'rgba(255,255,255,.55)', border: '1px solid rgba(255,255,255,.2)', borderRadius: '4px', px: 0.5 }}>Pronto</Box>}
                  {n > 0 && (
                    <>
                      <Box className="lb" component="span" sx={{ opacity: 0, fontSize: 11, fontWeight: 600, bgcolor: on ? '#fff' : '#E5484D', color: on ? c.pr : '#fff', borderRadius: '4px', px: 0.75, lineHeight: '18px' }}>{n}</Box>
                      <Box className="pip" sx={{ position: 'absolute', left: 25, top: 7, width: 6, height: 6, borderRadius: '50%', bgcolor: '#FF6B6B', boxShadow: `0 0 0 2px ${c.brand}`, transition: 'opacity .12s' }} />
                    </>
                  )}
                </Box>
              </Box>
            )
          })}
          <Box sx={{ flex: 1 }} />
          <Typography className="lb" sx={{ opacity: 0, transition: 'opacity .12s', fontSize: 11.5, color: 'rgba(255,255,255,.45)', px: 2.5, whiteSpace: 'nowrap' }}>Se expande al pasar el cursor</Typography>
        </Box>
      </Box>
    </Box>
  )
}

function Campana() {
  const usuario = useUsuario()
  api.useDb()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const lista = api.notificacionesDe(usuario.rol)
  const sinLeer = lista.filter((n) => !n.leidaPor.includes(usuario.id)).length
  return (
    <>
      <IconButton size="small" aria-label={`Notificaciones, ${sinLeer} sin leer`} onClick={(e) => setAnchor(e.currentTarget)} sx={{ borderRadius: '6px', bgcolor: anchor ? c.mub : undefined }}>
        <Badge badgeContent={sinLeer} color="error" sx={{ '& .MuiBadge-badge': { fontSize: 10, height: 15, minWidth: 15, boxShadow: '0 0 0 2px #fff' } }}>
          <NotificationsNoneOutlined fontSize="small" />
        </Badge>
      </IconButton>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 380, maxWidth: 'calc(100vw - 24px)', mt: 1, border: `1px solid ${c.bd}`, boxShadow: '0 18px 48px -12px rgba(20,30,28,.22)' } } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2, py: 1.5, borderBottom: `1px solid ${c.bd2}` }}>
          <Typography variant="h2">Notificaciones</Typography>
          {sinLeer > 0 ? (
            <ButtonBase onClick={() => api.marcarTodasLeidas(usuario.rol, usuario.id)} sx={{ fontSize: 12.5, color: c.pr }}>Marcar todo como leído</ButtonBase>
          ) : (
            <Typography sx={{ fontSize: 12.5, color: c.mu }}>Al día</Typography>
          )}
        </Box>
        {lista.length === 0 && <Typography sx={{ p: 3, textAlign: 'center', color: c.mu, fontSize: 13.5 }}>No tienes avisos.</Typography>}
        {lista.map((n) => {
          const leida = n.leidaPor.includes(usuario.id)
          return (
            <ButtonBase key={n.id} onClick={() => api.marcarLeida(n.id, usuario.id)} sx={{ display: 'flex', gap: 1.5, px: 2, py: 1.5, borderBottom: `1px solid ${c.bd2}`, width: '100%', textAlign: 'left', alignItems: 'flex-start', bgcolor: leida ? '#fff' : '#FBFDFC', '&:hover': { bgcolor: '#FBFBF9' } }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '2px', mt: '6px', flex: 'none', bgcolor: colorAviso[n.tipo], opacity: leida ? 0.4 : 1 }} />
              <Box>
                <Typography sx={{ fontWeight: leida ? 400 : 500, fontSize: 13.5 }}>{n.titulo}</Typography>
                <Typography sx={{ fontSize: 12.5, color: c.mu, lineHeight: 1.45 }}>{n.detalle}</Typography>
                <Typography sx={{ fontSize: 11.5, color: '#A3A6A3', mt: '3px' }}>{haceCuanto(n.creadaEn)}</Typography>
              </Box>
            </ButtonBase>
          )
        })}
        <Box sx={{ px: 2, py: 1.25, fontSize: 12, color: c.mu, bgcolor: '#FBFBF9' }}>Los avisos solo aparecen aquí. Ves los de tu rol.</Box>
      </Popover>
    </>
  )
}

function Usuario() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  const movil = useMediaQuery(theme.breakpoints.down('md'))
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <ButtonBase onClick={(e) => setAnchor(e.currentTarget)} aria-label="Menú de usuario" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pl: 1.5, ml: 0.5, borderLeft: `1px solid ${c.bd2}`, textAlign: 'left' }}>
        <Avatar nombre={usuario.nombre} />
        {!movil && (
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>{usuario.nombre}</Typography>
            <Typography sx={{ fontSize: 11.5, color: c.mu }}>{nombreRol[usuario.rol]}</Typography>
          </Box>
        )}
      </ButtonBase>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {usuario.rol === 'auxiliar' && (
          <MenuItem onClick={() => { setAnchor(null); nav('/modo') }}><SwapHorizOutlined fontSize="small" sx={{ mr: 1.5 }} />Cambiar de modo</MenuItem>
        )}
        <MenuItem onClick={() => { setAnchor(null); api.reiniciarDemo() }}><RestartAltOutlined fontSize="small" sx={{ mr: 1.5 }} />Reiniciar datos de ejemplo</MenuItem>
        <Divider />
        <MenuItem onClick={() => { salir(); nav('/ingreso') }}><LogoutOutlined fontSize="small" sx={{ mr: 1.5 }} />Salir</MenuItem>
      </Menu>
    </>
  )
}

function BarraInferior() {
  const usuario = useUsuario()
  const loc = useLocation()
  const items = itemsNav.filter((i) => i.roles.includes(usuario.rol) && !i.proximamente).slice(0, 5)
  return (
    <Box component="nav" aria-label="Menú" sx={{ position: 'fixed', left: 0, right: 0, bottom: 0, height: 60, bgcolor: '#fff', borderTop: `1px solid ${c.bd}`, display: 'flex', zIndex: 40 }}>
      {items.map((it) => {
        const on = loc.pathname.startsWith(it.ruta)
        return (
          <Box key={it.ruta} component={RouterLink} to={it.ruta} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px', fontSize: 10.5, color: on ? c.pr : c.mu, fontWeight: on ? 600 : 500, minWidth: 0 }}>
            {it.icono}
            <Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', px: 0.5 }}>{it.etiqueta.replace('Registrar ', '').replace(' y conteo', '')}</Box>
          </Box>
        )
      })}
    </Box>
  )
}

function Buscador({ abierto, cerrar }: { abierto: boolean; cerrar: () => void }) {
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const db = api.useDb()
  const res = q.trim() ? api.buscarProductos(q).slice(0, 8) : []
  const ir = (texto: string) => {
    cerrar()
    setQ('')
    nav(`/inventario?q=${encodeURIComponent(texto)}`)
  }
  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { alignSelf: 'flex-start', mt: 10 } } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, borderBottom: `1px solid ${c.bd2}` }}>
        <SearchOutlined sx={{ color: c.mu }} />
        <InputBase autoFocus fullWidth placeholder="Buscar producto, principio activo, código de barras o lote" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && res[0] && ir(res[0].nombreComercial)} sx={{ py: 1.5, fontSize: 15 }} />
      </Box>
      <List dense sx={{ py: 0.5 }}>
        {q.trim() && res.length === 0 && <Typography sx={{ p: 2, color: c.mu, fontSize: 13.5 }}>Sin resultados para «{q}».</Typography>}
        {res.map((p) => {
          const lotes = db.lotes.filter((l) => l.productoId === p.id && l.cantidad > 0).map((l) => l.codigo).join(' · ')
          return (
            <ListItemButton key={p.id} onClick={() => ir(p.nombreComercial)}>
              <ListItemText primary={p.nombreComercial} secondary={`${p.principios.map((x) => x.nombre).join(' · ')}${lotes ? ` — lotes ${lotes}` : ''}`} />
            </ListItemButton>
          )
        })}
        {!q.trim() && <Typography sx={{ p: 2, color: c.mu, fontSize: 13 }}>Escribe para buscar. Enter abre el primero en Inventario.</Typography>}
      </List>
    </Dialog>
  )
}
