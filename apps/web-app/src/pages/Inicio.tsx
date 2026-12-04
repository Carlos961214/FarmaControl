import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Snackbar } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { DiasChip, Encabezado, Indicadores, KpiMovil, Mono, Panel, Tag, Tile, Vacio, Vence } from '../components/ui'
import { IcCaja, IcChequeo, IcChevronDerecha, IcCuarentena, IcEscanear, IcHistorial, IcInventario, IcReloj } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, fechaLarga, hora, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.usaNevera)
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
  const puedeVender = usuario.rol !== 'regente'
  const aviso = db.configuracion.diasAvisoVencimiento

  if (movil) {
    return (
      <>
        <section className="m-hero">
          <span className="ey">{fechaLarga()}</span>
          <h1>{saludo}, {usuario.nombre.split(' ')[0]}</h1>
        </section>

        {puedeVender && (
          <div className="m-acc">
            <RouterLink to="/vender" className="m-acc-b p">
              <span className="m-acc-ic"><IcEscanear size={22} /></span>
              <span><b>Vender</b><small>Escanea y cobra</small></span>
            </RouterLink>
            <RouterLink to="/entrada" className="m-acc-b">
              <span className="m-acc-ic"><IcCaja size={22} /></span>
              <span><b>Entrada</b><small>Recibir mercancía</small></span>
            </RouterLink>
          </div>
        )}

        <div className="m-kpis">
          <KpiMovil icono={<IcInventario size={18} />} etiqueta="Cajas en inventario" valor={totalCajas} nota={`${activos.length} productos`} ruta="/inventario" />
          <KpiMovil icono={<IcReloj size={18} />} tono="wa" etiqueta={`Vencen en ≤ ${aviso} días`} valor={porVencer.length} nota={porVencer.length ? `${porVencer.length === 1 ? 'Lote' : 'Lotes'} ${porVencer.map((l) => l.codigo).join(', ')}` : 'Ninguno'} ruta="/inventario?filtro=con_aviso" />
          <KpiMovil icono={<IcCuarentena size={18} />} tono="ba" etiqueta="En cuarentena" valor={cuarentena.length} nota={cuarentena.map((l) => l.codigo).join(', ') || 'Ninguno'} ruta="/inventario?filtro=en_cuarentena" />
          <KpiMovil icono={<IcHistorial size={18} />} tono="in" etiqueta="Salidas hoy" valor={salidasHoy} nota="0 fuera de FEFO" ruta="/historial" />
        </div>

        <section className="m-sec">
          <div className="m-sec-h">
            <div><h2>Por hacer hoy</h2><p>Tareas que te asigna el sistema</p></div>
            {tareas.length > 0 && <span className="m-badge">{tareas.length}</span>}
          </div>
          {tareas.length === 0 ? (
            <div className="m-vacio"><IcChequeo size={22} /><span>No tienes tareas pendientes.</span></div>
          ) : (
            <div className="m-card m-list">
              {tareas.map((t) => (
                <div key={t.clave} className="m-task">
                  <div className="m-row">
                    <Tile texto={t.inicial} />
                    <div className="m-row-tx">
                      <b>{t.titulo}</b>
                      <small>{t.detalle}</small>
                    </div>
                  </div>
                  {t.atraso > 0 && <Tag tono="wa">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
                  {t.accion && (t.accion.ruta
                    ? <RouterLink className="b p m-full" to={t.accion.ruta}>{t.accion.texto}<IcChevronDerecha size={16} /></RouterLink>
                    : <button type="button" className="b p m-full" onClick={t.accion.onClick}><IcChequeo size={16} />{t.accion.texto}</button>)}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="m-sec">
          <div className="m-sec-h">
            <div><h2>Próximos a vencer</h2><p>Aviso desde {aviso} días · cuarentena a los {db.configuracion.diasCuarentena}</p></div>
            <RouterLink className="m-link" to="/inventario?filtro=con_aviso">Ver todo<IcChevronDerecha size={14} /></RouterLink>
          </div>
          {porVencer.length === 0 ? (
            <div className="m-vacio"><IcChequeo size={22} /><span>Ningún lote vence pronto.</span></div>
          ) : (
            <div className="m-card m-list">
              {porVencer.map((l) => {
                const p = api.producto(l.productoId)
                return (
                  <RouterLink key={l.id} to={`/inventario?q=${encodeURIComponent(p.nombreComercial)}`} className="m-row m-tap">
                    <Tile texto={p.nombreComercial} />
                    <div className="m-row-tx">
                      <b>{p.nombreComercial}</b>
                      <small>Lote <span className="mono">{l.codigo}</span> · {l.cantidad} cajas</small>
                    </div>
                    <div className="m-row-end">
                      <DiasChip lote={l} />
                      <small>{fecha(l.fechaVencimiento)}</small>
                    </div>
                  </RouterLink>
                )
              })}
            </div>
          )}
        </section>

        <section className="m-sec">
          <div className="m-sec-h"><div><h2>Actividad de hoy</h2></div></div>
          {actividad.length === 0 ? (
            <div className="m-vacio"><IcHistorial size={22} /><span>Todavía no hay movimientos hoy.</span></div>
          ) : (
            <div className="m-card m-list">
              {actividad.map((m) => {
                const l = api.lote(m.loteId)
                const p = api.producto(l.productoId)
                return (
                  <div key={m.id} className="m-row">
                    <span className="m-hora mono">{hora(m.fecha)}</span>
                    <div className="m-row-tx">
                      <b>{api.etiquetaMovimiento[m.tipo]} · {p.nombreComercial}</b>
                      <small>{Math.abs(m.cantidad)} cajas de {l.codigo}{m.documento ? ` · ${m.documento}` : ''} · {api.usuario(m.usuarioId)?.nombre.split(' ')[0]}</small>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
        {snackbar}
      </>
    )
  }

  return (
    <>
      <Encabezado
        antetitulo={fechaLarga()}
        titulo={`${saludo}, ${usuario.nombre.split(' ')[0]}`}
        acciones={usuario.rol !== 'regente' && (
          <>
            <RouterLink className="b s" to="/entrada"><IcCaja size={16} />Registrar entrada</RouterLink>
            <RouterLink className="b p" to="/vender"><IcEscanear size={16} />Vender</RouterLink>
            {snackbar}
          </>
        )}
      />

      <Indicadores
        items={[
          { etiqueta: 'Cajas en inventario', valor: totalCajas, nota: `${activos.length} productos` },
          { etiqueta: `Lotes que vencen en ${db.configuracion.diasAvisoVencimiento} días o menos`, valor: porVencer.length, nota: porVencer.map((l) => l.codigo).join(' y ') || 'Ninguno' },
          { etiqueta: 'Lotes en cuarentena', valor: cuarentena.length, nota: cuarentena.map((l) => `${l.codigo}${l.separadoEn ? '' : ' · sin separar'}`).join(', ') || 'Ninguno' },
          { etiqueta: 'Salidas hoy', valor: salidasHoy, nota: '0 fuera de FEFO' },
        ]}
      />

      <div className="col2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Panel titulo="Por hacer hoy" subtitulo="Tareas que te asigna el sistema" sinPadding>
            {tareas.length === 0 && <Vacio>No tienes tareas pendientes.</Vacio>}
            {tareas.map((t) => (
              <div key={t.clave} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', flexWrap: 'wrap' }}>
                <Tile texto={t.inicial} />
                <div style={{ flex: 1, minWidth: 200 }}>
                  <b style={{ fontWeight: 500 }}>{t.titulo}</b>
                  <div className="mu" style={{ fontSize: 12.5 }}>{t.detalle}</div>
                </div>
                {t.atraso > 0 && <Tag tono="wa">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
                {t.accion && (t.accion.ruta
                  ? <RouterLink className="b s sm" to={t.accion.ruta}>{t.accion.texto}</RouterLink>
                  : <button type="button" className="b s sm" onClick={t.accion.onClick}><IcChequeo size={15} />{t.accion.texto}</button>)}
              </div>
            ))}
          </Panel>

          <Panel
            titulo="Próximos a vencer"
            subtitulo={`Aviso desde ${db.configuracion.diasAvisoVencimiento} días · cuarentena a los ${db.configuracion.diasCuarentena}`}
            acciones={<RouterLink className="b g sm" to="/inventario?filtro=con_aviso">Ver inventario<IcChevronDerecha size={14} /></RouterLink>}
            sinPadding
          >
            {porVencer.length === 0 ? <Vacio>Ningún lote vence pronto.</Vacio> : (
              <div className="tbl">
                <table className="tarj">
                  <thead>
                    <tr><th>Producto</th><th>Lote</th><th>Vence</th><th>Días</th><th className="r">Cajas</th></tr>
                  </thead>
                  <tbody>
                    {porVencer.map((l) => {
                      const p = api.producto(l.productoId)
                      return (
                        <tr key={l.id}>
                          <td><div className="pc"><Tile texto={p.nombreComercial} /><b>{p.nombreComercial}</b></div></td>
                          <td className="mono" data-label="Lote">{l.codigo}</td>
                          <td data-label="Vence">{fecha(l.fechaVencimiento)}</td>
                          <td className="full" data-label="Tiempo restante"><Vence lote={l} /></td>
                          <td className="r" data-label="Cajas">{l.cantidad}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel titulo="Actividad de hoy" sinPadding>
          <div style={{ padding: '6px 18px 14px' }}>
            {actividad.length === 0 && <Vacio>Todavía no hay movimientos hoy.</Vacio>}
            {actividad.map((m, i) => {
              const l = api.lote(m.loteId)
              const p = api.producto(l.productoId)
              return (
                <div key={m.id} style={{ display: 'flex', gap: 12, padding: '10px 0', borderBottom: i === actividad.length - 1 ? 'none' : '1px solid var(--bd2)' }}>
                  <span className="mono mu" style={{ width: 42 }}>{hora(m.fecha)}</span>
                  <div>
                    <b style={{ fontWeight: 500 }}>{api.etiquetaMovimiento[m.tipo]} · {p.nombreComercial}</b>
                    <div className="mu" style={{ fontSize: 12.5 }}>
                      {Math.abs(m.cantidad)} cajas de {l.codigo}{m.documento ? ` · ${m.documento}` : ''} · {api.usuario(m.usuarioId)?.nombre.split(' ')[0]}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>
    </>
  )
}

/** Lecturas de temperatura y humedad que faltan hoy en la jornada actual (y la mañana, si ya es tarde). */
function useLecturasPendientes(hoy: string, usaNevera: boolean): string[] {
  const [pendientes, setPendientes] = useState<string[]>([])
  useEffect(() => {
    let vigente = true
    const revisar = () => {
      // Un día de margen: el día del servidor (Colombia) y el del dispositivo pueden diferir
      api.registrosAmbientales(sumarDias(hoy, -1), hoy)
        .then(({ registros: todos }) => {
          if (!vigente) return
          const registros = todos.filter((r) => toISODate(new Date(r.fecha)) === hoy)
          const hora = new Date().getHours()
          const jornadas: ('manana' | 'tarde')[] = hora < 12 ? ['manana'] : ['manana', 'tarde']
          const areas: ('ambiente' | 'nevera')[] = usaNevera ? ['ambiente', 'nevera'] : ['ambiente']
          const de = (iso: string) => (new Date(iso).getHours() < 12 ? 'manana' : 'tarde')
          const faltan: string[] = []
          for (const j of jornadas) {
            for (const a of areas) {
              if (!registros.some((r) => r.area === a && de(r.fecha) === j)) faltan.push(`${a === 'nevera' ? 'la nevera' : 'el ambiente'} en la ${j === 'manana' ? 'mañana' : 'tarde'}`)
            }
          }
          setPendientes(faltan)
        })
        .catch(() => { if (vigente) setPendientes([]) })
    }
    revisar()
    const id = window.setInterval(revisar, 10 * 60 * 1000)
    return () => { vigente = false; window.clearInterval(id) }
  }, [hoy, usaNevera])
  return pendientes
}
