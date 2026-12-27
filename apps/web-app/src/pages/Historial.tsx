import { useEffect, useState } from 'react'
import * as api from '../api/store'
import type { ApiError, Movimiento, TipoMovimiento } from '../api/types'
import { Cantidad, Indicadores, Panel, Tag, Vacio, type Tono } from '../components/ui'
import { IcCalendario, IcLista } from '../components/iconos'
import { FiltrosActivos, type FiltroActivo } from '../components/FiltrosActivos'
import { FilasEsqueleto } from '../components/Esqueleto'
import { fecha, fechaHora, hoyISO, iniciales, sumarDias } from '../utils/formato'

const tonoTipo: Record<TipoMovimiento, Tono> = { entrada: 'ok', salida: 'ba', ajuste: 'in', devolucion: 'mu' }

const coloresResponsable = ['#1B343A', '#2C6DB0', '#8F5B00', '#5B3E96', '#3F8A90']
function colorDe(nombre: string) {
  return coloresResponsable[[...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % coloresResponsable.length]
}

export default function Historial() {
  const db = api.useDb()
  const [productoId, setProductoId] = useState('')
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


  const lista = items
  const quedan = pagina ? pagina.total - items.length : 0
  const suma = (t: TipoMovimiento) => {
    if (!pagina) return 0
    return t === 'entrada' ? pagina.entradas : t === 'salida' ? pagina.salidas : t === 'ajuste' ? pagina.ajustes : pagina.devoluciones
  }
  const saldoActual = productoId ? api.stock(productoId).total : db.productos.reduce((s, p) => s + api.stock(p.id).total, 0)

  const limpiar = () => {
    setProductoId(''); setUsuarioId(''); setTipo(''); setDesde(sumarDias(hoyISO(), -30)); setHasta(hoyISO())
  }

  const desdeInicial = sumarDias(hoyISO(), -30)
  const activos: FiltroActivo[] = [
    productoId && { id: 'p', etiqueta: db.productos.find((p) => p.id === productoId)?.nombreComercial ?? 'Producto', quitar: () => setProductoId('') },
    usuarioId && { id: 'u', etiqueta: db.usuarios.find((u) => u.id === usuarioId)?.nombre ?? 'Usuario', quitar: () => setUsuarioId('') },
    tipo && { id: 't', etiqueta: api.etiquetaMovimiento[tipo], quitar: () => setTipo('') },
    (desde !== desdeInicial || hasta !== hoyISO()) && { id: 'f', etiqueta: `${desde ? fecha(desde).slice(0, 5) : '…'} – ${hasta ? fecha(hasta).slice(0, 5) : '…'}`, quitar: () => { setDesde(desdeInicial); setHasta(hoyISO()) } },
  ].filter(Boolean) as FiltroActivo[]

  return (
    <>
      <div className="hd">
        <div>
          <h1 className="t-barra">Historial</h1>
          <p className="t-sobra">Todos los movimientos de la farmacia. Ningún movimiento se modifica ni se borra.</p>
        </div>
      </div>

      <div className="filtros-hist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="b s sm" style={{ gap: 7 }}>
          <IcLista size={15} />
          Producto:
          <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className="selbtn">
            <option value="">Todos</option>
            {db.productos.map((p) => <option key={p.id} value={p.id}>{p.nombreComercial}</option>)}
          </select>
        </label>

        <span className="b s sm" style={{ gap: 7 }}>
          <IcCalendario size={15} />
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="selbtn" />
          –
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="selbtn" />
        </span>

        <label className="b g sm" style={{ gap: 7 }}>
          Usuario
          <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className="selbtn">
            <option value="">Todos</option>
            {db.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </label>

        <label className="b g sm" style={{ gap: 7 }}>
          Motivo
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimiento | '')} className="selbtn">
            <option value="">Todos</option>
            {Object.entries(api.etiquetaMovimiento).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>

        <button type="button" className="b g sm" style={{ color: 'var(--pr)' }} onClick={limpiar}>Limpiar filtros</button>
      </div>
      <FiltrosActivos filtros={activos} limpiar={limpiar} />

      <Indicadores
        items={[
          { etiqueta: 'Entradas', valor: <span className="pos">+{suma('entrada')}</span> },
          { etiqueta: 'Salidas', valor: <span className="neg">{suma('salida') ? `−${-suma('salida')}` : 0}</span> },
          { etiqueta: 'Ajustes', valor: <span style={{ color: 'var(--in)' }}>{api.textoCantidad(suma('ajuste'))}</span> },
          { etiqueta: 'Devoluciones', valor: <span className="neg">{suma('devolucion') ? `−${-suma('devolucion')}` : 0}</span> },
          { etiqueta: 'Saldo actual', valor: saldoActual },
        ]}
      />

      <Panel sinPadding>
        <div className="tbl">
          <table className="tarj hist">
            <thead>
              <tr>
                <th>Fecha y hora</th><th>Tipo</th><th>Producto</th><th>Lote</th>
                <th className="r">Cajas</th><th className="r">Saldo lote</th><th>Motivo o soporte</th><th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((m) => {
                const l = db.lotes.find((x) => x.id === m.loteId)
                const quien = m.responsable ?? api.usuario(m.usuarioId)?.nombre ?? '—'
                const nombreProducto = m.producto ?? (l ? db.productos.find((p) => p.id === l.productoId)?.nombreComercial : null) ?? '—'
                return (
                  <tr key={m.id}>
                    <td className="mu cuando">{fechaHora(m.fecha)}</td>
                    <td className="tipo"><Tag tono={tonoTipo[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Tag></td>
                    <td className="full prod" style={{ fontWeight: 600 }}>{nombreProducto}</td>
                    <td className="mono lote" data-label="Lote">{m.lote ?? l?.codigo ?? '—'}</td>
                    <td className="r cant" data-label="Cajas"><Cantidad n={m.cantidad} /></td>
                    <td className="r saldo" data-label="Saldo lote">{m.saldoLote}</td>
                    <td className="full motivo" data-label="Motivo o soporte">{[m.motivo, m.documento].filter(Boolean).join(' · ')}</td>
                    <td className="quien">
                      <div className="whs">
                        <span style={{ background: colorDe(quien) }}>{iniciales(quien)}</span>{quien}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filtrosValidos && cargando && !lista.length && <FilasEsqueleto filas={5} etiqueta="Cargando movimientos" />}
          {!filtrosValidos && <Vacio>La fecha inicial debe ser anterior a la final.</Vacio>}
          {filtrosValidos && error && <div role="alert" className="msg ba" style={{ margin: 16 }}>{error}</div>}
          {filtrosValidos && !error && !cargando && lista.length === 0 && <Vacio>No hay movimientos con estos filtros.</Vacio>}
        </div>
        <div className="mu" style={{ padding: '10px 16px', fontSize: 12.5, borderTop: '1px solid var(--bd2)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span aria-live="polite">
            {cargando && !lista.length ? 'Buscando movimientos' : `${lista.length} de ${pagina?.total ?? lista.length} ${pagina?.total === 1 ? 'movimiento' : 'movimientos'}`}
          </span>
          {quedan > 0 && (
            <button type="button" className="b s sm" disabled={cargando} onClick={() => setNumPagina((n) => n + 1)}>
              {cargando ? 'Cargando…' : `Ver ${Math.min(quedan, pagina?.porPagina ?? 50)} más`}
            </button>
          )}
        </div>
      </Panel>
    </>
  )
}
