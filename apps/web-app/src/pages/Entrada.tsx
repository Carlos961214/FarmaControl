import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { Panel, Tag, Tile } from '../components/ui'
import { IcAlerta, IcChequeo } from '../components/iconos'
import { diasRestantes, fecha } from '../utils/formato'

export default function Entrada() {
  const usuario = useUsuario()
  const db = api.useDb()
  const [buscar, setBuscar] = useState('')
  const [producto, setProducto] = useState<Producto | null>(null)
  const [lote, setLote] = useState('')
  const [vence, setVence] = useState('')
  const [cajas, setCajas] = useState('')
  const [documento, setDocumento] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const activos = db.productos.filter((p) => p.activo)
  const texto = buscar.trim().toLowerCase()
  const sugerencias = texto && !producto
    ? activos.filter((p) => p.nombreComercial.toLowerCase().includes(texto) || p.ean.includes(texto) || p.principios.some((x) => x.nombre.toLowerCase().includes(texto))).slice(0, 6)
    : []
  const noEncontrado = texto.length >= 3 && !producto && sugerencias.length === 0

  const loteExistente = producto ? db.lotes.find((l) => l.productoId === producto.id && l.codigo === lote.trim().toUpperCase()) : undefined
  const nCajas = Number(cajas)
  const cajasValidas = Number.isInteger(nCajas) && nCajas > 0
  const fechaDistinta = !!loteExistente && !!vence && loteExistente.fechaVencimiento !== vence
  const porVencer = !!vence && diasRestantes(vence) <= db.configuracion.diasCuarentena
  const listo = !!(producto && lote.trim() && vence && cajasValidas && !fechaDistinta && !porVencer)

  const guardar = async () => {
    if (!producto || !listo) return
    setError(null)
    try {
      await api.registrarEntrada({ productoId: producto.id, codigoLote: lote, fechaVencimiento: vence, cajas: nCajas, documento })
      setHecho(`${nCajas} cajas de ${producto.nombreComercial} · lote ${lote.trim().toUpperCase()} registradas en el kardex.`)
      setLote(''); setVence(''); setCajas(''); setDocumento(''); setProducto(null); setBuscar('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const limpiar = () => {
    setProducto(null); setBuscar(''); setLote(''); setVence(''); setCajas(''); setDocumento(''); setError(null)
  }

  const paso = !producto ? 1 : !listo ? 2 : 3
  const pasos = ['Producto', 'Lote y cajas', 'Guardar']

  return (
    <>
      <div className="hd">
        <div>
          <h1>Registrar entrada</h1>
          <p>Solo se reciben productos que ya están en el catálogo.</p>
        </div>
        <div className="wz">
          {pasos.map((p, i) => (
            <span key={p} style={{ display: 'contents' }}>
              <span className={i + 1 < paso ? 'dn' : i + 1 === paso ? 'cu' : ''}>
                <em>{i + 1 < paso ? '✓' : i + 1}</em>{p}
              </span>
              {i < pasos.length - 1 && <i />}
            </span>
          ))}
        </div>
      </div>

      {hecho && (
        <div role="status" className="msg ok">
          <IcChequeo size={18} />
          <div style={{ flex: 1 }}>{hecho}</div>
          <button type="button" className="b g sm" onClick={() => setHecho(null)}>Cerrar</button>
        </div>
      )}

      <div className="col2" style={{ '--c1': '1.7fr' } as CSSProperties}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Panel titulo="1. Producto">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <label className="fl">
                Lee el código de barras de la caja o escribe el nombre
                <input
                  className="mono"
                  type="text"
                  autoFocus
                  value={producto ? producto.nombreComercial : buscar}
                  onChange={(e) => { setProducto(null); setBuscar(e.target.value) }}
                />
              </label>

              {sugerencias.length > 0 && (
                <div style={{ border: '1px solid var(--bd2)', borderRadius: 8, overflow: 'hidden' }}>
                  {sugerencias.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setProducto(p); setBuscar(p.nombreComercial) }}
                      style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '10px 14px', border: 0, borderBottom: '1px solid var(--bd2)', background: '#fff', textAlign: 'left', cursor: 'pointer' }}
                    >
                      <Tile texto={p.nombreComercial} />
                      <div>
                        <b style={{ fontWeight: 500 }}>{p.nombreComercial}</b>
                        <div className="mu" style={{ fontSize: 12.5 }}>
                          {p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} · {p.ean}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {producto && (
                <div style={{ border: '1px solid var(--bd2)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 14, background: '#FCFCFA' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Tile texto={producto.nombreComercial} />
                    <div style={{ flex: 1 }}>
                      <b style={{ fontWeight: 500 }}>{producto.nombreComercial}</b>
                      <div className="mu" style={{ fontSize: 12.5 }}>{producto.laboratorio}</div>
                    </div>
                    <Tag tono="ok">En el catálogo</Tag>
                  </div>
                  <div className="dl">
                    <Dato etiqueta="Principio activo" valor={producto.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} />
                    <Dato etiqueta="Presentación" valor={`${api.nombreForma(producto)} · ${api.textoPresentacion(producto)}`} />
                    <Dato etiqueta="Registro INVIMA" valor={<span className="mono" style={{ color: 'var(--tx)', fontSize: 13 }}>{producto.registroInvima}</span>} />
                    <Dato etiqueta="Código de barras" valor={<span className="mono" style={{ color: 'var(--tx)', fontSize: 13 }}>{producto.ean}</span>} />
                  </div>
                </div>
              )}

              {noEncontrado && (
                <div role="alert" className="msg ba">
                  <IcAlerta size={18} />
                  <div style={{ flex: 1 }}>
                    <b>Este producto no está en el catálogo</b><br />
                    El regente debe crearlo primero; luego podrás registrar su entrada.
                  </div>
                  {usuario.rol !== 'auxiliar' && <RouterLink className="b s sm" to="/catalogo/nuevo">Ir al catálogo</RouterLink>}
                </div>
              )}
            </div>
          </Panel>

          <Panel titulo="2. Lote, vencimiento y cantidad" className={producto ? undefined : 'apagado'}>
            <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
              <label className="fl">
                Lote
                <input className="mono" type="text" value={lote} onChange={(e) => setLote(e.target.value.toUpperCase())} />
              </label>
              <label className={fechaDistinta || porVencer ? 'fl err' : 'fl'}>
                Vencimiento
                <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} />
                <span className="h">
                  {fechaDistinta ? `El lote ya existe con vencimiento ${fecha(loteExistente!.fechaVencimiento)}`
                    : porVencer ? `Vence en ${db.configuracion.diasCuarentena} días o menos: no se recibe`
                    : vence ? `En ${diasRestantes(vence)} días` : 'Fecha impresa en la caja'}
                </span>
              </label>
              <label className={cajas && !cajasValidas ? 'fl err' : 'fl'}>
                Cajas
                <input type="text" inputMode="numeric" value={cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
                <span className="h">Número entero mayor que cero</span>
              </label>
              <label className="fl" style={{ gridColumn: '1 / -1' }}>
                Documento (opcional)
                <input type="text" placeholder="Factura FV-8812" value={documento} onChange={(e) => setDocumento(e.target.value)} />
              </label>
            </div>
          </Panel>
        </div>

        <Panel titulo="Resumen">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!producto ? (
              <p className="mu" style={{ fontSize: 13.5 }}>Elige un producto para empezar.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mu">Saldo actual de {lote.trim() || 'el lote'}</span>
                  <span className="num">{loteExistente?.cantidad ?? 0} cajas</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mu">Esta entrada</span>
                  <span className="num pos">{cajasValidas ? `+${nCajas} cajas` : '—'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--bd2)', paddingTop: 8 }}>
                  <span>Quedará en</span>
                  <b className="num" style={{ fontSize: 18, fontWeight: 600 }}>{cajasValidas ? (loteExistente?.cantidad ?? 0) + nCajas : '—'}</b>
                </div>
                {loteExistente && !fechaDistinta && vence && (
                  <p className="mu" style={{ fontSize: 12.5 }}>El lote ya existe con la misma fecha: las cajas se suman a ese lote.</p>
                )}
              </div>
            )}

            {(fechaDistinta || porVencer) && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <Tag tono="ba">No se puede guardar</Tag>
                <span className="mu">Corrige el dato marcado.</span>
              </div>
            )}
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

            <button type="button" className={`b lg ${listo ? 'p' : 'off'}`} style={{ width: '100%' }} onClick={() => void guardar()}>Guardar entrada</button>
            <button type="button" className="b s lg" style={{ width: '100%' }} onClick={limpiar}>Cancelar</button>
          </div>
        </Panel>
      </div>
    </>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div>
      <span>{etiqueta}</span>
      {valor}
    </div>
  )
}
