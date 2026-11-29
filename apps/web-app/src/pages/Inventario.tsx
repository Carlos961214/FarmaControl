import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FotoProducto from '../components/FotoProducto'
import * as api from '../api/store'
import type { Lote, Producto } from '../api/types'
import { EstadoLoteTag, Panel, Tag, Tile, Vacio, Vence } from '../components/ui'
import { IcBuscar, IcCerrar, IcDescargar, IcDocumento, IcImprimir } from '../components/iconos'
import { cop, fecha, fechaHora, hoyISO, iniciales, sumarDias, toISODate } from '../utils/formato'

type Filtro = 'todos' | 'con_aviso' | 'en_cuarentena'

const principiosTexto = (p: Producto) =>
  p.principios.map((x) => `${x.nombre} ${String(x.concentracion).replace('.', ',')} ${x.unidad}`).join(' · ')

export default function Inventario() {
  const db = api.useDb()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filtro = (params.get('filtro') as Filtro) ?? 'todos'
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
  const totalCajas = base.reduce((s, p) => s + api.stock(p.id).total, 0)

  const pestanas: [Filtro, string, number][] = [
    ['todos', 'Todos', base.length],
    ['con_aviso', 'Con aviso', base.filter(tieneAviso).length],
    ['en_cuarentena', 'En cuarentena', base.filter(tieneCuarentena).length],
  ]

  return (
    <>
      <div className="hd">
        <div>
          <h1>Inventario</h1>
          <p>{totalCajas} cajas en {base.length} productos. Abre un producto para ver sus lotes en orden FEFO y su kardex.</p>
        </div>
        <div className="meta" style={{ gap: 14 }}>
          <span><span className="t ok">Disponible</span> más de {db.configuracion.diasAvisoVencimiento} días</span>
          <span><span className="t wa">Aviso</span> {db.configuracion.diasAvisoVencimiento} o menos</span>
          <span><span className="t ba">Cuarentena</span> {db.configuracion.diasCuarentena} o menos</span>
        </div>
      </div>

      <div className="tabs">
        {pestanas.map(([v, etiqueta, n]) => (
          <button key={v} type="button" className={filtro === v ? 'on' : ''} onClick={() => setParam('filtro', v === 'todos' ? '' : v)}>
            {etiqueta} <span className="mu num">{n}</span>
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <div className="sch" style={{ margin: '4px 0' }}>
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
              {productos.map((p) => {
                const s = api.stock(p.id)
                const lotes = lotesVisibles(p)
                const siguiente = api.lotesFefo(p.id)[0] ?? lotes[0]
                const notas: { t: string; tono: 'ba' | 'wa' }[] = []
                if (!p.aLaVenta) notas.push({ t: 'Apagado · no vender', tono: 'ba' })
                if (!p.invimaVigente) notas.push({ t: 'INVIMA no vigente', tono: 'ba' })
                if (s.disponibles === 0) notas.push({ t: '0 disponibles', tono: 'ba' })
                else if (s.disponibles < p.stockMinimo) notas.push({ t: `Stock bajo · mín. ${p.stockMinimo}`, tono: 'wa' })
                return (
                  <tr key={p.id} onClick={() => setKardex(p)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="pc">
                        {p.imagenUrl
                          ? <FotoProducto src={p.imagenUrl} nombre={p.nombreComercial} />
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
          {productos.length === 0 && <Vacio>No hay productos con ese filtro.</Vacio>}
        </div>
      </Panel>

      {kardex && <Kardex key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
    </>
  )
}

const coloresResponsable = ['#1E7A62', '#2C6DB0', '#8F5B00', '#6B4FA0', '#14323A']
function colorDe(nombre: string) {
  return coloresResponsable[[...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresResponsable.length]
}

const chipMovimiento: Record<string, string> = { entrada: 'ok', salida: 'in', ajuste: 'wa', devolucion: 'mu' }

function Kardex({ producto, cerrar }: { producto: Producto; cerrar: () => void }) {
  const db = api.useDb()
  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -45))
  const [hasta, setHasta] = useState(() => hoyISO())
  const [loteId, setLoteId] = useState<string | null>(null)

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [cerrar])

  const s = api.stock(producto.id)
  // Lotes con existencias en orden de vencimiento; los agotados o devueltos van al final
  const todosLotes: Lote[] = db.lotes.filter((l) => l.productoId === producto.id).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const activos = todosLotes.filter((l) => l.cantidad > 0 || l.estado === 'vencido')
  const cerrados = todosLotes.filter((l) => !activos.includes(l))
  const ordenFefo = api.lotesFefo(producto.id).map((l) => l.id)
  const elegido = todosLotes.find((l) => l.id === loteId)

  const idsLotes = loteId ? [loteId] : todosLotes.map((l) => l.id)
  const todos = db.movimientos.filter((m) => idsLotes.includes(m.loteId)).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const dia = (iso: string) => toISODate(new Date(iso))
  const antes = todos.filter((m) => dia(m.fecha) < desde)
  const periodo = todos.filter((m) => dia(m.fecha) >= desde && dia(m.fecha) <= hasta)
  const kIni = antes.reduce((sum, m) => sum + m.cantidad, 0)
  const kIn = periodo.filter((m) => m.cantidad > 0).reduce((sum, m) => sum + m.cantidad, 0)
  const kOut = periodo.filter((m) => m.cantidad < 0).reduce((sum, m) => sum - m.cantidad, 0)
  const kFin = kIni + kIn - kOut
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
      fechaHora(m.fecha), api.etiquetaMovimiento[m.tipo], api.lote(m.loteId).codigo, [m.documento, m.motivo].filter(Boolean).join(' · '),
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
            <span className="t" style={{ background: pos === 0 ? '#1E7A62' : 'var(--mub)', color: pos === 0 ? '#fff' : 'var(--mu)', borderColor: 'transparent', minWidth: 22, justifyContent: 'center' }}>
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
            ? <FotoProducto src={producto.imagenUrl} nombre={producto.nombreComercial} size={56} />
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
              <span>EAN <b className="mono">{producto.ean}</b></span>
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
                    const quien = api.usuario(m.usuarioId)?.nombre ?? '—'
                    return (
                      <tr key={m.id}>
                        <td>{fechaHora(m.fecha)}</td>
                        <td className="tipo"><span className={`t ${chipMovimiento[m.tipo] ?? 'mu'}`}>{api.etiquetaMovimiento[m.tipo]}</span></td>
                        {!elegido && <td className="mono" data-label="Lote">{api.lote(m.loteId).codigo}</td>}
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
              {filas.length === 0 && <Vacio>No hay movimientos en este periodo.</Vacio>}
            </div>
          </Panel>

          <p className="mu" style={{ fontSize: 12.5 }}>Nada se edita ni se borra: un error se corrige con un ajuste del regente.</p>
        </div>
      </div>
    </div>
  )
}
