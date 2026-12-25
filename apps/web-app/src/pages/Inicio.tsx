import { cloneElement, useEffect, useState, type ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, ButtonBase, Snackbar, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import EventBusyRounded from '@mui/icons-material/EventBusyRounded'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Mono, Tag, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { itemsBarra, itemsNav } from '../layout/nav'
import { IcCaja, IcChequeo, IcChevronDerecha, IcEscanear } from '../components/iconos'
import { cop, diasEntre, diasRestantes, fecha, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from '../utils/jornadas'

const INK = 'text.primary'
const VERDE_MARCA = 'var(--pr)'
const BORDE = 'var(--bd)'
const CURVA = 'cubic-bezier(.22,1,.36,1)'
const entrar = keyframes`from { opacity: 0; transform: translate3d(0, 10px, 0) } to { opacity: 1; transform: none }`
/** Predomina el blanco; el verde de la marca queda para los detalles (íconos, acentos, botones). El dorado es solo para avisos. */
const VERDE_SUAVE = 'var(--prs)'

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.opera24h)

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
        accion: { texto: 'Ir a ajustes', ruta: '/ajustes?s=contar' },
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
        accion: { texto: 'Registrar devolución', ruta: '/cuarentena?s=lotes' },
      })
    }
  }

  const snackbar = <Snackbar open={!!mensaje} autoHideDuration={3500} onClose={() => setMensaje(null)} message={mensaje} />
  const aviso = db.configuracion.diasAvisoVencimiento
  const [hoja, setHoja] = useState<null | 'tareas' | 'vencer'>(null)

  // Inicio no repite lo que ya está en la barra inferior: muestra lo pendiente y las demás secciones.
  const permitidos = itemsNav.filter((it) => it.ruta !== '/inicio' && !it.proximamente && it.roles.includes(usuario.rol))
  const enBarra = itemsBarra(itemsNav.filter((i) => i.roles.includes(usuario.rol)))
  const orden = ['/conteos', '/reportes', '/ambiente', '/cuarentena', '/control-especial', '/historial', '/ajustes', '/catalogo', '/usuarios']
  const otras = permitidos.filter((it) => !enBarra.some((b) => b.ruta === it.ruta)).sort((a, b) => orden.indexOf(a.ruta) - orden.indexOf(b.ruta))
  const descripcion: Record<string, string> = {
    '/ambiente': 'Registro diario',
    '/cuarentena': 'Lotes separados y devoluciones',
    '/control-especial': 'Libro oficial de medicamentos',
    '/historial': 'Movimientos de inventario',
    '/conteos': 'Cíclicos, general y libres',
    '/ajustes': 'Conteos y ajustes de stock',
    '/catalogo': 'Productos de la farmacia',
    '/usuarios': 'Equipo y configuración',
    '/reportes': 'Ventas, vencimientos e informes',
  }
  const colorDe: Record<string, string> = {
    '/ambiente': '#0E7C86', '/cuarentena': '#B26A00', '/control-especial': '#6B4FBB', '/historial': '#3B6EA5',
    '/conteos': '#0E7C86', '/ajustes': '#2E4A4F', '/catalogo': '#C2410C', '/usuarios': '#475569', '/reportes': '#2E4A4F',
  }
  const hayAlgo = tareas.length > 0 || porVencer.length > 0
  const ventasHoy = db.ventas.filter((v) => toISODate(new Date(v.fecha)) === hoy)
  const totalHoy = ventasHoy.reduce((t, v) => t + v.total, 0)
  const cajasHoy = ventasHoy.reduce((t, v) => t + v.detalles.reduce((c, d) => c + d.cantidad, 0), 0)
  // Ventas de las últimas 10 horas, para la mini gráfica de la cabecera
  const horaAhora = new Date().getHours()
  const barras = Array.from({ length: 10 }, (_, n) => {
    const h = horaAhora - 9 + n
    return ventasHoy.reduce((t, v) => (new Date(v.fecha).getHours() === h ? t + v.total : t), 0)
  })
  const maxBarra = Math.max(1, ...barras)
  const puede = (ruta: string) => itemsNav.some((it) => it.ruta === ruta && it.roles.includes(usuario.rol) && !it.proximamente)
  const nombre = usuario.nombre.split(' ')[0]

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 760, mx: 'auto', pb: 2 }}>
      {/* Inicio en el teléfono (diseño «Turno»): ventas del día, accesos y lista de tareas */}
      <Box component="section" aria-label="Resumen de hoy" className="h5-hero" sx={{ animation: `${entrar} .28s ${CURVA} both` }}>
        <div className="h5-hero-top">
          <span className="h5-hero-av">{nombre.charAt(0).toUpperCase()}</span>
          <div>
            <b className="h5-hero-hola">Hola, {nombre}</b>
            <span className="h5-hero-sub" style={{ display: 'block' }}>{db.configuracion.nombreDrogueria}</span>
          </div>
        </div>
        <div className="h5-hero-fila">
          <div>
            <span className="h5-hero-lb">Ventas de hoy</span>
            <b className="h5-hero-total num">{cop(totalHoy)}</b>
            <span className="h5-hero-det">{ventasHoy.length} {ventasHoy.length === 1 ? 'venta' : 'ventas'} · {cajasHoy} {cajasHoy === 1 ? 'caja' : 'cajas'}</span>
          </div>
          <div className="h5-barras" aria-hidden="true">
            {barras.map((v, n) => <i key={n} className={n === barras.length - 1 ? 'on' : undefined} style={{ height: `${Math.max(8, Math.round((v / maxBarra) * 100))}%` }} />)}
          </div>
        </div>
      </Box>

      {(puede('/vender') || puede('/entrada')) && (
        <div className="h5-acc-fila solo-movil" style={{ animation: `${entrar} .28s ${CURVA} .02s both` }}>
          {puede('/vender') && <RouterLink to="/vender" className="h5-acc h5-acc-v"><IcEscanear size={26} />Vender</RouterLink>}
          {puede('/entrada') && <RouterLink to="/entrada" className="h5-acc h5-acc-e"><IcCaja size={26} />Entrada</RouterLink>}
        </div>
      )}

      <section className="h5-turno solo-movil" aria-label="Pendiente de hoy" style={{ animation: `${entrar} .28s ${CURVA} .04s both` }}>
        <div className="h5-turno-hd">
          <b>Tu turno</b>
          <span className={hayAlgo ? 'alerta' : undefined}>{hayAlgo ? `${tareas.length + (porVencer.length ? 1 : 0)} pendientes` : 'Todo al día'}</span>
        </div>
        {!hayAlgo && <div className="h5-turno-ok"><CheckCircleRounded sx={{ fontSize: 22 }} />No hay nada pendiente</div>}
        {tareas.slice(0, 3).map((t) => (
          <button key={t.clave} type="button" className={`h5-tarea${t.atraso > 0 ? ' atraso' : ''}`} onClick={() => setHoja('tareas')}>
            <i />
            <span><b>{t.titulo}</b><small>{t.atraso > 0 ? `Atrasado ${t.atraso} ${t.atraso === 1 ? 'día' : 'días'} · ` : ''}{t.detalle}</small></span>
          </button>
        ))}
        {porVencer.length > 0 && (
          <button type="button" className="h5-tarea atraso" onClick={() => setHoja('vencer')}>
            <i />
            <span><b>{porVencer.length} {porVencer.length === 1 ? 'lote por vencer' : 'lotes por vencer'}</b><small>Vencen en {aviso} días o menos</small></span>
          </button>
        )}
        {tareas.length > 3 && (
          <button type="button" className="h5-tarea" onClick={() => setHoja('tareas')} style={{ color: 'var(--pr)', fontWeight: 700, fontSize: 13 }}>
            Ver las {tareas.length} tareas
          </button>
        )}
      </section>

      {otras.length > 0 && (
        <section className="solo-movil" aria-label="Más secciones" style={{ animation: `${entrar} .28s ${CURVA} .06s both` }}>
          <h2 className="h5-t" style={{ margin: '0 0 9px', fontSize: 17, fontWeight: 700 }}>Más secciones</h2>
          <div className="h5-sec">
            {otras.map((it) => {
              const color = colorDe[it.ruta] ?? '#2E4A4F'
              return (
                <RouterLink key={it.ruta} to={it.ruta}>
                  <span style={{ color, display: 'block' }}>{cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 22 })}</span>
                  <b>{it.etiqueta}</b>
                  <small>{descripcion[it.ruta] ?? ''}</small>
                </RouterLink>
              )
            })}
          </div>
        </section>
      )}

      {/* Pendiente de hoy: un solo botón que abre la ventana con el detalle */}
      <ButtonBase
        className="solo-pc"
        onClick={() => setHoja('tareas')}
        sx={{
          overflow: 'hidden', display: 'flex', width: '100%', alignItems: 'center', gap: 1.75, textAlign: 'left', px: 2, py: 1.75, minHeight: 76,
          bgcolor: 'background.paper', border: `1px solid ${hayAlgo ? '#F0D58A' : BORDE}`, boxShadow: '0 1px 2px rgba(31, 52, 56,.06)',
          borderRadius: '20px', animation: `${entrar} .28s ${CURVA} both`,
          transition: 'transform .16s cubic-bezier(.22,1,.36,1), box-shadow .2s', '&:hover': { boxShadow: '0 10px 22px -14px rgba(31, 52, 56,.45)' }, '&:active': { transform: 'scale(.985)' },
        }}
      >
        <Box sx={{ display: 'grid', placeItems: 'center', width: 46, height: 46, borderRadius: '50%', flex: 'none', bgcolor: hayAlgo ? 'var(--wab)' : VERDE_SUAVE, color: hayAlgo ? '#B26A00' : VERDE_MARCA }}>
          {hayAlgo ? <Typography component="span" sx={{ fontSize: 20, fontWeight: 700 }}>{tareas.length + (porVencer.length ? 1 : 0)}</Typography> : <CheckCircleRounded sx={{ fontSize: 26 }} />}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="span" sx={{ display: 'block', fontSize: 17, fontWeight: 700, color: INK, lineHeight: 1.2 }}>Pendiente de hoy</Typography>
          <Typography component="span" sx={{ display: 'block', mt: .25, fontSize: 14, color: 'text.secondary' }}>
            {hayAlgo ? 'Toca para ver lo que falta' : 'Todo al día, no hay nada pendiente'}
          </Typography>
        </Box>
        <ChevronRightRounded sx={{ color: VERDE_MARCA, flex: 'none' }} />
      </ButtonBase>

      {/* Otras secciones: lo que no está en la barra de abajo */}
      {otras.length > 0 && (
        <Box component="section" aria-label="Otras secciones" className="solo-pc" sx={{ animation: `${entrar} .28s ${CURVA} .04s both` }}>
          <Typography component="h2" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1, fontSize: 17, fontWeight: 700, color: INK }}>
            Otras secciones
            <Box component="i" sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
          </Typography>
          <Box sx={{ bgcolor: 'background.paper', border: `1px solid ${BORDE}`, borderRadius: '20px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(31, 52, 56,.05)' }}>
            {otras.map((it, n) => {
              const color = colorDe[it.ruta] ?? '#2E4A4F'
              return (
                <ButtonBase
                  key={it.ruta}
                  component={RouterLink}
                  to={it.ruta}
                  sx={{
                    display: 'flex', width: '100%', alignItems: 'center', gap: 1.5, textAlign: 'left', px: 1.75, py: 1.25, minHeight: 66, color: INK,
                    borderTop: n ? `1px solid ${BORDE}` : 0, animation: `${entrar} .24s ${CURVA} ${0.03 + n * 0.02}s both`,
                    '&, &:hover, &:visited': { color: INK }, '&:active': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box sx={{ display: 'grid', placeItems: 'center', width: 42, height: 42, flex: 'none', borderRadius: '13px', color, bgcolor: `color-mix(in srgb, ${color} 13%, transparent)` }}>
                    {cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 21 })}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography component="span" sx={{ display: 'block', fontSize: 16, fontWeight: 650, letterSpacing: '-.01em', lineHeight: 1.2, color: INK }}>{it.etiqueta}</Typography>
                    <Typography component="span" sx={{ display: 'block', mt: .25, fontSize: 13, color: 'text.secondary', lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{descripcion[it.ruta] ?? ''}</Typography>
                  </Box>
                  <ChevronRightRounded sx={{ color: 'text.disabled', flex: 'none', fontSize: 22 }} />
                </ButtonBase>
              )
            })}
          </Box>
        </Box>
      )}

      <Hoja abierta={hoja === 'tareas'} onCerrar={() => setHoja(null)} titulo="Pendiente de hoy" subtitulo="Lo que falta por hacer">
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
          {porVencer.length > 0 && (
            <ButtonBase onClick={() => setHoja('vencer')} sx={{ display: 'flex', width: '100%', alignItems: 'center', gap: 1.25, textAlign: 'left', p: 1.5, borderRadius: '14px', border: '1px solid var(--wal, #F0D58A)', bgcolor: 'var(--wab)' }}>
              <EventBusyRounded sx={{ fontSize: 26, color: 'var(--wa)' }} />
              <Box sx={{ flex: 1 }}>
                <Typography sx={{ fontSize: 15.5, fontWeight: 600 }}>{porVencer.length} {porVencer.length === 1 ? 'lote por vencer' : 'lotes por vencer'}</Typography>
                <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>Vencen en {aviso} días o menos</Typography>
              </Box>
              <ChevronRightRounded sx={{ color: 'var(--wa)' }} />
            </ButtonBase>
          )}
          {!hayAlgo && <Vacio>No tienes tareas pendientes.</Vacio>}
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
      Promise.all([api.conTTL('zonas:activas', 60_000, () => api.zonasAmbientales()), api.conTTL(`amb:inicio:${hoy}`, 60_000, () => api.registrosAmbientales(sumarDias(hoy, -1), hoy))])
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
