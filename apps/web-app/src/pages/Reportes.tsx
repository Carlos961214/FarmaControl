import { useMemo, useState } from 'react'
import * as api from '../api/store'
import { Indicadores, Panel, Tag, Vacio } from '../components/ui'
import { cop, diasRestantes, fecha, hoyISO, sumarDias } from '../utils/formato'
import { descargarCSV, descargarPDF } from '../utils/exportar'
import { useMovil } from '../utils/useMovil'
import { CabeceraSeccion, MenuSecciones, useSeccion } from '../components/Secciones'
import { IcAlerta, IcCaja, IcDescargar, IcHistorial } from '../components/iconos'
import BarChartOutlined from '@mui/icons-material/BarChartOutlined'

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

/** Día local YYYY-MM-DD de una fecha ISO (las ventas se agrupan por el día de la droguería, no por UTC). */
function diaLocal(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Barras({ datos, formato = (n: number) => String(n) }: { datos: { etiqueta: string; valor: number; nota?: string }[]; formato?: (n: number) => string }) {
  const max = Math.max(1, ...datos.map((d) => d.valor))
  // Con muchos días no caben todas las etiquetas: se muestra una cada cinco, el día de hoy y el valor más alto
  const denso = datos.length > 10
  const iMax = datos.findIndex((d) => d.valor === max)
  const ultimo = datos.length - 1
  return (
    <div className={`rp-barras${denso ? ' denso' : ''}`} role="img" aria-label="Gráfico de barras">
      {datos.map((d, i) => {
        const verEtiqueta = !denso || i === ultimo || (i % 5 === 0 && ultimo - i >= 3)
        const verValor = !denso || i === iMax || i === ultimo
        return (
          <div key={d.etiqueta} className="rp-col">
            <span className="rp-val">{d.valor && verValor ? formato(d.valor) : ''}</span>
            <div className="rp-bar" style={{ height: `${Math.max(2, (d.valor / max) * 100)}%` }} />
            <span className="rp-et">{verEtiqueta ? d.etiqueta : ''}</span>
            {!denso && d.nota && <span className="rp-nota">{d.nota}</span>}
          </div>
        )
      })}
    </div>
  )
}

export default function Reportes() {
  const db = api.useDb()
  const [rango, setRango] = useState<7 | 30>(7)
  const hoy = hoyISO()
  const movil = useMovil()
  const sec = useSeccion()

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

  if (movil) {
    const periodo = (
        <div className="tabs" role="tablist" aria-label="Periodo">
          <a role="tab" aria-selected={rango === 7} className={rango === 7 ? 'on' : ''} onClick={() => setRango(7)}>7 días</a>
          <a role="tab" aria-selected={rango === 30} className={rango === 30 ? 'on' : ''} onClick={() => setRango(30)}>30 días</a>
        </div>
    )
    const secciones: Record<string, { titulo: string; detalle: string; contenido: React.ReactNode }> = {
      ventas: { titulo: 'Ventas por día', detalle: 'Total vendido en pesos', contenido: <>{periodo}<div className="m-card" style={{ padding: 16, marginTop: 12 }}>
          <Barras datos={datos.porDia.map(([iso, d]) => ({ etiqueta: etiquetaDia(iso), valor: d.total, nota: iso === hoy ? 'hoy' : undefined }))} formato={(n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))} />
        </div></> },
      top: { titulo: 'Lo que más se vende', detalle: 'Cajas vendidas en el periodo', contenido: <>{periodo}<div className="m-card" style={{ padding: 16, marginTop: 12 }}>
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
        </div></> },
      vencer: { titulo: 'Próximos a vencer', detalle: 'Lotes con cajas, del más urgente al menos', contenido: <div className="m-card" style={{ padding: 16 }}>
          {porVencer.length === 0 ? <Vacio>No hay lotes por vencer pronto.</Vacio> : (
            <div className="rp-lista">
              {porVencer.slice(0, 8).map(({ l, dias, p }) => (
                <div key={l.id}><span>{p?.nombreComercial} <small className="mono">{l.codigo}</small></span><Tag tono={dias <= 0 ? 'ba' : dias <= 30 ? 'wa' : 'mu'}>{dias <= 0 ? 'vencido' : `${dias} días`}</Tag></div>
              ))}
            </div>
          )}
        </div> },
      bajo: { titulo: 'Stock bajo', detalle: 'Por debajo del mínimo', contenido: <div className="m-card" style={{ padding: 16 }}>
          {stockBajo.length === 0 ? <Vacio>Todo el stock está por encima del mínimo.</Vacio> : (
            <div className="rp-lista">
              {stockBajo.slice(0, 8).map(({ p, n }) => (
                <div key={p.id}><span>{p.nombreComercial}</span><Tag tono={n === 0 ? 'ba' : 'wa'}>{n} {n === 1 ? 'caja' : 'cajas'}</Tag></div>
              ))}
            </div>
          )}
        </div> },
      descargas: { titulo: 'Descargas', detalle: 'Excel y PDF para llevar o imprimir', contenido: <div className="m-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="b s sm" onClick={() => descargarCSV(`ventas-${hoy}`, ['Comprobante', 'Fecha', 'Medio de pago', 'Cajas', 'Total'], filasVentas())}>Ventas (Excel)</button>
        <button type="button" className="b s sm" disabled={!porVencer.length} onClick={() => descargarCSV(`por-vencer-${hoy}`, ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], filasVencer())}>Por vencer (Excel)</button>
        <button type="button" className="b s sm" disabled={!porVencer.length} onClick={() => void descargarPDF(`por-vencer-${hoy}.pdf`, { titulo: 'Lotes próximos a vencer', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoy)}`, encabezados: ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], anchos: [3, 1.5, 1.3, 0.8, 0.8], filas: filasVencer() })}>Por vencer (PDF)</button>
      </div> },
    }
    const abierta = sec.actual ? secciones[sec.actual] : undefined
    return (
      <div>
        {abierta ? <><CabeceraSeccion titulo={abierta.titulo} detalle={abierta.detalle} volver={sec.volver} />{abierta.contenido}</> : (
          <>
            <div className="hd"><div><h1 className="t-barra">Reportes</h1><p className="t-sobra">Cómo van las ventas, qué se vende más y qué hay que vigilar.</p></div></div>
      <Indicadores items={[
        { etiqueta: 'Ventas de hoy', valor: cop(datos.hoyV.total), nota: `${datos.hoyV.n} ${datos.hoyV.n === 1 ? 'venta' : 'ventas'}` },
        { etiqueta: `Últimos ${rango} días`, valor: cop(datos.total), nota: `${datos.nVentas} ${datos.nVentas === 1 ? 'venta' : 'ventas'}` },
        { etiqueta: 'Por vencer', valor: porVencer.length, nota: `en ${db.configuracion.diasAvisoVencimiento} días o menos` },
        { etiqueta: 'Stock bajo', valor: stockBajo.length, nota: 'productos' },
      ]} />

            <MenuSecciones onElegir={sec.abrir} items={[
              { id: 'ventas', titulo: 'Ventas por día', detalle: `Últimos ${rango} días · ${cop(datos.total)}`, icono: <BarChartOutlined /> },
              { id: 'top', titulo: 'Lo que más se vende', detalle: datos.top[0] ? `Primero: ${datos.top[0].producto}` : 'Todavía no hay ventas', icono: <IcCaja /> },
              { id: 'vencer', titulo: 'Próximos a vencer', detalle: `${porVencer.length} ${porVencer.length === 1 ? 'lote' : 'lotes'} en ${db.configuracion.diasAvisoVencimiento} días o menos`, icono: <IcHistorial /> },
              { id: 'bajo', titulo: 'Stock bajo', detalle: `${stockBajo.length} ${stockBajo.length === 1 ? 'producto' : 'productos'} bajo el mínimo`, icono: <IcAlerta /> },
              { id: 'descargas', titulo: 'Descargas', detalle: 'Excel y PDF', icono: <IcDescargar /> },
            ]} />
          </>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="hd">
        <div>
          <h1 className="t-barra">Reportes</h1>
          <p className="t-sobra">Cómo van las ventas, qué se vende más y qué hay que vigilar. Se calcula con los datos de este equipo.</p>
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
