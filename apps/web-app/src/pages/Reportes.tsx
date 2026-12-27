import { useMemo, useState } from 'react'
import * as api from '../api/store'
import { Link } from 'react-router-dom'
import { Encabezado, Filtros, Miniatura, Pildora, Tarjeta } from '../components/diseno'
import { cop, diasRestantes, fecha, hoyISO, sumarDias } from '../utils/formato'
import { descargarCSV, descargarPDF } from '../utils/exportar'
import { useMovil } from '../utils/useMovil'
import { IcDescargar } from '../components/iconos'

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

/** Día local YYYY-MM-DD de una fecha ISO (las ventas se agrupan por el día de la droguería, no por UTC). */
function diaLocal(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Barras({ datos }: { datos: { etiqueta: string; nombre: string; valor: number }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.valor))
  const [sobre, setSobre] = useState<number | null>(null)
  // Sin elegir ninguno se muestra el día que más vendió
  const i = sobre !== null && sobre < datos.length ? sobre : datos.reduce((m, d, k) => (d.valor > datos[m].valor ? k : m), 0)
  const denso = datos.length > 10
  return (
    <>
      <p role="status" className="d-sel">{datos[i].nombre}: {cop(datos[i].valor)}</p>
      <div className={denso ? 'd-barras denso' : 'd-barras'}>
        {datos.map((d, k) => (
          <button key={d.nombre} type="button" aria-label={`${d.nombre}: ${cop(d.valor)}`} aria-pressed={k === i} onClick={() => setSobre(k)} onMouseEnter={() => setSobre(k)}>
            <span style={{ height: `${Math.max(2, (d.valor / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <div className={denso ? 'd-ejes denso' : 'd-ejes'} aria-hidden="true">
        {datos.map((d, k) => <span key={d.nombre}>{!denso || k % 5 === 0 ? d.etiqueta : ''}</span>)}
      </div>
    </>
  )
}

export default function Reportes() {
  const db = api.useDb()
  const [rango, setRango] = useState<7 | 30>(7)
  const hoy = hoyISO()
  const movil = useMovil()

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
      .map(([pid, v]) => ({ id: pid, producto: db.productos.find((p) => p.id === pid)?.nombreComercial ?? 'Producto', ...v }))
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

  const barras = datos.porDia.map(([iso, d]) => ({ etiqueta: etiquetaDia(iso), nombre: rango === 7 ? etiquetaDia(iso) : fecha(iso).slice(0, 5), valor: d.total }))
  const cifras: [string, string, string][] = [
    ['Ventas de hoy', cop(datos.hoyV.total), `${datos.hoyV.n} ${datos.hoyV.n === 1 ? 'venta' : 'ventas'}`],
    [`Últimos ${rango} días`, cop(datos.total), 'en ventas'],
    ['Por vencer', `${porVencer.length} ${porVencer.length === 1 ? 'lote' : 'lotes'}`, `en ${db.configuracion.diasAvisoVencimiento} días o menos`],
    ['Stock bajo', `${stockBajo.length} ${stockBajo.length === 1 ? 'producto' : 'productos'}`, 'bajo el mínimo'],
  ]

  return (
    <>
      {movil
        ? <h1 className="t-barra solo-pc">Reportes</h1>
        : <Encabezado titulo="Reportes" bajada="Cómo van las ventas, qué se vende más y qué hay que vigilar." />}

      <div className="d-kpis">
        {cifras.map(([t, v, n]) => (
          <div key={t}><span>{t}</span><strong>{v}</strong><small>{n}</small></div>
        ))}
      </div>

      <div className="d-rejilla">
        <Tarjeta titulo="Ventas por día" nota={<Filtros etiqueta="Periodo" opciones={[['7', '7 días'], ['30', '30 días']]} valor={String(rango)} elegir={(v) => setRango(v === '7' ? 7 : 30)} />}>
          <Barras datos={barras} />
        </Tarjeta>
        <Tarjeta titulo="Lo que más se vende">
          {datos.top.length === 0 ? <p className="d-gris">Todavía no hay ventas en este periodo.</p> : (
            <ul className="d-top">
              {datos.top.map((t) => (
                <li key={t.id}>
                  <Miniatura producto={db.productos.find((p) => p.id === t.id)} size={48} />
                  <span>
                    <span className="f"><strong>{t.producto}</strong><span>{t.cajas} {t.cajas === 1 ? 'caja' : 'cajas'}</span></span>
                    <span className="pista" aria-hidden="true"><i style={{ width: `${(t.cajas / datos.top[0].cajas) * 100}%` }} /></span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <div className="d-rejilla arriba">
        <Tarjeta titulo="Próximos a vencer">
          {porVencer.length === 0 ? <p className="d-gris">No hay lotes por vencer pronto.</p> : (
            <ul className="d-vence">
              {porVencer.slice(0, 8).map(({ l, dias, p }) => (
                <li key={l.id}>
                  <Miniatura producto={p} size={52} />
                  <Link to={`/inventario?q=${encodeURIComponent(p?.nombreComercial ?? '')}`}>
                    <strong>{p?.nombreComercial}</strong>
                    <span>Lote {l.codigo}, {l.cantidad} {l.cantidad === 1 ? 'caja' : 'cajas'}</span>
                  </Link>
                  <Pildora tono={dias <= 30 ? 'ba' : dias <= 90 ? 'wa' : 'ok'}>{dias <= 0 ? 'Vencido' : `${dias} días`}</Pildora>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta titulo="Descargas">
          <button type="button" className="d-bt ancho" onClick={() => descargarCSV(`ventas-${hoy}`, ['Comprobante', 'Fecha', 'Medio de pago', 'Cajas', 'Total'], filasVentas())}><IcDescargar size={20} />Ventas (Excel)</button>
          <button type="button" className="d-bt ancho" disabled={!porVencer.length} onClick={() => descargarCSV(`por-vencer-${hoy}`, ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], filasVencer())}><IcDescargar size={20} />Por vencer (Excel)</button>
          <button type="button" className="d-bt ancho" disabled={!porVencer.length} onClick={() => void descargarPDF(`por-vencer-${hoy}.pdf`, { titulo: 'Lotes próximos a vencer', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoy)}`, encabezados: ['Producto', 'Lote', 'Vence', 'Días', 'Cajas'], anchos: [3, 1.5, 1.3, 0.8, 0.8], filas: filasVencer() })}><IcDescargar size={20} />Por vencer (PDF)</button>
        </Tarjeta>
      </div>
    </>
  )
}
