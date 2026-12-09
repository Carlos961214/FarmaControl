import { useMemo, useState } from 'react'
import * as api from '../api/store'
import { Indicadores, Panel, Tag, Vacio } from '../components/ui'
import { cop, diasRestantes, fecha, hoyISO, sumarDias } from '../utils/formato'
import { descargarCSV, descargarPDF } from '../utils/exportar'

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

/** Día local YYYY-MM-DD de una fecha ISO (las ventas se agrupan por el día de la droguería, no por UTC). */
function diaLocal(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Barras({ datos, formato = (n: number) => String(n) }: { datos: { etiqueta: string; valor: number; nota?: string }[]; formato?: (n: number) => string }) {
  const max = Math.max(1, ...datos.map((d) => d.valor))
  return (
    <div className="rp-barras" role="img" aria-label="Gráfico de barras">
      {datos.map((d) => (
        <div key={d.etiqueta} className="rp-col">
          <span className="rp-val">{d.valor ? formato(d.valor) : ''}</span>
          <div className="rp-bar" style={{ height: `${Math.max(2, (d.valor / max) * 100)}%` }} />
          <span className="rp-et">{d.etiqueta}</span>
          {d.nota && <span className="rp-nota">{d.nota}</span>}
        </div>
      ))}
    </div>
  )
}

export default function Reportes() {
  const db = api.useDb()
  const [rango, setRango] = useState<7 | 30>(7)
  const hoy = hoyISO()

  const datos = useMemo(() => {
    const desde = sumarDias(hoy, -(rango - 1))
    const ventas = db.ventas.filter((v) => diaLocal(v.fecha) >= desde)
    const porDia = new Map<string, { n: number; total: number }>()
    for (let i = 0; i < rango; i++) porDia.set(sumarDias(desde, i), { n: 0, total: 0 })
    const porProducto = new Map<string, { cajas: number; total: number }>()
    for (const v of ventas) {
      const d = porDia.get(diaLocal(v.fecha))
      if (d) { d.n++; d.total += v.total }
      for (const det of v.detalles) {
        const a = porProducto.get(det.productoId) ?? { cajas: 0, total: 0 }
        a.cajas += det.cantidad
        a.total += det.subtotal
        porProducto.set(det.productoId, a)
      }
    }
    const top = [...porProducto]
      .map(([pid, v]) => ({ producto: db.productos.find((p) => p.id === pid)?.nombreComercial ?? 'Producto', ...v }))
      .sort((a, b) => b.cajas - a.cajas)
      .slice(0, 6)
    const hoyV = porDia.get(hoy) ?? { n: 0, total: 0 }
    const total = [...porDia.values()].reduce((s, d) => s + d.total, 0)
    return { porDia: [...porDia], top, hoyV, total, nVentas: ventas.length }
  }, [db.ventas, db.productos, rango, hoy])

  const porVencer = useMemo(() => db.lotes
    .filter((l) => l.cantidad > 0 && l.estado !== 'agotado')
    .map((l) => ({ l, dias: diasRestantes(l.fechaVencimiento), p: db.productos.find((p) => p.id === l.productoId) }))
    .filter((x) => x.dias <= db.configuracion.diasAvisoVencimiento)
    .sort((a, b) => a.dias - b.dias), [db.lotes, db.productos, db.configuracion.diasAvisoVencimiento])

  const stockBajo = useMemo(() => db.productos
    .filter((p) => p.activo)
    .map((p) => ({ p, n: api.lotesDe(p.id).filter((l) => l.estado === 'disponible' && !l.retenido).reduce((s, l) => s + l.cantidad, 0) }))
    .filter((x) => x.n <= (x.p.stockMinimo ?? db.configuracion.stockMinimoDefecto))
    .sort((a, b) => a.n - b.n), [db.productos, db.lotes, db.configuracion.stockMinimoDefecto]) // eslint-disable-line react-hooks/exhaustive-deps -- lotesDe depende de db.lotes

  const etiquetaDia = (iso: string) => rango === 7 ? DIAS_SEMANA[new Date(`${iso}T12:00:00`).getDay()] : iso.slice(8)

  const filasVencer = () => porVencer.map(({ l, dias, p }) => [p?.nombreComercial ?? '', l.codigo, fecha(l.fechaVencimiento), dias, l.cantidad])
  const filasVentas = () => db.ventas.map((v) => [v.numero || 'pendiente', fecha(v.fecha), v.medioPago, v.detalles.reduce((s, d) => s + d.cantidad, 0), v.total])

  return (
    <div>
      <div className="hd">
        <div>
          <h1>Reportes</h1>
          <p>Cómo van las ventas, qué se vende más y qué hay que vigilar. Se calcula con los datos del teléfono.</p>
        </div>
      </div>

      <div className="no-print rp-acc">
        <div className="tabs" role="tablist" aria-label="Periodo">
          <a role="tab" aria-selected={rango === 7} className={rango === 7 ? 'on' : ''} onClick={() => setRango(7)}>7 días</a>
          <a role="tab" aria-selected={rango === 30} className={rango === 30 ? 'on' : ''} onClick={() => setRango(30)}>30 días</a>
        </div>
        <button type="button" className="b s sm" onClick={() => descargarCSV(`ventas-${hoy}`, ['Comprobante', 'Fecha', 'Medio de pago', 'Cajas', 'Total'], filasVentas())}>Ventas (Excel)</button>
        <button type="button" className="b s sm" disabled={!porVencer.length} onClick={() => descargarCSV(`por-vencer-${hoy}`, ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], filasVencer())}>Por vencer (Excel)</button>
        <button type="button" className="b s sm" disabled={!porVencer.length} onClick={() => void descargarPDF(`por-vencer-${hoy}.pdf`, { titulo: 'Lotes próximos a vencer', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoy)}`, encabezados: ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], anchos: [3, 1.5, 1.3, 0.8, 0.8], filas: filasVencer() })}>Por vencer (PDF)</button>
      </div>

      <Indicadores items={[
        { etiqueta: 'Ventas de hoy', valor: cop(datos.hoyV.total), nota: `${datos.hoyV.n} ${datos.hoyV.n === 1 ? 'venta' : 'ventas'}` },
        { etiqueta: `Últimos ${rango} días`, valor: cop(datos.total), nota: `${datos.nVentas} ${datos.nVentas === 1 ? 'venta' : 'ventas'}` },
        { etiqueta: 'Por vencer', valor: porVencer.length, nota: `en ${db.configuracion.diasAvisoVencimiento} días o menos` },
        { etiqueta: 'Stock bajo', valor: stockBajo.length, nota: 'productos' },
      ]} />

      <div className="rp-grid">
        <Panel titulo="Ventas por día" subtitulo="Total vendido en pesos">
          <Barras datos={datos.porDia.map(([iso, d]) => ({ etiqueta: etiquetaDia(iso), valor: d.total, nota: iso === hoy ? 'hoy' : undefined }))} formato={(n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))} />
        </Panel>
        <Panel titulo="Lo que más se vende" subtitulo="Cajas vendidas en el periodo">
          {datos.top.length === 0 ? <Vacio>Todavía no hay ventas en este periodo.</Vacio> : (
            <div className="rp-top">
              {datos.top.map((t, i) => (
                <div key={t.producto} className="rp-fila">
                  <span className="rp-n">{i + 1}</span>
                  <span className="rp-nom">{t.producto}</span>
                  <div className="rp-pista"><div style={{ width: `${(t.cajas / datos.top[0].cajas) * 100}%` }} /></div>
                  <b>{t.cajas}</b>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="rp-grid">
        <Panel titulo="Próximos a vencer" subtitulo="Lotes con cajas, del más urgente al menos">
          {porVencer.length === 0 ? <Vacio>No hay lotes por vencer pronto.</Vacio> : (
            <div className="rp-lista">
              {porVencer.slice(0, 8).map(({ l, dias, p }) => (
                <div key={l.id}><span>{p?.nombreComercial} <small className="mono">{l.codigo}</small></span><Tag tono={dias <= 0 ? 'ba' : dias <= 30 ? 'wa' : 'mu'}>{dias <= 0 ? 'vencido' : `${dias} días`}</Tag></div>
              ))}
            </div>
          )}
        </Panel>
        <Panel titulo="Stock bajo" subtitulo="Por debajo del mínimo">
          {stockBajo.length === 0 ? <Vacio>Todo el stock está por encima del mínimo.</Vacio> : (
            <div className="rp-lista">
              {stockBajo.slice(0, 8).map(({ p, n }) => (
                <div key={p.id}><span>{p.nombreComercial}</span><Tag tono={n === 0 ? 'ba' : 'wa'}>{n} {n === 1 ? 'caja' : 'cajas'}</Tag></div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
