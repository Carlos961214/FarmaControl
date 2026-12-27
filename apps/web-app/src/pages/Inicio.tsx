import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, ButtonBase, Typography } from '@mui/material'
import { keyframes } from '@mui/material/styles'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import EventBusyRounded from '@mui/icons-material/EventBusyRounded'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Mono, Tag, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { IcChequeo, IcChevronDerecha } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, hoyISO, sumarDias, toISODate } from '../utils/formato'
import FranjasInicio from '../components/FranjasInicio'
import { apilar } from '../components/pila'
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
              .catch((error: unknown) => apilar((error as ApiError).message, { tono: 'mal' }))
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
        detalle: 'Faltante reportado en mostrador. Cuéntalo en Conteos.',
        atraso: 0,
        accion: { texto: 'Ir a conteos', ruta: '/conteos' },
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

  const aviso = db.configuracion.diasAvisoVencimiento
  const [hoja, setHoja] = useState<null | 'tareas' | 'vencer'>(null)

  const hayAlgo = tareas.length > 0 || porVencer.length > 0
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 760, mx: 'auto', width: '100%', pb: { xs: 0, md: 2 } }}>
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

      {/* Las secciones: franjas apiladas en el teléfono, tarjetas en el computador */}
      <FranjasInicio
        rol={usuario.rol}
        cuarentena={db.lotes.filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0).length}
        faltantes={db.faltantes.filter((f) => f.estado === 'abierto').length}
        pendientes={tareas.length + (porVencer.length ? 1 : 0)}
        verPendientes={() => setHoja('tareas')}
      />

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
