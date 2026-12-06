import { cloneElement, useEffect, useState, type ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, ButtonBase, Chip, Snackbar, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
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

const VERDE = '#14472B'
const VERDE_CLARO = '#2E7D32'
const BORDE = '#DCE5DF'
const entrar = keyframes`from { opacity: 0; transform: translate3d(0, 8px, 0) } to { opacity: 1; transform: none }`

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
    '/ambiente': 'Registrar temperatura y humedad',
    '/cuarentena': 'Lotes separados y devoluciones',
    '/control-especial': 'Libro oficial de medicamentos',
    '/historial': 'Movimientos de inventario',
    '/ajustes': 'Conteos y ajustes de stock',
    '/catalogo': 'Productos de la farmacia',
    '/usuarios': 'Equipo y configuración',
  }
  const visibles = tareas.slice(0, 3)
  const hayAlgo = tareas.length > 0 || porVencer.length > 0
  const tarjeta = { bgcolor: '#fff', border: `1px solid ${BORDE}`, borderRadius: 3, boxShadow: '0 1px 2px rgba(8,43,34,.06)' }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 720, mx: 'auto', pb: 2 }}>
      {/* Saludo */}
      <Box component="header" sx={{ bgcolor: VERDE, color: '#fff', borderRadius: 3, px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3.5 }, animation: `${entrar} .3s ease both` }}>
        <Typography component="span" sx={{ display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: '#A5D6A7' }}>{fechaLarga()}</Typography>
        <Typography component="h1" sx={{ mt: .75, color: '#fff', fontSize: { xs: 26, md: 32 }, fontWeight: 500, letterSpacing: '-.01em', lineHeight: 1.15 }}>
          {saludo}, {usuario.nombre.split(' ')[0]}
        </Typography>
        <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', gap: .75, fontSize: 15, color: '#C8E6C9' }}>
          {hayAlgo ? <ErrorOutlineRounded sx={{ fontSize: 20, color: '#FFD54F' }} /> : <CheckCircleRounded sx={{ fontSize: 20 }} />}
          {hayAlgo ? 'Tienes cosas por revisar hoy' : 'Todo al día, no hay nada pendiente'}
        </Box>
      </Box>

      {/* Pendientes */}
      {hayAlgo && (
        <Box component="section" aria-label="Pendientes de hoy" sx={{ animation: `${entrar} .3s ease .05s both` }}>
          <Typography component="h2" sx={{ mb: 1.25, fontSize: 18, fontWeight: 600, color: VERDE }}>Pendiente de hoy</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {visibles.map((t) => (
              <Box key={t.clave} sx={{ ...tarjeta, p: 2 }}>
                <Typography sx={{ fontSize: 16.5, fontWeight: 600, lineHeight: 1.3 }}>{t.titulo}</Typography>
                <Typography sx={{ mt: .5, fontSize: 14.5, color: 'text.secondary', lineHeight: 1.4 }}>{t.detalle}</Typography>
                {t.atraso > 0 && <Chip size="small" color="warning" variant="outlined" label={`Atrasado ${t.atraso} ${t.atraso === 1 ? 'día' : 'días'}`} sx={{ mt: 1, fontWeight: 600 }} />}
                {t.accion && (
                  t.accion.ruta
                    ? <Button component={RouterLink} to={t.accion.ruta} variant="contained" fullWidth size="large" sx={{ mt: 1.75, minHeight: 48, fontSize: 16, fontWeight: 600, bgcolor: VERDE_CLARO, '&:hover': { bgcolor: VERDE } }}>{t.accion.texto}</Button>
                    : <Button onClick={t.accion.onClick} variant="contained" fullWidth size="large" sx={{ mt: 1.75, minHeight: 48, fontSize: 16, fontWeight: 600, bgcolor: VERDE_CLARO, '&:hover': { bgcolor: VERDE } }}>{t.accion.texto}</Button>
                )}
              </Box>
            ))}
            {tareas.length > 3 && (
              <Button onClick={() => setHoja('tareas')} variant="outlined" fullWidth size="large" sx={{ minHeight: 48, fontSize: 15.5, color: VERDE, borderColor: BORDE }}>Ver las {tareas.length} tareas</Button>
            )}
            {porVencer.length > 0 && (
              <ButtonBase onClick={() => setHoja('vencer')} sx={{ ...tarjeta, p: 2, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left', width: '100%', borderColor: '#F0D58A', bgcolor: '#FFFBEF' }}>
                <EventBusyRounded sx={{ fontSize: 28, color: '#B26A00' }} />
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 16.5, fontWeight: 600 }}>{porVencer.length} {porVencer.length === 1 ? 'lote por vencer' : 'lotes por vencer'}</Typography>
                  <Typography sx={{ fontSize: 14.5, color: 'text.secondary' }}>Vencen en {aviso} días o menos</Typography>
                </Box>
                <ChevronRightRounded sx={{ color: '#8A7A4A' }} />
              </ButtonBase>
            )}
          </Box>
        </Box>
      )}

      {/* Otras secciones */}
      {otras.length > 0 && (
        <Box component="section" aria-label="Otras secciones" sx={{ animation: `${entrar} .3s ease .1s both` }}>
          <Typography component="h2" sx={{ mb: 1.25, fontSize: 18, fontWeight: 600, color: VERDE }}>Otras secciones</Typography>
          <Box sx={{ ...tarjeta, overflow: 'hidden' }}>
            {otras.map((it, n) => (
              <ButtonBase
                key={it.ruta}
                component={RouterLink}
                to={it.ruta}
                sx={{
                  display: 'flex', width: '100%', alignItems: 'center', gap: 2, px: 2, py: 1.75, minHeight: 72, textAlign: 'left',
                  borderTop: n ? `1px solid ${BORDE}` : 'none', color: 'text.primary',
                  '&:hover': { bgcolor: '#F4F8F5' }, '&:active': { bgcolor: '#E8F2EA' },
                }}
              >
                <Box sx={{ display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: '50%', bgcolor: '#E8F5E9', color: VERDE_CLARO, flex: 'none' }}>
                  {cloneElement(it.icono as ReactElement<{ size?: number }>, { size: 24 })}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography component="span" sx={{ display: 'block', fontSize: 17, fontWeight: 600, lineHeight: 1.25 }}>{it.etiqueta}</Typography>
                  <Typography component="span" sx={{ display: 'block', mt: .25, fontSize: 14.5, color: 'text.secondary' }}>{descripcion[it.ruta] ?? ''}</Typography>
                </Box>
                <ChevronRightRounded sx={{ color: '#8FA396', flex: 'none' }} />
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
