import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Snackbar } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError } from '../api/types'
import { Encabezado, Indicadores, Mono, Panel, Tag, Tile, Vacio, Vence } from '../components/ui'
import { IcCaja, IcChequeo, IcChevronDerecha, IcEscanear } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, fechaLarga, hora, hoyISO, toISODate } from '../utils/formato'

export default function Inicio() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyISO()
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

  return (
    <>
      <Encabezado
        antetitulo={fechaLarga()}
        titulo={`${saludo}, ${usuario.nombre.split(' ')[0]}`}
        acciones={usuario.rol !== 'regente' && (
          <>
            <RouterLink className="b s" to="/entrada"><IcCaja size={16} />Registrar entrada</RouterLink>
            <RouterLink className="b p" to="/vender"><IcEscanear size={16} />Vender</RouterLink>
            <Snackbar open={!!mensaje} autoHideDuration={3500} onClose={() => setMensaje(null)} message={mensaje} />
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
