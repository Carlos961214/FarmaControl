import { cloneElement, useEffect, useState, type ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, ButtonBase, Chip, Snackbar, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import NorthEastRounded from '@mui/icons-material/NorthEastRounded'
import Arcos from '../components/ingreso/Arcos'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import EventBusyRounded from '@mui/icons-material/EventBusyRounded'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Mono, Tag, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { itemsBarra, itemsNav } from '../layout/nav'
import { IcChequeo, IcChevronDerecha } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, fechaLarga, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from '../utils/jornadas'

const INK = '#082B22'
const MENTA = '#7FE8BD'
const VERDE = '#0F5238'
const BORDE = '#DCE5DF'
const CURVA = 'cubic-bezier(.22,1,.36,1)'
const entrar = keyframes`from { opacity: 0; transform: translate3d(0, 10px, 0) } to { opacity: 1; transform: none }`
/** Cada sección con su propio color, para reconocerla de un vistazo (azules, turquesa, ámbar y violeta sobre el verde de la marca). */
const COLORES: Record<string, string> = {
  '/ambiente': 'linear-gradient(150deg, #0E8FA8 0%, #0B6B82 55%, #084B5C 100%)',
  '/cuarentena': 'linear-gradient(150deg, #D98A1E 0%, #B06A0C 55%, #7D4807 100%)',
  '/control-especial': 'linear-gradient(150deg, #6A5AE0 0%, #4A3DB8 55%, #322A85 100%)',
  '/historial': 'linear-gradient(150deg, #5E7487 0%, #43586A 55%, #2E3F4D 100%)',
  '/ajustes': 'linear-gradient(150deg, #17A08A 0%, #0F7A69 55%, #0A5448 100%)',
  '/catalogo': 'linear-gradient(150deg, #2F7BE0 0%, #1F5DB5 55%, #153F7D 100%)',
  '/usuarios': 'linear-gradient(150deg, #3B4B5A 0%, #2A3743 55%, #1B252E 100%)',
  defecto: 'linear-gradient(150deg, #17A08A 0%, #0F7A69 55%, #0A5448 100%)',
}
/** Destello de luz en la esquina y puntos que se desvanecen hacia el centro del botón. */
const BRILLO = 'radial-gradient(120% 95% at 0% 0%, rgba(255,255,255,.2), transparent 58%)'
const puntos = {
  position: 'relative' as const,
  '&::before': {
    content: '""', position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
    backgroundImage: 'radial-gradient(rgba(255,255,255,.55) 1.1px, transparent 1.5px)', backgroundSize: '9px 9px',
    WebkitMaskImage: 'linear-gradient(135deg, #000 0%, transparent 42%, transparent 62%, #000 100%)',
    maskImage: 'linear-gradient(135deg, #000 0%, transparent 42%, transparent 62%, #000 100%)', opacity: .5,
  },
  '& > *': { position: 'relative', zIndex: 1 },
}

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.opera24h)
  const saludo = new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'

  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const cuarentena = db.lotes.filter((l) => l.estado === 'cuarentena' && l.cantidad > 0)

  const tareas: { clave: string; inicial: string; titulo: React.ReactNode; detalle: string; atraso: number; accion?: { texto: string; onClick?: () => void; ruta?: string } }[] = []
  for (const l of cuarentena.filter((x) => !x.separadoEn)) {
    const p = api.producto(l.productoId)
    const atraso = Math.max(0, diasEntre(l.cuarentenaDesde ?? hoy, hoy) - db.configuracion.diasPlazoSeparacion)
    if (usuario.rol === 'auxiliar' || usuario.rol === 'regente') {
      tareas.push({
        clave: `sep-${l.id}`,
        inicial: p.nombreComercial,
        titulo: <>Separar {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `Llévalo al área de cuarentena · ${l.cantidad} cajas · vence ${fecha(l.fechaVencimiento)}`,
        atraso,
        accion: {
          texto: 'Confirmar separación',
          onClick: () => {
            void api.confirmarSeparacion(l.id)
              .catch((error: unknown) => setMensaje((error as ApiError).message))
          },
        },
      })
    }
  }
  if (lecturasPendientes.length) {
    tareas.push({
      clave: 'ambiente',
      inicial: 'Temperatura',
      titulo: <>Registrar temperatura y humedad</>,
      detalle: `Falta la lectura de ${lecturasPendientes.join(' y ')}.`,
      atraso: 0,
      accion: { texto: 'Registrar lectura', ruta: '/ambiente' },
    })
  }
  if (usuario.rol !== 'auxiliar') {
    for (const f of db.faltantes.filter((x) => x.estado === 'abierto')) {
      const l = api.lote(f.loteId)
      const p = api.producto(l.productoId)
      tareas.push({
        clave: `fal-${f.id}`,
        inicial: p.nombreComercial,
        titulo: <>Contar {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: 'Faltante reportado en mostrador. Cuenta y registra el ajuste.',
        atraso: 0,
        accion: { texto: 'Ir a ajustes', ruta: '/ajustes' },
      })
    }
    for (const l of db.lotes.filter((x) => (x.estado === 'cuarentena' || x.estado === 'vencido') && x.cantidad > 0)) {
      const p = api.producto(l.productoId)
      tareas.push({
        clave: `dev-${l.id}`,
        inicial: p.nombreComercial,
        titulo: <>Devolver {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `${l.cantidad} cajas · ${l.estado === 'vencido' ? 'vencido en la farmacia' : `a más tardar ${fecha(api.devolverAMasTardar(l))}`}`,
        atraso: l.estado === 'vencido' ? -diasRestantes(l.fechaVencimiento) : 0,
        accion: { texto: 'Registrar devolución', ruta: '/cuarentena' },
      })
    }
  }

  const snackbar = <Snackbar open={!!mensaje} autoHideDuration={3500} onClose={() => setMensaje(null)} message={mensaje} />
  const aviso = db.configuracion.diasAvisoVencimiento
  const [hoja, setHoja] = useState<null | 'tareas' | 'vencer'>(null)

  // Inicio no repite lo que ya está en la barra inferior: muestra lo pendiente y las demás secciones.
  const permitidos = itemsNav.filter((it) => it.ruta !== '/inicio' && !it.proximamente && it.roles.includes(usuario.rol))
  const enBarra = itemsBarra(itemsNav.filter((i) => i.roles.includes(usuario.rol)))
  const orden = ['/ambiente', '/cuarentena', '/control-especial', '/historial', '/ajustes', '/catalogo', '/usuarios']
  const otras = permitidos.filter((it) => !enBarra.some((b) => b.ruta === it.ruta)).sort((a, b) => orden.indexOf(a.ruta) - orden.indexOf(b.ruta))
  const descripcion: Record<string, string> = {
    '/ambiente': 'Registro diario',
    '/cuarentena': 'Lotes separados y devoluciones',
    '/control-especial': 'Libro oficial de medicamentos',
    '/historial': 'Movimientos de inventario',
    '/ajustes': 'Conteos y ajustes de stock',
    '/catalogo': 'Productos de la farmacia',
    '/usuarios': 'Equipo y configuración',
  }
  const visibles = tareas.slice(0, 2)
  const hayAlgo = tareas.length > 0 || porVencer.length > 0
  const tarjeta = { bgcolor: '#fff', border: `1px solid ${BORDE}`, borderRadius: '16px', boxShadow: '0 1px 2px rgba(8,43,34,.06)' }
  const boton = { mt: 1.25, minHeight: 44, fontSize: 15, fontWeight: 600, borderRadius: '12px', bgcolor: VERDE, '&:hover': { bgcolor: INK } }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 760, mx: 'auto', pb: 2 }}>
      {/* Portada compacta con los arcos de la marca */}
      <Box
        component="header"
        sx={{
          position: 'relative', overflow: 'hidden', color: '#fff', bgcolor: INK,
          borderRadius: { xs: '22px 22px 22px 48px', md: '28px 28px 28px 72px' },
          px: { xs: 2.25, md: 4 }, py: { xs: 2, md: 3 }, animation: `${entrar} .45s ${CURVA} both`,
        }}
      >
        <Arcos />
        <Box sx={{ position: 'relative' }}>
          <Typography component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 11.5, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.75)' }}>
            <Box component="i" sx={{ width: 18, height: '1.5px', bgcolor: MENTA }} />
            {fechaLarga()}
          </Typography>
          <Typography component="p" sx={{ m: 0, mt: .75, color: '#fff', fontSize: { xs: 17, md: 20 }, fontWeight: 400, lineHeight: 1.15 }}>{saludo},</Typography>
          <Typography component="h1" sx={{ m: 0, color: MENTA, fontSize: { xs: 'clamp(34px, 10.5vw, 44px)', md: 52 }, fontWeight: 700, letterSpacing: '-.035em', lineHeight: 1.05 }}>
            {usuario.nombre.split(' ')[0]}
          </Typography>
          <Box sx={{ mt: 1, display: 'inline-flex', alignItems: 'center', gap: .75, fontSize: 14, fontWeight: 600, px: 1.5, py: .5, borderRadius: 999, bgcolor: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)' }}>
            {hayAlgo ? <ErrorOutlineRounded sx={{ fontSize: 18, color: '#F5C451' }} /> : <CheckCircleRounded sx={{ fontSize: 18, color: MENTA }} />}
            {hayAlgo ? `${tareas.length + (porVencer.length ? 1 : 0)} por revisar` : 'Todo al día'}
          </Box>
        </Box>
      </Box>

      {/* Pendiente de hoy */}
      {hayAlgo && (
        <Box component="section" aria-label="Pendiente de hoy" sx={{ animation: `${entrar} .45s ${CURVA} .06s both` }}>
          <Typography component="h2" sx={{ mb: 1, fontSize: 17, fontWeight: 700, color: INK }}>Pendiente de hoy</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {visibles.map((t) => (
              <Box key={t.clave} sx={{ ...tarjeta, p: 1.75 }}>
                <Typography sx={{ fontSize: 15.5, fontWeight: 600, lineHeight: 1.3 }}>{t.titulo}</Typography>
                <Typography sx={{ mt: .25, fontSize: 13.5, color: 'text.secondary', lineHeight: 1.4 }}>{t.detalle}</Typography>
                {t.atraso > 0 && <Chip size="small" color="warning" variant="outlined" label={`Atrasado ${t.atraso} ${t.atraso === 1 ? 'día' : 'días'}`} sx={{ mt: .75, fontWeight: 600 }} />}
                {t.accion && (
                  t.accion.ruta
                    ? <Button component={RouterLink} to={t.accion.ruta} variant="contained" fullWidth sx={boton}>{t.accion.texto}</Button>
                    : <Button onClick={t.accion.onClick} variant="contained" fullWidth sx={boton}>{t.accion.texto}</Button>
                )}
              </Box>
            ))}
            {tareas.length > 2 && (
              <Button onClick={() => setHoja('tareas')} variant="outlined" fullWidth sx={{ minHeight: 44, fontSize: 15, borderRadius: '12px', color: VERDE, borderColor: BORDE }}>Ver las {tareas.length} tareas</Button>
            )}
            {porVencer.length > 0 && (
              <ButtonBase onClick={() => setHoja('vencer')} sx={{ ...tarjeta, p: 1.5, gap: 1.25, justifyContent: 'flex-start', textAlign: 'left', width: '100%', borderColor: '#F0D58A', bgcolor: '#FFFBEF' }}>
                <EventBusyRounded sx={{ fontSize: 26, color: '#B26A00' }} />
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 15.5, fontWeight: 600 }}>{porVencer.length} {porVencer.length === 1 ? 'lote por vencer' : 'lotes por vencer'}</Typography>
                  <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>Vencen en {aviso} días o menos</Typography>
                </Box>
                <ChevronRightRounded sx={{ color: '#8A7A4A' }} />
              </ButtonBase>
            )}
          </Box>
        </Box>
      )}

      {/* Otras secciones: lo que no está en la barra de abajo */}
      {otras.length > 0 && (
        <Box component="section" aria-label="Otras secciones" sx={{ animation: `${entrar} .45s ${CURVA} .12s both` }}>
          <Typography component="h2" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1, fontSize: 17, fontWeight: 700, color: INK }}>
            Otras secciones
            <Box component="i" sx={{ flex: 1, height: '1px', bgcolor: 'rgba(8,43,34,.18)' }} />
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
            {otras.map((it, n) => (
              <ButtonBase
                key={it.ruta}
                component={RouterLink}
                to={it.ruta}
                sx={{
                  ...puntos, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'stretch', textAlign: 'left',
                  p: 1.5, minHeight: 96, borderRadius: n % 2 ? '18px 18px 6px 18px' : '18px 6px 18px 18px',
                  backgroundImage: `${BRILLO}, ${COLORES[it.ruta] ?? COLORES.defecto}`, color: '#fff',
                  animation: `${entrar} .45s ${CURVA} ${0.14 + n * 0.04}s both`,
                  transition: 'transform .16s cubic-bezier(.22,1,.36,1), box-shadow .2s',
                  '&, &:hover, &:visited': { color: '#fff' },
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 10px 22px -12px rgba(8,43,34,.55)' },
                  '&:active': { transform: 'scale(.97)' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box sx={{ display: 'flex', opacity: .95 }}>{cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 26 })}</Box>
                  <Box sx={{ display: 'grid', placeItems: 'center', width: 26, height: 26, borderRadius: 999, bgcolor: 'rgba(255,255,255,.2)' }}>
                    <NorthEastRounded sx={{ fontSize: 15 }} />
                  </Box>
                </Box>
                <Box>
                  <Typography component="span" sx={{ display: 'block', fontSize: 16, fontWeight: 700, letterSpacing: '-.015em', lineHeight: 1.15 }}>{it.etiqueta}</Typography>
                  <Typography component="span" sx={{ display: 'block', mt: .25, fontSize: 12.5, opacity: .85, lineHeight: 1.25 }}>{descripcion[it.ruta] ?? ''}</Typography>
                </Box>
              </ButtonBase>
            ))}
          </Box>
        </Box>
      )}

      <Hoja abierta={hoja === 'tareas'} onCerrar={() => setHoja(null)} titulo="Por hacer hoy" subtitulo="Tareas que te asigna el sistema">
        <div className="ini-lista">
          {tareas.map((t) => (
            <div key={t.clave} className="ini-tarea">
              <div className="ini-fila">
                <Tile texto={t.inicial} />
                <div className="ini-fx">
                  <b>{t.titulo}</b>
                  <small>{t.detalle}</small>
                </div>
              </div>
              {t.atraso > 0 && <Tag tono="wa">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
              {t.accion && (t.accion.ruta
                ? <RouterLink className="b p ini-btn" to={t.accion.ruta}>{t.accion.texto}<IcChevronDerecha size={16} /></RouterLink>
                : <button type="button" className="b p ini-btn" onClick={t.accion.onClick}><IcChequeo size={16} />{t.accion.texto}</button>)}
            </div>
          ))}
          {tareas.length === 0 && <Vacio>No tienes tareas pendientes.</Vacio>}
        </div>
      </Hoja>

      <Hoja abierta={hoja === 'vencer'} onCerrar={() => setHoja(null)} titulo="Próximos a vencer" subtitulo={`Aviso desde ${aviso} días · cuarentena a los ${db.configuracion.diasCuarentena}`}>
        {porVencer.length === 0 ? <Vacio>Ningún lote vence pronto.</Vacio> : (
          <div className="ini-lista">
            {porVencer.map((l) => {
              const p = api.producto(l.productoId)
              return (
                <RouterLink key={l.id} to={`/inventario?q=${encodeURIComponent(p.nombreComercial)}`} className="ini-fila ini-tap" onClick={() => setHoja(null)}>
                  <Tile texto={p.nombreComercial} />
                  <div className="ini-fx">
                    <b>{p.nombreComercial}</b>
                    <small>Lote <span className="mono">{l.codigo}</span> · {l.cantidad} cajas · vence {fecha(l.fechaVencimiento)}</small>
                  </div>
                  <DiasChip lote={l} />
                </RouterLink>
              )
            })}
          </div>
        )}
        <RouterLink className="b s ini-btn" style={{ marginTop: 14 }} to="/inventario?filtro=con_aviso" onClick={() => setHoja(null)}>Ver en inventario<IcChevronDerecha size={14} /></RouterLink>
      </Hoja>

      {snackbar}
    </Box>
  )
}

