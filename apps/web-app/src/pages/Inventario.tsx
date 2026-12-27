import { useEffect, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import { useSearchParams } from 'react-router-dom'
import FotoProducto from '../components/FotoProducto'
import { infoFoto } from '../components/fotoInfo'
import * as api from '../api/store'
import type { Lote, Producto } from '../api/types'
import { DiasChip, EstadoLoteTag, Panel, Tag, Tile, Vacio, Vence } from '../components/ui'
import { IcBuscar, IcCerrar, IcChevronDerecha, IcChevronIzquierda, IcDescargar, IcDocumento, IcImprimir } from '../components/iconos'
import { cop, diasRestantes, fecha, fechaHora, hoyISO, iniciales, sumarDias } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { usePorTandas } from '../utils/porTandas'
import { descargarCSV, descargarPDF } from '../utils/exportar'

type Filtro = 'todos' | 'con_aviso' | 'en_cuarentena'

const principiosTexto = (p: Producto) =>
  p.principios.map((x) => `${x.nombre} ${String(x.concentracion).replace('.', ',')} ${x.unidad}`).join(' · ')

export default function Inventario() {
  const db = api.useDb()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filtro = (params.get('filtro') as Filtro) ?? 'todos'
  const movil = useMovil()
  const [kardex, setKardex] = useState<Producto | null>(null)

  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params)
    if (v) n.set(k, v)
    else n.delete(k)
    setParams(n, { replace: true })
  }

  const lotesVisibles = (p: Producto) => api.lotesFefo(p.id, true).filter((l) => l.cantidad > 0 || l.estado === 'vencido')
  const tieneAviso = (p: Producto) => lotesVisibles(p).some((l) => api.conAviso(l))
  const tieneCuarentena = (p: Producto) => lotesVisibles(p).some((l) => l.estado === 'cuarentena' || l.estado === 'vencido')

  const base = api.buscarProductos(q).filter((p) => p.activo)
  const productos = base.filter((p) => (filtro === 'con_aviso' ? tieneAviso(p) : filtro === 'en_cuarentena' ? tieneCuarentena(p) : true))
  const { limite, centinela } = usePorTandas(productos.length, `${q}|${filtro}`)
  const totalCajas = base.reduce((s, p) => s + api.stock(p.id).total, 0)

  /** Una fila por lote con cajas, en el orden en que deben salir (FEFO). */
  const filasInventario = () => productos.flatMap((p) => {
    const lotes = lotesVisibles(p)
    const base = [p.nombreComercial, p.principios.map((x) => x.nombre).join(' + '), p.registroInvima, p.laboratorio]
    return lotes.length
      ? lotes.map((l) => [...base, l.codigo, fecha(l.fechaVencimiento), diasRestantes(l.fechaVencimiento), l.cantidad, l.estado])
      : [[...base, '', '', '', 0, 'sin lotes']]
  })
  const encInventario = ['Producto', 'Principio activo', 'Registro INVIMA', 'Laboratorio', 'Lote', 'Vence', 'Días', 'Cajas', 'Estado']

  const pestanas: [Filtro, string, number][] = [
    ['todos', 'Todos', base.length],
    ['con_aviso', 'Con aviso', base.filter(tieneAviso).length],
    ['en_cuarentena', 'En cuarentena', base.filter(tieneCuarentena).length],
  ]

  const notasDe = (p: Producto) => {
    const s = api.stock(p.id)
    const notas: { t: string; tono: 'ba' | 'wa' }[] = []
    if (!p.aLaVenta) notas.push({ t: 'Apagado · no vender', tono: 'ba' })
    if (!p.invimaVigente) notas.push({ t: 'INVIMA no vigente', tono: 'ba' })
    if (s.disponibles === 0) notas.push({ t: '0 disponibles', tono: 'ba' })
    else if (s.disponibles < p.stockMinimo) notas.push({ t: `Stock bajo · mín. ${p.stockMinimo}`, tono: 'wa' })
    return notas
  }

  if (movil) {
    return (
      <>
        <section className="m-hero">
          <h1 className="t-barra">Inventario</h1>
          <p>{totalCajas} cajas en {base.length} productos</p>
        </section>

        <div className="m-filtros">
          <label className="m-search">
            <IcBuscar size={18} />
            <input
              type="search"
              value={q}
              placeholder="Producto, principio o lote"
              onChange={(e) => setParam('q', e.target.value)}
              aria-label="Filtrar inventario"
            />
            {q && <button type="button" aria-label="Limpiar" onClick={() => setParam('q', '')}><IcCerrar size={16} /></button>}
          </label>
          <div className="m-chips" role="tablist">
            {pestanas.map(([v, etiqueta, n]) => (
              <button key={v} type="button" role="tab" aria-selected={filtro === v} className={filtro === v ? 'on' : ''} onClick={() => setParam('filtro', v === 'todos' ? '' : v)}>
                {etiqueta}<span className="num">{n}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="m-leyenda" aria-label="Colores del tiempo restante">
          <span><i className="ok" />Más de {db.configuracion.diasAvisoVencimiento} d</span>
          <span><i className="wa" />Aviso ≤ {db.configuracion.diasAvisoVencimiento} d</span>
          <span><i className="ba" />Cuarentena ≤ {db.configuracion.diasCuarentena} d</span>
        </div>
        <div style={{ display: 'flex', gap: 8, margin: '0 0 12px' }}>
          <button type="button" className="b s sm" onClick={() => descargarCSV(`inventario-${hoyISO()}`, encInventario, filasInventario())}>Descargar Excel</button>
          <button type="button" className="b s sm" onClick={() => void descargarPDF(`inventario-${hoyISO()}.pdf`, { titulo: 'Inventario por lote', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoyISO())}`, encabezados: encInventario, anchos: [2.2, 2, 1.5, 1.5, 1, 1, 0.6, 0.6, 1], filas: filasInventario() })}>Descargar PDF</button>
        </div>

        {productos.length === 0 ? (
          <div className="m-vacio"><IcBuscar size={22} /><span>No hay productos con ese filtro.</span></div>
        ) : (
          <div className="m-prods">
            {productos.slice(0, limite).map((p) => {
              const st = api.stock(p.id)
              const lotes = lotesVisibles(p)
              const siguiente = api.lotesFefo(p.id)[0] ?? lotes[0]
              const notas = notasDe(p)
              return (
                <div key={p.id} role="button" tabIndex={0} className="m-prod" onClick={() => setKardex(p)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setKardex(p) } }} aria-label={`${p.nombreComercial}: ver lotes y kardex`}>
                  <div className="m-row">
                    {p.imagenUrl
                      ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} size={44} info={infoFoto(p)} />
                      : <Tile texto={p.nombreComercial} />}
                    <div className="m-row-tx">
                      <b>{p.nombreComercial}</b>
                      <small>{principiosTexto(p)}</small>
                    </div>
                    <IcChevronDerecha size={18} className="m-chev" />
                  </div>
                  {notas.length > 0 && (
                    <div className="m-tags">{notas.map((n) => <Tag key={n.t} tono={n.tono}>{n.t}</Tag>)}</div>
                  )}
                  {siguiente ? (
                    <div className="m-fefo">
                      <div>
                        <span>Sale primero (FEFO)</span>
                        <b><span className="mono">{siguiente.codigo}</span> · vence {fecha(siguiente.fechaVencimiento)}</b>
                        <small>{lotes.length} {lotes.length === 1 ? 'lote' : 'lotes'} en la farmacia</small>
                      </div>
                      <DiasChip lote={siguiente} />
                    </div>
                  ) : (
                    <div className="m-fefo vacio"><span>Sin lotes con existencias</span></div>
                  )}
                  <div className="m-stats">
                    <div><span>Disponibles</span><b className={st.disponibles === 0 ? 'neg' : undefined}>{st.disponibles}</b></div>
                    <div><span>Cuarentena</span><b className={st.enCuarentena > 0 ? 'neg' : 'zero'}>{st.enCuarentena}</b></div>
                    <div><span>Total</span><b>{st.total}</b></div>
                  </div>
                </div>
              )
            })}
            {centinela}
          </div>
        )}

        {kardex && <Kardex key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
      </>
    )
  }

  return (
    <>
      <div className="hd">
        <div>
          <h1 className="t-barra">Inventario</h1>
          <p>{totalCajas} cajas en {base.length} productos. Abre un producto para ver sus lotes en orden FEFO y su kardex.</p>
        </div>
        <div className="meta" style={{ gap: 14 }}>
          <span><span className="t ok">Disponible</span> más de {db.configuracion.diasAvisoVencimiento} días</span>
          <span><span className="t wa">Aviso</span> {db.configuracion.diasAvisoVencimiento} o menos</span>
          <span><span className="t ba">Cuarentena</span> {db.configuracion.diasCuarentena} o menos</span>
        </div>
      </div>

      <div className="inv-barra">
        <div className="tabs">
        {pestanas.map(([v, etiqueta, n]) => (
          <button key={v} type="button" className={filtro === v ? 'on' : ''} onClick={() => setParam('filtro', v === 'todos' ? '' : v)}>
            {etiqueta} <span className="mu num">{n}</span>
          </button>
        ))}
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" className="b s sm no-print" onClick={() => descargarCSV(`inventario-${hoyISO()}`, encInventario, filasInventario())}>Excel</button>
        <button type="button" className="b s sm no-print" onClick={() => void descargarPDF(`inventario-${hoyISO()}.pdf`, { titulo: 'Inventario por lote', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoyISO())}`, encabezados: encInventario, anchos: [2.2, 2, 1.5, 1.5, 1, 1, 0.6, 0.6, 1], filas: filasInventario() })}>PDF</button>
        <div className="sch">
          <IcBuscar size={16} />
          <input
            type="text"
            value={q}
            placeholder="Filtrar por producto, principio o lote"
            onChange={(e) => setParam('q', e.target.value)}
            style={{ flex: 1, border: 0, background: 'transparent', outline: 'none', font: 'inherit', color: 'var(--tx)', minWidth: 0 }}
          />
        </div>
      </div>

      <Panel sinPadding>
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Próximo a salir (FEFO)</th>
                <th>Tiempo restante</th>
                <th className="r">Disponibles</th>
                <th className="r">Cuarentena</th>
                <th className="r">Total</th>
                <th className="r" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {productos.slice(0, limite).map((p) => {
                const s = api.stock(p.id)
                const lotes = lotesVisibles(p)
                const siguiente = api.lotesFefo(p.id)[0] ?? lotes[0]
                const notas = notasDe(p)
                return (
                  <tr key={p.id} onClick={() => setKardex(p)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="pc">
                        {p.imagenUrl
                          ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} info={infoFoto(p)} />
                          : <Tile texto={p.nombreComercial} />}
                        <div>
                          <b>{p.nombreComercial}</b>
                          <small>{principiosTexto(p)}</small>
                          {notas.length > 0 && (
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                              {notas.map((n) => <Tag key={n.t} tono={n.tono}>{n.t}</Tag>)}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Próximo a salir (FEFO)">
                      {siguiente ? (
                        <div className="pc">
                          <div>
                            <b className="mono">{siguiente.codigo}</b>
                            <small>Vence {fecha(siguiente.fechaVencimiento)} · {lotes.length} {lotes.length === 1 ? 'lote' : 'lotes'}</small>
                          </div>
                        </div>
                      ) : <span className="mu">Sin lotes</span>}
                    </td>
                    <td className="full" data-label="Tiempo restante">{siguiente && <Vence lote={siguiente} />}</td>
                    <td className="r num" data-label="Disponibles" style={{ fontWeight: 600, fontSize: 15 }}>{s.disponibles}</td>
                    <td className="r num" data-label="Cuarentena">{s.enCuarentena > 0 ? <span className="neg">{s.enCuarentena}</span> : <span className="zero">0</span>}</td>
                    <td className="r num" data-label="Total">{s.total}</td>
                    <td className="r acc">
                      <button className="b s sm" type="button" onClick={(e) => { e.stopPropagation(); setKardex(p) }}>
                        <IcDocumento size={15} />Lotes y kardex
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {centinela}
          {productos.length === 0 && <Vacio>No hay productos con ese filtro.</Vacio>}
        </div>
      </Panel>

      {kardex && <Kardex key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
    </>
  )
}

const coloresResponsable = ['#2E4A4F', '#2C6DB0', '#8F5B00', '#6B4FA0', '#2E4A4F']
function colorDe(nombre: string) {
  return coloresResponsable[[...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresResponsable.length]
}

const chipMovimiento: Record<string, string> = { entrada: 'ok', salida: 'in', ajuste: 'wa', devolucion: 'mu' }

function Kardex({ producto, cerrar }: { producto: Producto; cerrar: () => void }) {
  const db = api.useDb()
  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -45))
  const [hasta, setHasta] = useState(() => hoyISO())
  const [loteId, setLoteId] = useState<string | null>(null)
  const movil = useMovil()

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    document.addEventListener('keydown', h)
    // La página de atrás no se desplaza mientras la hoja está abierta
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', h)
      document.body.style.overflow = antes
    }
  }, [cerrar])

  const s = api.stock(producto.id)
  // Lotes con existencias en orden de vencimiento; los agotados o devueltos van al final
  const todosLotes: Lote[] = [...api.lotesDe(producto.id)].sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const activos = todosLotes.filter((l) => l.cantidad > 0 || l.estado === 'vencido')
  const cerrados = todosLotes.filter((l) => !activos.includes(l))
  const ordenFefo = api.lotesFefo(producto.id).map((l) => l.id)
  const elegido = todosLotes.find((l) => l.id === loteId)

  // El kardex completo se consulta al servidor: la app solo guarda los movimientos recientes
  const [datosKardex, setDatosKardex] = useState<api.Kardex | null>(null)
  const [cargandoKardex, setCargandoKardex] = useState(false)
  const [errorKardex, setErrorKardex] = useState<string | null>(null)
  const rangoValido = !!desde && !!hasta && desde <= hasta
  const movimientosNuevos = db.movimientos.filter((m) => m.productoId === producto.id).length
  useEffect(() => {
    if (!rangoValido) return
    let vigente = true
    setCargandoKardex(true)
    setErrorKardex(null)
    api.conCache(`kardex:${producto.id}:${desde}:${hasta}:${loteId ?? ''}`, () => api.kardex(producto.id, desde, hasta, loteId), (k) => { if (vigente) { setDatosKardex(k); setCargandoKardex(false) } })
      .catch((e: Error) => { if (vigente) setErrorKardex(e.message) })
      .finally(() => { if (vigente) setCargandoKardex(false) })
    return () => { vigente = false }
    // Se vuelve a pedir cuando llegan movimientos nuevos de este producto
  }, [producto.id, desde, hasta, loteId, rangoValido, movimientosNuevos])

  const codigoLote = (m: { loteId: string; lote?: string | null }) => m.lote ?? db.lotes.find((l) => l.id === m.loteId)?.codigo ?? '—'
  const periodo = datosKardex?.movimientos ?? []
  const kIni = datosKardex?.saldoInicial ?? 0
  const kIn = datosKardex?.entradas ?? 0
  const kOut = datosKardex?.salidas ?? 0
  const kFin = datosKardex?.saldoFinal ?? 0
  let saldo = kIni
  const cronologico = periodo.map((m) => {
    saldo += m.cantidad
    return { m, saldo: loteId ? m.saldoLote : saldo }
  })
  const filas = [...cronologico].reverse()
  const alcance = elegido ? `lote ${elegido.codigo}` : 'todos los lotes'

  const exportar = () => {
    const cab = ['Fecha y hora', 'Movimiento', 'Lote', 'Documento o motivo', 'Responsable', 'Entrada', 'Salida', 'Saldo']
    const rows = cronologico.map(({ m, saldo: sl }) => [
      fechaHora(m.fecha), api.etiquetaMovimiento[m.tipo], codigoLote(m), [m.documento, m.motivo].filter(Boolean).join(' · '),
      api.usuario(m.usuarioId)?.nombre ?? '', m.cantidad > 0 ? m.cantidad : '', m.cantidad < 0 ? -m.cantidad : '', sl,
    ])
    const csv = [cab, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `kardex-${producto.nombreComercial.replace(/\s+/g, '-').toLowerCase()}-${desde}-${hasta}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filaLote = (l: Lote, cerrado = false) => {
    const pos = ordenFefo.indexOf(l.id)
    const on = loteId === l.id
    return (
      <tr
        key={l.id}
        onClick={() => setLoteId(on ? null : l.id)}
        aria-selected={on}
        style={{ cursor: 'pointer', background: on ? 'var(--prs)' : undefined, opacity: cerrado ? 0.6 : 1 }}
      >
        <td className="nofull" data-label="Orden" style={{ width: 56 }}>
          {pos >= 0 ? (
            <span className="t" style={{ background: pos === 0 ? '#2E4A4F' : 'var(--mub)', color: pos === 0 ? '#fff' : 'var(--mu)', borderColor: 'transparent', minWidth: 22, justifyContent: 'center' }}>
              {pos + 1}
            </span>
          ) : <span className="mu">—</span>}
        </td>
        <td data-label="Lote"><b className="mono" style={{ fontWeight: 600 }}>{l.codigo}</b></td>
        <td data-label="Vence">{fecha(l.fechaVencimiento)}</td>
        <td className="full" data-label="Tiempo restante">{l.cantidad > 0 || l.estado === 'vencido' ? <Vence lote={l} /> : <span className="mu">—</span>}</td>
        <td className="r num" data-label="Cajas" style={{ fontWeight: 600 }}>{l.cantidad}</td>
        <td data-label="Estado"><EstadoLoteTag lote={l} /></td>
        <td className="r acc">
          <span style={{ fontSize: 12.5, fontWeight: 500, color: on ? 'var(--pr)' : 'var(--mu)' }}>{on ? 'Viendo sus movimientos' : 'Ver movimientos'}</span>
        </td>
      </tr>
    )
  }

  if (movil) {
    const vende = producto.aLaVenta && producto.invimaVigente
    return (
      <div className="m-sheet" role="dialog" aria-modal="true" aria-label={`Lotes y kardex de ${producto.nombreComercial}`}>
        <header className="m-sheet-top">
          <button type="button" className="m-icb" aria-label="Volver al inventario" onClick={cerrar}><IcChevronIzquierda size={20} /></button>
          <div className="m-sheet-tt">
            <b>{producto.nombreComercial}</b>
            <small>Lotes y kardex</small>
          </div>
          <button type="button" className="m-icb" aria-label="Imprimir" onClick={() => window.print()}><IcImprimir size={19} /></button>
          <button type="button" className="m-icb" aria-label="Descargar Excel" onClick={exportar}><IcDescargar size={19} /></button>
        </header>

        <div className="m-sheet-body">
          <section className="m-card m-ficha">
            <div className="m-row">
              {producto.imagenUrl
                ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={52} info={infoFoto(producto)} />
                : <Tile texto={producto.nombreComercial} />}
              <div className="m-row-tx">
                <b className="m-ficha-n">{producto.nombreComercial}</b>
                <div>{producto.principios.map((x) => (
                  <span className="pi" key={x.nombre}>{x.nombre} {String(x.concentracion).replace('.', ',')} {x.unidad}</span>
                ))}</div>
              </div>
            </div>
            <dl className="m-dl">
              <div><dt>Presentación</dt><dd>{api.nombreForma(producto)} · {api.textoPresentacion(producto)}</dd></div>
              <div><dt>Laboratorio</dt><dd>{producto.laboratorio}</dd></div>
              <div><dt>Registro INVIMA</dt><dd className="mono">{producto.registroInvima}</dd></div>
              <div><dt>EAN</dt><dd className="mono">{api.codigosDe(producto).join(' · ')}</dd></div>
            </dl>
          </section>

          <div className="m-kpis">
            <div className="m-kpi"><span className="m-kpi-lb">Disponibles</span><b className="num">{s.disponibles}</b><small>Mínimo {producto.stockMinimo}</small></div>
            <div className="m-kpi"><span className="m-kpi-lb">En cuarentena</span><b className={`num ${s.enCuarentena > 0 ? 'neg' : ''}`}>{s.enCuarentena}</b><small>No se venden</small></div>
            <div className="m-kpi"><span className="m-kpi-lb">Total</span><b className="num">{s.total}</b><small>{activos.length} {activos.length === 1 ? 'lote' : 'lotes'} con cajas</small></div>
            <div className="m-kpi"><span className="m-kpi-lb">Precio por caja</span><b className="num">{cop(producto.precioVenta)}</b><small className={vende ? 'pos' : 'neg'}>{vende ? 'A la venta' : 'No se vende'}</small></div>
          </div>

          <section className="m-sec">
            <div className="m-sec-h"><div><h2>Lotes en orden FEFO</h2><p>Sale primero el n.º 1 · toca un lote para filtrar</p></div></div>
            {todosLotes.length === 0 ? (
              <div className="m-vacio"><span>Este producto todavía no tiene lotes. Empieza con su primera entrada.</span></div>
            ) : (
              <div className="m-card m-list">
                {[...activos, ...cerrados].map((l) => {
                  const pos = ordenFefo.indexOf(l.id)
                  const on = loteId === l.id
                  const cerrado = cerrados.includes(l)
                  return (
                    <button key={l.id} type="button" className={`m-lote${on ? ' on' : ''}${cerrado ? ' off' : ''}`} aria-pressed={on} onClick={() => setLoteId(on ? null : l.id)}>
                      <span className={`m-ord${pos === 0 ? ' first' : ''}`}>{pos >= 0 ? pos + 1 : '—'}</span>
                      <div className="m-row-tx">
                        <b className="mono">{l.codigo}</b>
                        <small>Vence {fecha(l.fechaVencimiento)} · {l.cantidad} {l.cantidad === 1 ? 'caja' : 'cajas'}</small>
                        <div className="m-tags"><EstadoLoteTag lote={l} /></div>
                      </div>
                      <div className="m-row-end">
                        {(l.cantidad > 0 || l.estado === 'vencido') && <DiasChip lote={l} />}
                        <small className={on ? 'on' : ''}>{on ? 'Filtrando' : 'Ver movimientos'}</small>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className="m-sec">
            <div className="m-sec-h">
              <div><h2>Movimientos</h2><p>{elegido ? <>Solo el lote <span className="mono">{elegido.codigo}</span></> : 'Todos los lotes'} · del más reciente al más antiguo</p></div>
              {elegido && <button type="button" className="m-link" onClick={() => setLoteId(null)}>Ver todos</button>}
            </div>
            <div className="m-card">
              <div className="m-rango">
                <label><span>Desde</span><input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></label>
                <label><span>Hasta</span><input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
              </div>
              <div className="m-resumen">
                <div><span>Saldo inicial</span><b className="num">{kIni}</b></div>
                <div><span>Entradas</span><b className={`num ${kIn ? 'pos' : ''}`}>{kIn ? `+${kIn}` : '0'}</b></div>
                <div><span>Salidas y ajustes</span><b className={`num ${kOut ? 'neg' : ''}`}>{kOut ? `−${kOut}` : '0'}</b></div>
                <div className="fin"><span>Saldo final</span><b className="num">{kFin}</b></div>
              </div>
              {filas.length === 0 ? (
                cargandoKardex && rangoValido && !errorKardex ? <FilasEsqueleto filas={3} etiqueta="Cargando kardex" /> : <div className="m-vacio plano"><span>{!rangoValido ? 'La fecha inicial debe ser anterior a la final.' : errorKardex ?? 'No hay movimientos en este periodo.'}</span></div>
              ) : (
                <ol className="m-movs">
                  {filas.map(({ m, saldo: sl }) => {
                    const quien = m.responsable ?? api.usuario(m.usuarioId)?.nombre ?? '—'
                    return (
                      <li key={m.id} className="m-mov">
                        <div className="m-mov-a">
                          <span className={`t ${chipMovimiento[m.tipo] ?? 'mu'}`}>{api.etiquetaMovimiento[m.tipo]}</span>
                          <b className={`m-mov-q num ${m.cantidad > 0 ? 'pos' : 'neg'}`}>{m.cantidad > 0 ? `+${m.cantidad}` : `−${-m.cantidad}`}</b>
                        </div>
                        <p className="m-mov-doc">{[m.documento, m.motivo].filter(Boolean).join(' · ') || 'Sin documento'}</p>
                        <div className="m-mov-b">
                          <span>{fechaHora(m.fecha)}{!elegido && <> · <span className="mono">{codigoLote(m)}</span></>}</span>
                          <span>Saldo <b className="num">{sl}</b></span>
                        </div>
                        <div className="whs m-mov-who"><span style={{ background: colorDe(quien) }}>{iniciales(quien)}</span>{quien}</div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          </section>

          <p className="m-nota">Nada se edita ni se borra: un error se corrige con un ajuste del regente.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <div
        className="dlg"
        role="dialog"
        aria-modal="true"
        aria-label={`Lotes y kardex de ${producto.nombreComercial}`}
        style={{ maxHeight: 'calc(100vh - 48px)', overflowY: 'auto' }}
      >
        <div className="dh">
          {producto.imagenUrl
            ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={56} info={infoFoto(producto)} />
            : <Tile texto={producto.nombreComercial} />}
          <div style={{ flex: '1 1 360px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-.01em' }}>{producto.nombreComercial}</b>
              {producto.principios.map((x) => (
                <span className="pi" key={x.nombre}>{x.nombre} {String(x.concentracion).replace('.', ',')} {x.unidad}</span>
              ))}
            </div>
            <div className="meta" style={{ marginTop: 4 }}>
              <span>Presentación <b>{api.nombreForma(producto)} · {api.textoPresentacion(producto)}</b></span>
              <span>Laboratorio <b>{producto.laboratorio}</b></span>
              <span>INVIMA <b className="mono">{producto.registroInvima}</b></span>
              <span>EAN <b className="mono">{api.codigosDe(producto).join(' · ')}</b></span>
            </div>
          </div>
          <button className="b s" type="button" onClick={() => window.print()}><IcImprimir size={15} />Imprimir</button>
          <button className="b s" type="button" onClick={exportar}><IcDescargar size={15} />Excel</button>
          <button className="ib" type="button" aria-label="Cerrar" onClick={cerrar}><IcCerrar size={18} /></button>
        </div>

        <div className="db">
          <div className="ks">
            <div><span>Disponibles para vender</span><b>{s.disponibles}</b><small>Mínimo {producto.stockMinimo}</small></div>
            <div><span>En cuarentena</span><b>{s.enCuarentena}</b><small>No se venden</small></div>
            <div><span>Total en la farmacia</span><b>{s.total}</b><small>{activos.length} {activos.length === 1 ? 'lote' : 'lotes'} con cajas</small></div>
            <div><span>Precio por caja</span><b>{cop(producto.precioVenta)}</b><small>{producto.aLaVenta && producto.invimaVigente ? 'A la venta' : 'No se vende'}</small></div>
          </div>

          <Panel titulo="Lotes en orden FEFO" subtitulo="Sale primero el número 1. Toca un lote para ver solo sus movimientos." sinPadding>
            <div className="tbl">
              <table className="tarj">
                <thead>
                  <tr><th>Orden</th><th>Lote</th><th>Vence</th><th>Tiempo restante</th><th className="r">Cajas</th><th>Estado</th><th aria-label="Acción" /></tr>
                </thead>
                <tbody>
                  {activos.map((l) => filaLote(l))}
                  {cerrados.map((l) => filaLote(l, true))}
                </tbody>
              </table>
              {todosLotes.length === 0 && <Vacio>Este producto todavía no tiene lotes. Empieza con su primera entrada.</Vacio>}
            </div>
          </Panel>

          <Panel
            titulo={`Movimientos · ${alcance}`}
            subtitulo={`Del ${fecha(desde)} al ${fecha(hasta)}, del más reciente al más antiguo`}
            acciones={
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {elegido && <button className="b g sm" type="button" onClick={() => setLoteId(null)}>Ver todos los lotes</button>}
                <label className="fl" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} style={{ width: 150 }} />
                </label>
                <label className="fl" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} style={{ width: 150 }} />
                </label>
              </div>
            }
            sinPadding
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', borderBottom: '1px solid var(--bd2)' }}>
              {[
                ['Saldo inicial', String(kIni), ''],
                ['Entradas', kIn ? `+${kIn}` : '0', kIn ? 'pos' : ''],
                ['Salidas, ajustes y devoluciones', kOut ? `−${kOut}` : '0', kOut ? 'neg' : ''],
                ['Saldo final', String(kFin), ''],
              ].map(([t, v, cls], i) => (
                <div key={t} style={{ padding: '12px 18px', borderLeft: i ? '1px solid var(--bd2)' : 0, background: i === 3 ? 'var(--prs)' : undefined }}>
                  <div className="mu" style={{ fontSize: 12 }}>{t}</div>
                  <b className={`num ${cls}`} style={{ fontSize: 20, fontWeight: 600 }}>{v}</b>
                </div>
              ))}
            </div>
            <div className="tbl">
              <table className="tarj">
                <thead>
                  <tr>
                    <th>Fecha y hora</th><th>Movimiento</th>{!elegido && <th>Lote</th>}<th>Documento o motivo</th><th>Responsable</th>
                    <th className="r">Entrada</th><th className="r">Salida</th><th className="r">Saldo {elegido ? 'lote' : 'producto'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map(({ m, saldo: sl }) => {
                    const quien = m.responsable ?? api.usuario(m.usuarioId)?.nombre ?? '—'
                    return (
                      <tr key={m.id}>
                        <td>{fechaHora(m.fecha)}</td>
                        <td className="tipo"><span className={`t ${chipMovimiento[m.tipo] ?? 'mu'}`}>{api.etiquetaMovimiento[m.tipo]}</span></td>
                        {!elegido && <td className="mono" data-label="Lote">{codigoLote(m)}</td>}
                        <td className="full" data-label="Documento o motivo" style={{ whiteSpace: 'normal', minWidth: 180 }}>{[m.documento, m.motivo].filter(Boolean).join(' · ')}</td>
                        <td data-label="Responsable">
                          <div className="whs">
                            <span style={{ background: colorDe(quien) }}>{iniciales(quien)}</span>{quien}
                          </div>
                        </td>
                        <td className="r pos" data-label="Entrada">{m.cantidad > 0 ? `+${m.cantidad}` : ''}</td>
                        <td className="r neg" data-label="Salida">{m.cantidad < 0 ? `−${-m.cantidad}` : ''}</td>
                        <td className="r saldo" data-label={`Saldo ${elegido ? 'lote' : 'producto'}`} style={{ fontWeight: 600 }}>{sl}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filas.length === 0 && (cargandoKardex && rangoValido && !errorKardex ? <FilasEsqueleto filas={3} etiqueta="Cargando kardex" /> : <Vacio>{!rangoValido ? 'La fecha inicial debe ser anterior a la final.' : errorKardex ?? 'No hay movimientos en este periodo.'}</Vacio>)}
            </div>
          </Panel>

          <p className="mu" style={{ fontSize: 12.5 }}>Nada se edita ni se borra: un error se corrige con un ajuste del regente.</p>
        </div>
      </div>
    </div>
  )
}
