import { useEffect, useState } from 'react'
import * as api from '../api/store'
import type { ApiError, Movimiento, TipoMovimiento } from '../api/types'
import { Buscar, Encabezado, Filtros, Miniatura, Pildora, Tarjeta } from '../components/diseno'
import { FilasEsqueleto } from '../components/Esqueleto'
import { fechaHora, hoyISO, sumarDias } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

const tonoTipo = { entrada: 'ok', salida: 'in', ajuste: 'wa', devolucion: 'mo' } as const

export default function Historial() {
  const db = api.useDb()
  const movil = useMovil()
  const [q, setQ] = useState('')
  const coinciden = q.trim().length > 1 ? api.buscarProductos(q) : []
  const productoId = coinciden.length === 1 ? coinciden[0].id : ''
  const [usuarioId, setUsuarioId] = useState('')
  const [tipo, setTipo] = useState<TipoMovimiento | ''>('')
  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -30))
  const [hasta, setHasta] = useState(() => hoyISO())

  // Toda la historia vive en el servidor: se pide por páginas con los filtros
  const [pagina, setPagina] = useState<api.PaginaHistorial | null>(null)
  const [items, setItems] = useState<Movimiento[]>([])
  const [numPagina, setNumPagina] = useState(1)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const filtrosValidos = !!desde && !!hasta && desde <= hasta
  // Cambiar un filtro vuelve a la primera página (en el mismo render, sin pedir dos veces)
  const clave = `${productoId}|${usuarioId}|${tipo}|${desde}|${hasta}`
  const [claveVista, setClaveVista] = useState(clave)
  if (clave !== claveVista) {
    setClaveVista(clave)
    setNumPagina(1)
  }

  useEffect(() => {
    if (!filtrosValidos) return
    let vigente = true
    setCargando(true)
    setError(null)
    api.historial({ productoId, usuarioId, tipo, desde, hasta, pagina: numPagina })
      .then((r) => {
        if (!vigente) return
        setPagina(r)
        setItems((x) => (numPagina === 1 ? r.items : [...x, ...r.items.filter((m) => !x.some((y) => y.id === m.id))]))
      })
      .catch((e: ApiError) => { if (vigente) setError(e.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
    // `db` cambia tras cada venta o entrada: así el historial se mantiene al día
  }, [productoId, usuarioId, tipo, desde, hasta, numPagina, filtrosValidos, db.movimientos.length])


  const nombreDe = (m: Movimiento) => {
    const l = db.lotes.find((x) => x.id === m.loteId)
    const producto = db.productos.find((p) => p.id === l?.productoId) ?? db.productos.find((p) => p.nombreComercial === m.producto)
    return { producto, nombre: m.producto ?? producto?.nombreComercial ?? '—', lote: m.lote ?? l?.codigo ?? '—' }
  }
  // Si lo escrito no señala un solo producto, se filtra lo que ya está cargado
  const texto = productoId ? '' : q.trim().toLowerCase()
  const lista = items.filter((m) => {
    if (!texto) return true
    const d = nombreDe(m)
    return `${d.nombre} ${d.lote} ${d.producto?.principios.map((x) => x.nombre).join(' ') ?? ''}`.toLowerCase().includes(texto)
  })
  const quedan = pagina ? pagina.total - items.length : 0
  const quienDe = (m: Movimiento) => m.responsable ?? api.usuario(m.usuarioId)?.nombre ?? '—'
  const soporte = (m: Movimiento) => [m.documento, m.motivo].filter(Boolean).join(' · ') || 'Sin documento'
  const limpiar = () => {
    setQ(''); setUsuarioId(''); setTipo(''); setDesde(sumarDias(hoyISO(), -30)); setHasta(hoyISO())
  }

  const buscar = <Buscar valor={q} cambiar={setQ} />
  const filtros = <Filtros<TipoMovimiento | ''> etiqueta="Tipo" opciones={[['', 'Todos'], ['entrada', 'Entradas'], ['salida', 'Salidas'], ['ajuste', 'Ajustes'], ['devolucion', 'Devoluciones']]} valor={tipo} elegir={setTipo} />
  const responsable = (
    <label className="d-campo linea">
      Responsable
      <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
        <option value="">Todos</option>
        {db.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
      </select>
    </label>
  )
  const fechas = (
    <div className="d-dos">
      <label className="d-campo linea">Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></label>
      <label className="d-campo linea">Hasta<input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
    </div>
  )
  const avisos = (
    <>
      {filtrosValidos && cargando && !items.length && <FilasEsqueleto filas={5} etiqueta="Cargando movimientos" />}
      {!filtrosValidos && <p className="d-vacio">La fecha inicial debe ser anterior a la final.</p>}
      {filtrosValidos && error && <div role="alert" className="msg ba">{error}</div>}
      {filtrosValidos && !error && !cargando && lista.length === 0 && (
        <div className="d-vacio"><span>No hay movimientos con estos filtros.</span><button type="button" className="d-bt" onClick={limpiar}>Limpiar filtros</button></div>
      )}
    </>
  )
  const total = texto ? lista.length : pagina?.total ?? lista.length
  const pie = (
    <div className="d-entre d-gris">
      <span aria-live="polite">{cargando && !items.length ? 'Buscando movimientos' : `${texto ? lista.length : `${lista.length} de ${total}`} ${total === 1 ? 'movimiento' : 'movimientos'}`}</span>
      {quedan > 0 && (
        <button type="button" className="d-bt" disabled={cargando} onClick={() => setNumPagina((n) => n + 1)}>
          {cargando ? 'Cargando…' : `Ver ${Math.min(quedan, pagina?.porPagina ?? 50)} más`}
        </button>
      )}
    </div>
  )

  if (movil) {
    return (
      <>
        <h1 className="t-barra solo-pc">Historial</h1>
        {buscar}
        <div className="d-carril">{filtros}</div>
        {responsable}
        {fechas}
        {lista.length > 0 && (
          <ul className="d-lista">
            {lista.map((m) => {
              const d = nombreDe(m)
              return (
                <li key={m.id}>
                  <Miniatura producto={d.producto} size={52} />
                  <span className="tx">
                    <b>{d.nombre}</b>
                    <small>{fechaHora(m.fecha)}, lote {d.lote}</small>
                    <span className="nota">{soporte(m)}</span>
                  </span>
                  <span className="fin">
                    <b className={m.cantidad > 0 ? 'd-mas' : undefined} style={{ fontSize: 19 }}>{api.textoCantidad(m.cantidad)}</b>
                    <Pildora tono={tonoTipo[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Pildora>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {avisos}
        {pie}
      </>
    )
  }

  return (
    <>
      <Encabezado titulo="Historial" bajada="Todos los movimientos de la farmacia. Ninguno se modifica ni se borra." />
      <Tarjeta>
        <div className="d-entre">
          {buscar}
          {responsable}
        </div>
        <div className="d-entre">
          {filtros}
          {fechas}
        </div>
        {lista.length > 0 && (
          <div className="d-scroll">
            <table className="d-tabla" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th style={{ width: '25%' }}>Producto</th><th>Fecha y hora</th><th>Tipo</th><th>Lote</th>
                  <th className="r">Cajas</th><th className="r">Saldo</th><th style={{ width: '21%' }}>Motivo o soporte</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((m) => {
                  const d = nombreDe(m)
                  return (
                    <tr key={m.id}>
                      <td><div className="d-prod"><Miniatura producto={d.producto} size={52} /><span>{d.nombre}</span></div></td>
                      <td>{fechaHora(m.fecha)}</td>
                      <td><Pildora tono={tonoTipo[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Pildora></td>
                      <td>{d.lote}</td>
                      <td className="r"><b className={m.cantidad > 0 ? 'd-mas' : undefined} style={{ fontSize: 17 }}>{api.textoCantidad(m.cantidad)}</b></td>
                      <td className="r">{m.saldoLote}</td>
                      <td>{soporte(m)}<span className="s" style={{ fontSize: 14 }}>{quienDe(m)}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {avisos}
        {pie}
      </Tarjeta>
    </>
  )
}