/** Lecturas de temperatura y humedad que faltan hoy en la jornada actual (y la mañana, si ya es tarde). */
function useLecturasPendientes(hoy: string, opera24h: boolean): string[] {
  const [pendientes, setPendientes] = useState<string[]>([])
  useEffect(() => {
    let vigente = true
    const revisar = () => {
      // Un día de margen: el día del servidor (Colombia) y el del dispositivo pueden diferir
      Promise.all([api.zonasAmbientales(), api.registrosAmbientales(sumarDias(hoy, -1), hoy)])
        .then(([zonas, { registros: todos }]) => {
          if (!vigente) return
          const registros = todos.filter((r) => toISODate(new Date(r.fecha)) === hoy)
          const hora = new Date().getHours()
          const jornadas = jornadasDe(opera24h).filter((j) => (opera24h ? hora >= horaInicio[j] : j === 'manana' || hora >= 12))
          const faltan: string[] = []
          for (const j of jornadas) {
            for (const z of zonas) {
              if (!registros.some((r) => r.zonaId === z.id && jornadaDe(r.fecha, opera24h) === j)) faltan.push(`${z.nombre} en la ${etiquetaJornada[j].toLowerCase()}`)
            }
          }
          setPendientes(faltan)
        })
        .catch(() => { if (vigente) setPendientes([]) })
    }
    revisar()
    const id = window.setInterval(revisar, 10 * 60 * 1000)
    return () => { vigente = false; window.clearInterval(id) }
  }, [hoy, opera24h])
  return pendientes
}
