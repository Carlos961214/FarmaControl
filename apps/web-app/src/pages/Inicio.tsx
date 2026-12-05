import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Snackbar } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Mono, Tag, Tile, Vacio } from '../components/ui'
import { Hoja } from '../components/Hoja'
import { etiquetaGrupo, itemsNav } from '../layout/nav'
import { IcChequeo, IcChevronDerecha, IcCuarentena, IcHistorial, IcInventario, IcReloj } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, fechaLarga, hora, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from '../utils/jornadas'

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

  const datos: { id: 'vencer' | 'cuarentena' | 'actividad'; icono: React.ReactNode; etiqueta: string; valor: number; tono: string }[] = [
    { id: 'vencer', icono: <IcReloj size={18} />, etiqueta: 'Por vencer', valor: porVencer.length, tono: porVencer.length ? 'wa' : 'ok' },
    { id: 'cuarentena', icono: <IcCuarentena size={18} />, etiqueta: 'En cuarentena', valor: cuarentena.length, tono: cuarentena.length ? 'ba' : 'ok' },
    { id: 'actividad', icono: <IcHistorial size={18} />, etiqueta: 'Salidas hoy', valor: salidasHoy, tono: 'in' },
  ]

  return (
    <div className="ini">
      <section className="ini-hero">
        <span className="ey">{fechaLarga()}</span>
        <h1>{saludo}, {usuario.nombre.split(' ')[0]}</h1>
      </section>

      <button type="button" className={`ini-tareas${tareas.length ? ' hay' : ''}`} onClick={() => tareas.length && setHoja('tareas')} disabled={!tareas.length}>
        <span className="ini-tareas-ic">{tareas.length ? tareas.length : <IcChequeo size={20} />}</span>
        <span className="ini-tareas-tx">
          <b>{tareas.length ? `${tareas.length} ${tareas.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}` : 'Todo al día'}</b>
          <small>{tareas.length ? 'Toca para verlas y resolverlas' : 'No tienes tareas pendientes hoy'}</small>
        </span>
        {tareas.length > 0 && <IcChevronDerecha size={18} />}
      </button>

      <section aria-label="¿Qué quieres hacer?">
        <h2 className="ini-h">¿Qué quieres hacer?</h2>
        <div className="ini-grid">
          {principales.map((it) => (
            <RouterLink key={it.ruta} to={it.ruta} className={`ini-t${it.ruta === '/vender' ? ' p' : ''}`}>
              <span className="ini-ti">{it.icono}</span>
              <b>{it.etiqueta}</b>
              <small className={alerta(it.ruta) ? 'al' : ''}>{subtituloAcceso[it.ruta] ?? ''}</small>
            </RouterLink>
          ))}
          {restantes.length > 0 && (
            <button type="button" className="ini-t mas" onClick={() => setHoja('secciones')}>
              <span className="ini-ti"><span aria-hidden="true">⋯</span></span>
              <b>Más secciones</b>
              <small>{restantes.length} más</small>
            </button>
          )}
        </div>
      </section>

      <section aria-label="Resumen">
        <h2 className="ini-h">Resumen</h2>
        <div className="ini-datos">
          <RouterLink to="/inventario" className="ini-d">
            <span className="ini-di"><IcInventario size={18} /></span>
            <b>{totalCajas}</b><small>Cajas · {activos.length} productos</small>
          </RouterLink>
          {datos.map((d) => (
            <button key={d.id} type="button" className={`ini-d ${d.tono}`} onClick={() => setHoja(d.id)}>
              <span className="ini-di">{d.icono}</span>
              <b>{d.valor}</b><small>{d.etiqueta}</small>
            </button>
          ))}
        </div>
      </section>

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
    </div>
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
