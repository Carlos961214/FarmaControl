import { useEffect, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import { useSearchParams } from 'react-router-dom'
import { Buscar, Encabezado, EnBarra, Filtros, Miniatura, Pildora, Tarjeta, presentacion, principios } from '../components/diseno'
import * as api from '../api/store'
import type { Lote, Producto } from '../api/types'
import { EstadoLoteTag } from '../components/ui'
import { IcChevronIzquierda, IcDescargar, IcImprimir } from '../components/iconos'
import { cop, diasRestantes, fecha, fechaHora, hoyISO, sumarDias } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { usePorTandas } from '../utils/porTandas'
import { descargarCSV, descargarPDF } from '../utils/exportar'

type Filtro = 'todos' | 'con_aviso' | 'en_cuarentena' | 'stock_bajo' | 'no_se_vende'

export default function Inventario() {
  const db = api.useDb()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filtro = (params.get('filtro') as Filtro) ?? 'todos'
  const movil = useMovil()
  const [kardex, setKardex] = useState<Producto | null>(null)
  const [descargas, setDescargas] = useState(false)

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
  const porFiltro: Record<Filtro, (p: Producto) => boolean> = {
    todos: () => true,
    con_aviso: tieneAviso,
    en_cuarentena: tieneCuarentena,
    stock_bajo: (p) => api.stock(p.id).disponibles < p.stockMinimo,
    no_se_vende: (p) => !p.aLaVenta || !p.invimaVigente,
  }
  const productos = base.filter(porFiltro[filtro] ?? porFiltro.todos)
  const { limite, centinela } = usePorTandas(productos.length, `${q}|${filtro}`)

  /** Una fila por lote con cajas, en el orden en que deben salir (FEFO). */
  const filasInventario = () => productos.flatMap((p) => {
    const lotes = lotesVisibles(p)
    const base = [p.nombreComercial, p.principios.map((x) => x.nombre).join(' + '), p.registroInvima, p.laboratorio]
    return lotes.length
      ? lotes.map((l) => [...base, l.codigo, fecha(l.fechaVencimiento), diasRestantes(l.fechaVencimiento), l.cantidad, l.estado])
      : [[...base, '', '', '', 0, 'sin lotes']]
  })
  const encInventario = ['Producto', 'Principio activo', 'Registro INVIMA', 'Laboratorio', 'Lote', 'Vence', 'Días', 'Cajas', 'Estado']

  const opciones: [Filtro, string][] = [
    ['todos', 'Todos'],
    ['con_aviso', 'Con aviso'],
    ['en_cuarentena', 'En cuarentena'],
    ['stock_bajo', 'Stock bajo'],
    ['no_se_vende', 'No se vende'],
  ]

  const notasDe = (p: Producto) => {
    const s = api.stock(p.id)
    const notas: { t: string; tono: 'ba' | 'in' }[] = []
    if (!p.aLaVenta) notas.push({ t: 'Apagado · no vender', tono: 'ba' })
    if (!p.invimaVigente) notas.push({ t: 'INVIMA no vigente', tono: 'ba' })
    if (s.disponibles === 0) notas.push({ t: '0 disponibles', tono: 'ba' })
    else if (s.disponibles < p.stockMinimo) notas.push({ t: 'Stock bajo', tono: 'in' })
    return notas
  }

  const excel = () => descargarCSV(`inventario-${hoyISO()}`, encInventario, filasInventario())
  const pdf = () => void descargarPDF(`inventario-${hoyISO()}.pdf`, { titulo: 'Inventario por lote', subtitulo: `${db.configuracion.nombreDrogueria} · ${fecha(hoyISO())}`, encabezados: encInventario, anchos: [2.2, 2, 1.5, 1.5, 1, 1, 0.6, 0.6, 1], filas: filasInventario() })
  const filas = productos.slice(0, limite).map((p) => {
    const lotes = lotesVisibles(p)
    return { p, st: api.stock(p.id), lotes, sale: api.lotesFefo(p.id)[0] ?? lotes[0], notas: notasDe(p) }
  })
  const vacio = productos.length === 0 && (
    <div className="d-vacio">
      <span>No hay productos con ese filtro.</span>
      <button type="button" className="d-bt" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Limpiar filtros</button>
    </div>
  )
  const filtros = <Filtros etiqueta="Filtrar inventario" opciones={opciones} valor={filtro} elegir={(v) => setParam('filtro', v === 'todos' ? '' : v)} />

  if (movil) {
    return (
      <>
        <EnBarra>
          <button type="button" aria-label="Descargar Excel o PDF" onClick={() => setDescargas((v) => !v)}><IcDescargar size={22} /></button>
        </EnBarra>
        <h1 className="t-barra solo-pc">Existencias</h1>
        {descargas && (
          <div className="d-dos">
            <button type="button" className="d-bt ancho" onClick={() => { setDescargas(false); excel() }}>Excel</button>
            <button type="button" className="d-bt ancho" onClick={() => { setDescargas(false); pdf() }}>PDF</button>
          </div>
        )}
        <Buscar valor={q} cambiar={(v) => setParam('q', v)} />
        <div className="d-carril">{filtros}</div>
        {productos.length > 0 && (
          <ul className="d-lista">
            {filas.map(({ p, st, sale, notas }) => (
              <li key={p.id}>
                <Miniatura producto={p} size={64} />
                <button type="button" className="tx" onClick={() => setKardex(p)} aria-label={`${p.nombreComercial}: ver lotes y kardex`}>
                  <b>{p.nombreComercial}</b>
                  <small>{sale ? `Sale primero ${sale.codigo}` : 'Sin lotes con existencias'}</small>
                  <span className="etq">
                    {sale && <TiempoRestante lote={sale} />}
                    {notas.map((n) => <Pildora key={n.t} tono={n.tono}>{n.t}</Pildora>)}
                  </span>
                </button>
                <span className="fin">
                  <b>{st.disponibles}</b>
                  <small>{st.disponibles === 1 ? 'caja' : 'cajas'}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
        {centinela}
        {vacio}
        {kardex && <Kardex key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
      </>
    )
  }

  return (
    <>
      <Encabezado titulo="Existencias" bajada="Un producto por fila, del que vence primero al último.">
        <button type="button" className="d-bt no-print" onClick={excel}><IcDescargar size={20} />Excel</button>
        <button type="button" className="d-bt no-print" onClick={pdf}><IcDescargar size={20} />PDF</button>
      </Encabezado>

      <Tarjeta>
        <div className="d-entre">
          <Buscar valor={q} cambiar={(v) => setParam('q', v)} />
          {filtros}
        </div>
        {productos.length > 0 && (
          <div className="d-scroll">
            <table className="d-tabla">
              <thead>
                <tr>
                  <th style={{ width: '38%' }}>Producto</th>
                  <th style={{ width: '17%' }}>Sale primero</th>
                  <th style={{ width: '15%' }}>Tiempo restante</th>
                  <th className="r" style={{ width: '11%' }}>Disponibles</th>
                  <th className="r" style={{ width: '11%' }}>Cuarentena</th>
                  <th className="r" style={{ width: '8%' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ p, st, sale, notas }) => (
                  <tr key={p.id} onClick={() => setKardex(p)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="d-prod">
                        <Miniatura producto={p} />
                        <button type="button" className="n" onClick={(e) => { e.stopPropagation(); setKardex(p) }} aria-label={`${p.nombreComercial}: ver lotes y kardex`}>
                          <b>{p.nombreComercial}</b>
                          <span className="s">{principios(p)}</span>
                          {notas.length > 0 && <span className="etq">{notas.map((n) => <Pildora key={n.t} tono={n.tono}>{n.t}</Pildora>)}</span>}
                        </button>
                      </div>
                    </td>
                    <td>{sale ? <><b>{sale.codigo}</b><span className="s">{fecha(sale.fechaVencimiento)}</span></> : <span className="d-gris">Sin lotes</span>}</td>
                    <td>{sale && <TiempoRestante lote={sale} />}</td>
                    <td className="r"><b className="d-num">{st.disponibles}</b></td>
                    <td className="r">{st.enCuarentena}</td>
                    <td className="r">{st.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {centinela}
        {vacio}
      </Tarjeta>

      {kardex && <Kardex key={kardex.id} producto={kardex} cerrar={() => setKardex(null)} />}
    </>
  )
}

function TiempoRestante({ lote }: { lote: Lote }) {
  const d = diasRestantes(lote.fechaVencimiento)
  if (lote.estado === 'vencido' || d < 0) return <Pildora tono="ba">Vencido</Pildora>
  return <Pildora tono={d <= 30 ? 'ba' : d <= 90 ? 'wa' : 'ok'}>{d} {d === 1 ? 'día' : 'días'}</Pildora>
}

const tonoMovimiento = { entrada: 'ok', salida: 'in', ajuste: 'wa', devolucion: 'mo' } as const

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

  const quienDe = (m: api.Kardex['movimientos'][number]) => m.responsable ?? api.usuario(m.usuarioId)?.nombre ?? '—'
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

  const vende = producto.aLaVenta && producto.invimaVigente
  const cuerpo = (
    <>
      <Tarjeta>
        <div className="d-ficha">
          <div>
            <Miniatura producto={producto} size={movil ? 112 : 168} />
            <div>
              <strong>{producto.nombreComercial}</strong>
              {principios(producto)}
              <span className="s">{presentacion(producto)}</span>
              <span style={{ display: 'block', marginTop: 6 }}><Pildora tono={vende ? 'ok' : 'ba'}>{vende ? 'Se puede vender' : 'No se puede vender'}</Pildora></span>
            </div>
          </div>
          <div className="d-cifras">
            <div><strong style={{ display: 'block' }}>{s.disponibles}</strong><span>Disponibles</span></div>
            <div><strong style={{ display: 'block' }}>{s.enCuarentena}</strong><span>Cuarentena</span></div>
            <div><strong style={{ display: 'block' }}>{cop(producto.precioVenta)}</strong><span>Precio</span></div>
          </div>
        </div>
        <div className="d-datos">
          <span>INVIMA <b>{producto.registroInvima}</b></span>
          <span>Laboratorio <b>{producto.laboratorio}</b></span>
          <span>EAN <b>{api.codigosDe(producto).join(' · ')}</b></span>
          <span>Stock mínimo <b>{producto.stockMinimo} cajas</b></span>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Lotes en orden de salida" nota={movil ? null : <span className="d-gris">Toca un lote para ver solo sus movimientos</span>}>
        {todosLotes.length === 0 ? <p className="d-gris">Este producto todavía no tiene lotes. Empieza con su primera entrada.</p> : (
          <div className="d-lotes">
            {[...activos, ...cerrados].map((l) => {
              const pos = ordenFefo.indexOf(l.id)
              const on = loteId === l.id
              return (
                <button key={l.id} type="button" className={cerrados.includes(l) ? 'off' : undefined} aria-pressed={on} onClick={() => setLoteId(on ? null : l.id)}>
                  <span className="o">{pos >= 0 ? pos + 1 : '—'}</span>
                  <span className="tx"><b>{l.codigo}</b><small>{fecha(l.fechaVencimiento)}, {l.cantidad} {l.cantidad === 1 ? 'caja' : 'cajas'}</small></span>
                  {l.cantidad > 0 || l.estado === 'vencido' ? <TiempoRestante lote={l} /> : <EstadoLoteTag lote={l} />}
                </button>
              )
            })}
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo={`Movimientos de ${alcance}`} nota={elegido ? <button type="button" className="d-bt t" onClick={() => setLoteId(null)}>Ver todos</button> : null}>
        <div className="d-dos">
          <label className="d-campo">Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></label>
          <label className="d-campo">Hasta<input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
        </div>
        <div className="d-datos" style={{ borderTop: 0, paddingTop: 0 }}>
          <span>Saldo inicial <b>{kIni}</b></span>
          <span>Entradas <b>{kIn ? `+${kIn}` : 0}</b></span>
          <span>Salidas y ajustes <b>{kOut ? `−${kOut}` : 0}</b></span>
          <span>Saldo final <b>{kFin}</b></span>
        </div>
        {filas.length === 0 ? (
          cargandoKardex && rangoValido && !errorKardex
            ? <FilasEsqueleto filas={3} etiqueta="Cargando kardex" />
            : <p className="d-gris" style={{ margin: 0 }}>{!rangoValido ? 'La fecha inicial debe ser anterior a la final.' : errorKardex ?? 'No hay movimientos en este periodo.'}</p>
        ) : movil ? (
          <ul className="d-movs">
            {filas.map(({ m, saldo: sl }) => (
              <li key={m.id}>
                <span className="tx">
                  <Pildora tono={tonoMovimiento[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Pildora>
                  <span style={{ marginTop: 4 }}>{[m.documento, m.motivo].filter(Boolean).join(' · ') || 'Sin documento'}</span>
                  <span className="d-gris" style={{ fontSize: 14 }}>{fechaHora(m.fecha)}, lote {codigoLote(m)}, {quienDe(m)}</span>
                </span>
                <span className="fin">
                  <b className={m.cantidad > 0 ? 'd-mas' : 'd-menos'}>{m.cantidad > 0 ? `+${m.cantidad}` : `−${-m.cantidad}`}</b>
                  <small>saldo {sl}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="d-scroll">
            <table className="d-tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th><th>Movimiento</th><th>Documento o motivo</th><th>Lote</th><th>Responsable</th>
                  <th className="r">Entrada</th><th className="r">Salida</th><th className="r">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ m, saldo: sl }) => (
                  <tr key={m.id}>
                    <td><b>{fechaHora(m.fecha)}</b></td>
                    <td><Pildora tono={tonoMovimiento[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Pildora></td>
                    <td>{[m.documento, m.motivo].filter(Boolean).join(' · ')}</td>
                    <td>{codigoLote(m)}</td>
                    <td>{quienDe(m)}</td>
                    <td className="r"><b className="d-mas">{m.cantidad > 0 ? `+${m.cantidad}` : ''}</b></td>
                    <td className="r"><b className="d-menos">{m.cantidad < 0 ? `−${-m.cantidad}` : ''}</b></td>
                    <td className="r">{sl}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="d-gris" style={{ margin: 0 }}>Nada se edita ni se borra: un error se corrige con un ajuste del regente.</p>
      </Tarjeta>
    </>
  )

  if (movil) {
    return (
      <div className="m-sheet" role="dialog" aria-modal="true" aria-label={`Lotes y kardex de ${producto.nombreComercial}`}>
        <header className="m-sheet-top">
          <button type="button" className="m-icb" aria-label="Volver al inventario" onClick={cerrar}><IcChevronIzquierda size={20} /></button>
          <div className="m-sheet-tt"><b>Lotes y kardex</b></div>
          <button type="button" className="m-icb" aria-label="Imprimir" onClick={() => window.print()}><IcImprimir size={19} /></button>
          <button type="button" className="m-icb" aria-label="Descargar Excel" onClick={exportar}><IcDescargar size={19} /></button>
        </header>
        <div className="m-sheet-body d-pila">{cuerpo}</div>
      </div>
    )
  }

  return (
    <div className="d-capa" role="dialog" aria-modal="true" aria-label={`Lotes y kardex de ${producto.nombreComercial}`}>
      <div className="d-pila">
        <Encabezado titulo="Lotes y kardex">
          <button className="d-bt t" type="button" onClick={cerrar}><IcChevronIzquierda size={20} />Volver a existencias</button>
          <button className="d-bt" type="button" onClick={() => window.print()}><IcImprimir size={20} />Imprimir</button>
          <button className="d-bt" type="button" onClick={exportar}><IcDescargar size={20} />Excel</button>
        </Encabezado>
        {cuerpo}
      </div>
    </div>
  )
}
