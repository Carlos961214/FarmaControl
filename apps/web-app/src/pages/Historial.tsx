import { useState } from 'react'
import * as api from '../api/store'
import type { TipoMovimiento } from '../api/types'
import { Cantidad, Indicadores, Panel, Tag, Vacio, type Tono } from '../components/ui'
import { IcCalendario, IcLista } from '../components/iconos'
import { fechaHora, hoyISO, iniciales, sumarDias, toISODate } from '../utils/formato'

const tonoTipo: Record<TipoMovimiento, Tono> = { entrada: 'ok', salida: 'ba', ajuste: 'in', devolucion: 'mu' }

const coloresResponsable = ['#1E7A62', '#2C6DB0', '#8F5B00', '#5B3E96', '#14323A']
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

  const lista = db.movimientos
    .filter((m) => {
      const l = api.lote(m.loteId)
      const d = toISODate(new Date(m.fecha))
      return (!productoId || l.productoId === productoId) && (!usuarioId || m.usuarioId === usuarioId) && (!tipo || m.tipo === tipo) && d >= desde && d <= hasta
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha))

  const suma = (t: TipoMovimiento) => lista.filter((m) => m.tipo === t).reduce((s, m) => s + m.cantidad, 0)
  const saldoActual = productoId ? api.stock(productoId).total : db.productos.reduce((s, p) => s + api.stock(p.id).total, 0)

  const limpiar = () => {
    setProductoId(''); setUsuarioId(''); setTipo(''); setDesde(sumarDias(hoyISO(), -30)); setHasta(hoyISO())
  }

  return (
    <>
      <div className="hd">
        <div>
          <h1>Historial</h1>
          <p>Todos los movimientos de la farmacia. Ningún movimiento se modifica ni se borra.</p>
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

      <Indicadores
        items={[
          { etiqueta: 'Entradas', valor: <span className="pos">+{suma('entrada')}</span> },
          { etiqueta: 'Salidas', valor: <span className="neg">−{-suma('salida')}</span> },
          { etiqueta: 'Ajustes', valor: <span style={{ color: 'var(--in)' }}>{api.textoCantidad(suma('ajuste'))}</span> },
          { etiqueta: 'Devoluciones', valor: <span className="neg">−{-suma('devolucion')}</span> },
          { etiqueta: 'Saldo actual', valor: saldoActual },
        ]}
      />

      <Panel sinPadding>
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr>
                <th>Fecha y hora</th><th>Tipo</th><th>Producto</th><th>Lote</th>
                <th className="r">Cajas</th><th className="r">Saldo lote</th><th>Motivo o soporte</th><th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((m) => {
                const l = api.lote(m.loteId)
                const quien = api.usuario(m.usuarioId)?.nombre ?? '—'
                return (
                  <tr key={m.id}>
                    <td className="mu">{fechaHora(m.fecha)}</td>
                    <td className="tipo"><Tag tono={tonoTipo[m.tipo]}>{api.etiquetaMovimiento[m.tipo]}</Tag></td>
                    <td className="full" style={{ fontWeight: 500 }}>{api.producto(l.productoId).nombreComercial}</td>
                    <td className="mono" data-label="Lote">{l.codigo}</td>
                    <td className="r" data-label="Cajas"><Cantidad n={m.cantidad} /></td>
                    <td className="r" data-label="Saldo lote">{m.saldoLote}</td>
                    <td className="full" data-label="Motivo o soporte">{[m.motivo, m.documento].filter(Boolean).join(' · ')}</td>
                    <td>
                      <div className="whs">
                        <span style={{ background: colorDe(quien) }}>{iniciales(quien)}</span>{quien}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {lista.length === 0 && <Vacio>No hay movimientos con estos filtros.</Vacio>}
        </div>
        <div className="mu" style={{ padding: '10px 16px', fontSize: 12.5, borderTop: '1px solid var(--bd2)' }}>
          {lista.length} {lista.length === 1 ? 'movimiento' : 'movimientos'}
        </div>
      </Panel>
    </>
  )
}
