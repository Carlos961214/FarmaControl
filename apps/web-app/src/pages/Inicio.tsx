import { cloneElement, useEffect, useState, type ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, ButtonBase, Snackbar, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import NorthEastRounded from '@mui/icons-material/NorthEastRounded'
import Arcos from '../components/ingreso/Arcos'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Mono, Tag, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { etiquetaGrupo, itemsNav } from '../layout/nav'
import { IcChequeo, IcChevronDerecha } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, fechaLarga, hora, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from '../utils/jornadas'

const INK = '#082B22'
const MENTA = '#7FE8BD'
const CURVA = 'cubic-bezier(.22,1,.36,1)'
const entrar = keyframes`from { opacity: 0; transform: translate3d(0, 14px, 0) } to { opacity: 1; transform: none }`
/** Cada sección con su color, para reconocerla de un vistazo sin leer. */
const COLORES: Record<string, { fondo: string; texto: string; chip: string; borde?: string }> = {
  '/vender': { fondo: 'linear-gradient(150deg, #1F9A6E 0%, #14674A 48%, #0A3D2D 100%)', texto: '#fff', chip: 'rgba(255,255,255,.18)' },
  '/entrada': { fondo: 'linear-gradient(150deg, #165A45 0%, #0B3D2E 55%, #06241B 100%)', texto: '#fff', chip: 'rgba(255,255,255,.14)' },
  '/ambiente': { fondo: 'linear-gradient(150deg, #34B585 0%, #1D7F5B 52%, #0F4D37 100%)', texto: '#fff', chip: 'rgba(255,255,255,.18)' },
  '/inventario': { fondo: 'linear-gradient(150deg, #1A7456 0%, #0F5238 55%, #08301F 100%)', texto: '#fff', chip: 'rgba(255,255,255,.15)' },
  '/cuarentena': { fondo: 'linear-gradient(150deg, #467A63 0%, #2E5B47 55%, #17382B 100%)', texto: '#fff', chip: 'rgba(255,255,255,.15)' },
  '/control-especial': { fondo: 'linear-gradient(150deg, #2A937A 0%, #1A6B53 52%, #0D3F31 100%)', texto: '#fff', chip: 'rgba(255,255,255,.16)' },
  defecto: { fondo: 'linear-gradient(150deg, #1A7456 0%, #0F5238 55%, #08301F 100%)', texto: '#fff', chip: 'rgba(255,255,255,.15)' },
}
/** Capas sobre el degradado de cada botón: puntos finos y un destello de luz en la esquina. */
const BRILLO = 'radial-gradient(120% 95% at 0% 0%, rgba(255,255,255,.22), transparent 58%)'
const capas = (degradado: string) => `${BRILLO}, ${degradado}`
const TAMANO = 'auto, auto'
/**
 * Semitono (halftone): puntos que crecen hacia los bordes y se pierden en una franja central.
 * Se dibuja en blanco/negro, se endurece con contrast() y se mezcla con "screen" para que solo
 * queden puntos claros sobre el degradado del botón.
 */
const semitono = (ang: number, paso = 11) => ({
  position: 'relative' as const,
  '&::before': {
    content: '""', position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
    backgroundImage: `radial-gradient(circle, #fff 0%, #000 72%), linear-gradient(${ang}deg, #fff 0%, #000 40%, #000 60%, #fff 100%)`,
    backgroundSize: `${paso}px ${paso}px, 100% 100%`,
    backgroundBlendMode: 'multiply', filter: 'contrast(16)', mixBlendMode: 'screen', opacity: .42,
  },
  '& > *': { zIndex: 1 },
})

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.opera24h)
  const saludo = new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'

  const activos = db.productos.filter((p) => p.activo)
  const totalCajas = activos.reduce((s, p) => s + api.stock(p.id).total, 0)
  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const cuarentena = db.lotes.filter((l) => l.estado === 'cuarentena' && l.cantidad > 0)
  const salidasHoy = db.movimientos.filter((m) => m.tipo === 'salida' && toISODate(new Date(m.fecha)) === hoy).reduce((s, m) => s - m.cantidad, 0)
  const actividad = db.movimientos.filter((m) => toISODate(new Date(m.fecha)) === hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6)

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
  const [hoja, setHoja] = useState<null | 'tareas' | 'vencer' | 'cuarentena' | 'actividad' | 'secciones'>(null)

  // Accesos: lo que este rol puede hacer, en orden de uso. Los primeros van en tarjetas; el resto, en «Todas las secciones».
  const prioridad = ['/vender', '/entrada', '/ambiente', '/inventario', '/cuarentena', '/control-especial', '/historial', '/ajustes', '/catalogo', '/usuarios']
  const permitidos = itemsNav
    .filter((it) => it.ruta !== '/inicio' && !it.proximamente && it.roles.includes(usuario.rol))
    .sort((a, b) => prioridad.indexOf(a.ruta) - prioridad.indexOf(b.ruta))
  const principales = permitidos.length > 6 ? permitidos.slice(0, 5) : permitidos
  const restantes = permitidos.length > 6 ? permitidos.slice(5) : []
  const subtituloAcceso: Record<string, string> = {
    '/vender': 'Escanea y cobra',
    '/entrada': 'Recibir mercancía',
    '/ambiente': lecturasPendientes.length ? `Falta: ${lecturasPendientes.length} ${lecturasPendientes.length === 1 ? 'lectura' : 'lecturas'}` : 'Tomar temperatura',
    '/inventario': `${totalCajas} cajas`,
    '/cuarentena': cuarentena.length ? `${cuarentena.length} en cuarentena` : 'Al día',
    '/control-especial': 'Libro oficial',
    '/historial': 'Movimientos',
    '/ajustes': 'Conteos y ajustes',
    '/catalogo': 'Productos',
    '/usuarios': 'Equipo y ajustes',
  }
  const alerta = (ruta: string) => (ruta === '/ambiente' && lecturasPendientes.length > 0) || (ruta === '/cuarentena' && cuarentena.some((l) => !l.separadoEn))

  const grande = principales[0]?.ruta === '/vender'
  const hayAlerta = tareas.length > 0

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 2.5, md: 3.5 }, maxWidth: 1040, mx: 'auto', pb: 2 }}>
      {/* Portada: tinta verdosa con los arcos de la marca */}
      <Box
        component="header"
        sx={{
          position: 'relative', overflow: 'hidden', color: '#fff', bgcolor: INK,
          borderRadius: { xs: '26px 26px 26px 72px', md: '34px 34px 34px 120px' },
          px: { xs: 2.5, md: 5 }, pt: { xs: 3, md: 4.5 }, pb: { xs: 3.5, md: 5 },
          animation: `${entrar} .5s ${CURVA} both`,
        }}
      >
        <Arcos />
        <Box sx={{ position: 'relative' }}>
          <Typography component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 11.5, fontWeight: 600, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.7)' }}>
            <Box component="i" sx={{ width: 22, height: '1.5px', bgcolor: MENTA }} />
            {fechaLarga()}
          </Typography>
          <Typography component="h1" sx={{ mt: 1.5, fontSize: { xs: 17, md: 21 }, fontWeight: 400, color: 'rgba(255,255,255,.82)', lineHeight: 1.1 }}>
            {saludo},
          </Typography>
          <Typography component="p" sx={{ m: 0, fontSize: { xs: 'clamp(46px, 14vw, 64px)', md: 84 }, fontWeight: 700, letterSpacing: '-.04em', lineHeight: 1, color: MENTA }}>
            {usuario.nombre.split(' ')[0]}
          </Typography>

          <ButtonBase
            onClick={() => hayAlerta && setHoja('tareas')}
            disabled={!hayAlerta}
            sx={{
              mt: { xs: 2.5, md: 3.5 }, gap: 1.25, pl: 0.75, pr: 2, py: 0.75, borderRadius: 999, textAlign: 'left',
              bgcolor: 'rgba(255,255,255,.09)', border: '1px solid rgba(255,255,255,.2)', color: '#fff',
              transition: 'background .2s, transform .15s', '&:hover': { bgcolor: 'rgba(255,255,255,.16)' }, '&:active': { transform: 'scale(.97)' },
              '&.Mui-disabled': { color: '#fff' },
            }}
          >
            <Box sx={{ display: 'grid', placeItems: 'center', minWidth: 34, height: 34, borderRadius: 999, bgcolor: hayAlerta ? '#F5C451' : MENTA, color: INK, fontWeight: 700, fontSize: 15 }}>
              {hayAlerta ? tareas.length : <IcChequeo size={18} />}
            </Box>
            <Typography component="span" sx={{ fontSize: 14, fontWeight: 600 }}>
              {hayAlerta ? (tareas.length === 1 ? 'Una tarea pendiente' : `${tareas.length} tareas pendientes`) : 'Todo al día'}
            </Typography>
            {hayAlerta && <NorthEastRounded sx={{ fontSize: 17, opacity: .8 }} />}
          </ButtonBase>
        </Box>
      </Box>

      {/* ¿Qué quieres hacer? — mosaico con bloques de color */}
      <Box component="section" aria-label="¿Qué quieres hacer?">
        <Typography component="h2" sx={{ display: 'flex', alignItems: 'baseline', gap: 1.25, mb: 1.5, fontSize: { xs: 22, md: 26 }, fontWeight: 700, letterSpacing: '-.025em', color: INK }}>
          ¿Qué hacemos hoy?
          <Box component="span" sx={{ flex: 1, height: '1px', bgcolor: '#9DBBAA', alignSelf: 'center' }} />
        </Typography>
        <Box
          sx={{
            display: 'grid', gap: { xs: 1.25, md: 1.75 },
            gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: grande ? 'repeat(4, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))' },
          }}
        >
          {principales.map((it, n) => {
            const c = COLORES[it.ruta] ?? COLORES.defecto
            const esGrande = grande && n === 0
            return (
              <ButtonBase
                key={it.ruta}
                component={RouterLink}
                to={it.ruta}
                sx={{
                  ...semitono(n % 2 ? 215 : 135),
                  overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'stretch', textAlign: 'left',
                  p: { xs: 2, md: 2.5 }, minHeight: { xs: esGrande ? 168 : 136, md: esGrande ? 300 : 142 },
                  gridColumn: { xs: esGrande ? 'span 2' : 'auto', md: esGrande ? 'span 2' : 'auto' }, gridRow: { md: esGrande ? 'span 2' : 'auto' },
                  backgroundImage: capas(c.fondo), backgroundSize: TAMANO, color: c.texto, border: c.borde ? `1px solid ${c.borde}` : 'none',
                  borderRadius: esGrande ? '30px 30px 30px 8px' : n % 2 ? '24px 24px 8px 24px' : '24px 8px 24px 24px',
                  animation: `${entrar} .5s ${CURVA} ${0.12 + n * 0.06}s both`,
                  transition: 'transform .18s cubic-bezier(.22,1,.36,1), box-shadow .2s',
                  '&, &:hover, &:visited': { color: c.texto },
                  '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 14px 28px -14px rgba(8,43,34,.6)' },
                  '&:active': { transform: 'scale(.975)' },
                  '& .gran': { transition: 'transform .35s cubic-bezier(.22,1,.36,1)' },
                  '&:hover .gran': { transform: 'translate(-4px, -4px) rotate(-6deg) scale(1.06)' },
                }}
              >
                <Box sx={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Typography component="span" sx={{ fontFamily: "'Geist Mono', monospace", fontSize: 12, letterSpacing: '.06em', opacity: .6 }}>
                    {String(n + 1).padStart(2, '0')}
                  </Typography>
                  <Box sx={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 999, bgcolor: c.chip }}>
                    <NorthEastRounded sx={{ fontSize: 17 }} />
                  </Box>
                </Box>
                {esGrande && (
                  <Box className="gran" aria-hidden="true" sx={{ position: 'absolute', zIndex: 1, right: -14, bottom: 6, opacity: .16, color: c.texto, display: { xs: 'none', md: 'block' } }}>
                    {cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 230 })}
                  </Box>
                )}
                <Box sx={{ position: 'relative', zIndex: 1 }}>
                  {!esGrande && <Box sx={{ mb: 1, display: 'flex', opacity: .85 }}>{cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 26 })}</Box>}
                  <Typography component="span" sx={{ display: 'block', fontSize: esGrande ? { xs: 28, md: 40 } : { xs: 17, md: 19 }, fontWeight: 700, letterSpacing: '-.025em', lineHeight: 1.08 }}>
                    {it.etiqueta}
                  </Typography>
                  <Typography component="span" sx={{ display: 'block', mt: .5, fontSize: 12.5, fontWeight: alerta(it.ruta) ? 700 : 500, opacity: alerta(it.ruta) ? 1 : .72 }}>
                    {alerta(it.ruta) && <Box component="span" sx={{ display: 'inline-block', width: 7, height: 7, borderRadius: 99, bgcolor: 'currentColor', mr: .75, verticalAlign: 'middle' }} />}
                    {subtituloAcceso[it.ruta] ?? ''}
                  </Typography>
                </Box>
              </ButtonBase>
            )
          })}
        </Box>
        {restantes.length > 0 && (
          <ButtonBase
            onClick={() => setHoja('secciones')}
            sx={{
              ...semitono(100, 10), overflow: 'hidden', mt: { xs: 1.25, md: 1.75 }, width: '100%', justifyContent: 'space-between', px: 2.5, py: 1.75, borderRadius: 999,
              backgroundImage: capas('linear-gradient(100deg, #165A45 0%, #0B3D2E 60%, #082B22 100%)'), backgroundSize: TAMANO, color: '#fff', border: 'none', fontSize: 15, fontWeight: 600,
              transition: 'background .2s', '&:hover': { filter: 'brightness(1.12)' }, '&:active': { transform: 'scale(.99)' },
            }}
          >
            Todas las secciones
            <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: .75, fontSize: 12.5, fontWeight: 500, color: 'rgba(255,255,255,.75)' }}>
              {restantes.length} más <NorthEastRounded sx={{ fontSize: 17, color: '#fff' }} />
            </Box>
          </ButtonBase>
        )}
      </Box>

      {/* Resumen en tira editorial */}
      <Box component="section" aria-label="Resumen" sx={{ animation: `${entrar} .5s ${CURVA} .5s both` }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, borderRadius: '24px 8px 24px 24px', ...semitono(120, 12), overflow: 'hidden', backgroundImage: capas('linear-gradient(120deg, #0F3F31 0%, #082B22 55%, #051C16 100%)'), backgroundSize: TAMANO }}>
          {[
            { id: 'inv', etiqueta: 'Cajas en inventario', valor: totalCajas, nota: `${activos.length} productos`, color: MENTA },
            { id: 'vencer', etiqueta: 'Por vencer', valor: porVencer.length, nota: `en ${aviso} días o menos`, color: porVencer.length ? '#F5C451' : MENTA },
            { id: 'cuarentena', etiqueta: 'En cuarentena', valor: cuarentena.length, nota: cuarentena.length ? 'no se pueden vender' : 'todo disponible', color: cuarentena.length ? '#FF9C8F' : MENTA },
            { id: 'actividad', etiqueta: 'Salidas hoy', valor: salidasHoy, nota: 'cajas', color: MENTA },
          ].map((d, k) => (
            <ButtonBase
              key={d.id}
              component={d.id === 'inv' ? RouterLink : 'button'}
              {...(d.id === 'inv' ? { to: '/inventario' } : { onClick: () => setHoja(d.id as 'vencer' | 'cuarentena' | 'actividad') })}
              sx={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', px: { xs: 1.75, md: 2.5 }, py: { xs: 1.75, md: 2.25 },
                borderLeft: { xs: k % 2 ? '1px solid rgba(255,255,255,.16)' : 'none', md: k ? '1px solid rgba(255,255,255,.16)' : 'none' },
                borderTop: { xs: k > 1 ? '1px solid rgba(255,255,255,.16)' : 'none', md: 'none' },
                transition: 'background .2s', '&:hover': { bgcolor: 'rgba(255,255,255,.07)' }, '&:active': { bgcolor: 'rgba(255,255,255,.12)' },
              }}
            >
              <Typography component="span" sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.7)' }}>{d.etiqueta}</Typography>
              <Typography component="span" sx={{ fontSize: { xs: 40, md: 52 }, fontWeight: 600, letterSpacing: '-.04em', lineHeight: 1.05, color: d.color, fontVariantNumeric: 'tabular-nums' }}>{d.valor}</Typography>
              <Typography component="span" sx={{ fontSize: 12.5, color: 'rgba(255,255,255,.65)' }}>{d.nota}</Typography>
            </ButtonBase>
          ))}
        </Box>
      </Box>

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

      <Hoja abierta={hoja === 'cuarentena'} onCerrar={() => setHoja(null)} titulo="En cuarentena" subtitulo="Lotes que ya no se pueden vender">
        {cuarentena.length === 0 ? <Vacio>Ningún lote en cuarentena.</Vacio> : (
          <div className="ini-lista">
            {cuarentena.map((l) => {
              const p = api.producto(l.productoId)
              return (
                <div key={l.id} className="ini-fila">
                  <Tile texto={p.nombreComercial} />
                  <div className="ini-fx">
                    <b>{p.nombreComercial}</b>
                    <small>Lote <span className="mono">{l.codigo}</span> · {l.cantidad} cajas{l.separadoEn ? '' : ' · sin separar'}</small>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <RouterLink className="b s ini-btn" style={{ marginTop: 14 }} to="/inventario?filtro=en_cuarentena" onClick={() => setHoja(null)}>Ver en inventario<IcChevronDerecha size={14} /></RouterLink>
      </Hoja>

      <Hoja abierta={hoja === 'actividad'} onCerrar={() => setHoja(null)} titulo="Actividad de hoy" subtitulo={`${salidasHoy} cajas salieron hoy`}>
        {actividad.length === 0 ? <Vacio>Todavía no hay movimientos hoy.</Vacio> : (
          <div className="ini-lista">
            {actividad.map((m) => {
              const l = api.lote(m.loteId)
              const p = api.producto(l.productoId)
              return (
                <div key={m.id} className="ini-fila">
                  <span className="mono mu ini-hora">{hora(m.fecha)}</span>
                  <div className="ini-fx">
                    <b>{api.etiquetaMovimiento[m.tipo]} · {p.nombreComercial}</b>
                    <small>{Math.abs(m.cantidad)} cajas de {l.codigo}{m.documento ? ` · ${m.documento}` : ''} · {api.usuario(m.usuarioId)?.nombre.split(' ')[0]}</small>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <RouterLink className="b s ini-btn" style={{ marginTop: 14 }} to="/historial" onClick={() => setHoja(null)}>Ver historial completo<IcChevronDerecha size={14} /></RouterLink>
      </Hoja>

      <Hoja abierta={hoja === 'secciones'} onCerrar={() => setHoja(null)} titulo="Todas las secciones" subtitulo="Elige a dónde quieres ir">
        <div className="ini-lista">
          {permitidos.map((it) => (
            <RouterLink key={it.ruta} to={it.ruta} className="ini-fila ini-tap" onClick={() => setHoja(null)}>
              <span className="ini-ti sm">{it.icono}</span>
              <div className="ini-fx"><b>{it.etiqueta}</b><small>{etiquetaGrupo(it.grupo)}</small></div>
              <IcChevronDerecha size={16} />
            </RouterLink>
          ))}
        </div>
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
