import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Dialog, DialogActions, DialogContent } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MedioPago, type Venta } from '../api/types'
import { Avatar } from '../components/ui'
import EscanerCamara, { type ResultadoLectura } from '../components/EscanerCamara'
import { IcBandera, IcCerrar, IcChequeo, IcDataMatrix, IcDocumento, IcEscanear, IcImprimir, IcInventario, IcSalir, Marca } from '../components/iconos'
import { cop, fecha, fechaHora } from '../utils/formato'

// Código de barras decorativo del marco de lectura: [x, ancho, alto].
const franjas: [number, number, number][] = [
  [0, 1.46, 96], [2.91, 1.46, 96], [8.74, 2.91, 84], [13.11, 1.46, 84], [17.48, 2.91, 84], [23.3, 1.46, 84],
  [27.67, 1.46, 84], [32.04, 2.91, 84], [36.41, 5.83, 84], [43.69, 1.46, 84], [48.06, 4.37, 84], [53.88, 1.46, 84],
  [56.8, 2.91, 84], [64.08, 1.46, 84], [66.99, 1.46, 96], [69.9, 1.46, 96], [72.82, 1.46, 84], [80.1, 1.46, 84],
  [83.01, 1.46, 84], [88.83, 1.46, 84], [93.2, 1.46, 84], [100.49, 2.91, 84], [104.85, 2.91, 84], [110.68, 2.91, 84],
  [115.05, 1.46, 84], [117.96, 4.37, 84], [125.24, 1.46, 84], [131.07, 1.46, 84], [135.44, 4.37, 84], [141.26, 1.46, 84],
  [145.63, 1.46, 96], [148.54, 1.46, 96],
]

type Aviso =
  | { tipo: 'ok'; titulo: string; texto: string; precio: number; lote: string; loteId: string; vence: string }
  | { tipo: 'bad'; titulo: string; texto: string; lote?: string; loteId?: string }
  | { tipo: 'info'; titulo: string; texto: string }
  | { tipo: 'paid'; venta: Venta }
  | null

const simulaciones: [string, string][] = [
  ['Analgesil 500', '07701234567897'],
  ['Ibufen 400', '07703456789019'],
  ['Presiocard Plus (apagado)', '07702345678908'],
  ['Loratin 10 (INVIMA no vigente)', '07706789012342'],
  ['Gastrol 20 (cuarentena)', '07705678901231'],
  ['Código desconocido', '07709999999999'],
]

const nombrePago: Record<MedioPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

export default function Vender() {
  const usuario = useUsuario()
  const db = api.useDb()
  const nav = useNavigate()
  const entrada = useRef<HTMLInputElement>(null)
  const [codigo, setCodigo] = useState('')
  const [carrito, setCarrito] = useState<Record<string, number>>({})
  const [aviso, setAviso] = useState<Aviso>(null)
  const [ultimo, setUltimo] = useState<string | null>(null)
  const [medio, setMedio] = useState<MedioPago>('efectivo')
  const [comprobante, setComprobante] = useState<Venta | null>(null)
  const [camara, setCamara] = useState(false)

  const enfocar = () => {
    if (window.matchMedia('(pointer: coarse)').matches) return
    setTimeout(() => entrada.current?.focus(), 0)
  }
  useEffect(() => { enfocar() }, [])

  const leer = (ean: string): ResultadoLectura => {
    if (!ean.trim()) return { ok: false, titulo: 'Código vacío' }
    let resultado: ResultadoLectura
    try {
      const p = db.productos.find((x) => api.mismoEan(x.ean, ean))
      const r = api.escanear(ean, p ? carrito[p.id] ?? 0 : 0)
      setCarrito((cur) => ({ ...cur, [r.producto.id]: (cur[r.producto.id] ?? 0) + 1 }))
      setUltimo(r.producto.id)
      setAviso({
        tipo: 'ok',
        titulo: r.producto.nombreComercial,
        texto: `${r.producto.principios.map((x) => `${x.nombre} ${x.concentracion}`).join(' · ')} · ${api.textoPresentacion(r.producto)}`,
        precio: r.producto.precioVenta,
        lote: r.lote.codigo,
        loteId: r.lote.id,
        vence: r.lote.fechaVencimiento,
      })
      resultado = { ok: true, titulo: `${r.producto.nombreComercial} · +1 caja · ${cop(r.producto.precioVenta)}`, detalle: `Lote ${r.lote.codigo} por FEFO` }
    } catch (e) {
      const err = e as ApiError
      const titulos: Record<string, string> = {
        PRODUCTO_APAGADO: 'No vender: producto apagado',
        INVIMA_NO_VIGENTE: 'No vender: INVIMA no vigente',
        SIN_LOTES_DISPONIBLES: 'No vender: sin cajas disponibles',
        PRODUCTO_NO_ENCONTRADO: 'Código desconocido',
      }
      const pr = db.productos.find((x) => api.mismoEan(x.ean, ean))
      const fefo = pr ? api.lotesFefo(pr.id)[0] : undefined
      setAviso({ tipo: 'bad', titulo: titulos[err.codigo] ?? 'No se pudo leer', texto: err.message, lote: fefo?.codigo, loteId: fefo?.id })
      resultado = { ok: false, titulo: titulos[err.codigo] ?? 'No se pudo leer', detalle: `${err.message} (${ean.trim()})` }
    }
    setCodigo('')
    enfocar()
    return resultado
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    leer(codigo)
  }

  const lineas = Object.entries(carrito).flatMap(([pid, cant]) => {
    const p = api.producto(pid)
    const res: { pid: string; nombre: string; lote: string; n: number; precio: number }[] = []
    let falta = cant
    for (const l of api.lotesFefo(pid)) {
      if (!falta) break
      const toma = Math.min(falta, l.cantidad)
      res.push({ pid, nombre: p.nombreComercial, lote: l.codigo, n: toma, precio: p.precioVenta })
      falta -= toma
    }
    return res
  })
  const total = lineas.reduce((s, l) => s + l.n * l.precio, 0)
  const nCajas = Object.values(carrito).reduce((s, n) => s + n, 0)

  const cobrar = async () => {
    if (!nCajas) return
    try {
      const venta = await api.crearVenta(
        Object.entries(carrito).map(([productoId, cantidad]) => ({ productoId, cantidad })),
        medio,
      )
      setCarrito({})
      setUltimo(null)
      setAviso({ tipo: 'paid', venta })
      setComprobante(venta)
    } catch (e) {
      setAviso({ tipo: 'bad', titulo: 'No se pudo cobrar', texto: (e as ApiError).message })
    }
    enfocar()
  }

  const reportarFaltante = async (loteId: string, codigoLote: string) => {
    try {
      await api.reportarFaltante(loteId)
      setAviso({ tipo: 'info', titulo: 'Faltante reportado al regente', texto: `${codigoLote} queda retenido hasta que el regente lo cuente. Las cajas de esta venta se toman del siguiente lote por FEFO.` })
    } catch (e) {
      setAviso({ tipo: 'bad', titulo: 'No se pudo reportar el faltante', texto: (e as ApiError).message })
    }
    enfocar()
  }

  const reiniciar = () => {
    setCarrito({})
    setAviso(null)
    setUltimo(null)
    enfocar()
  }

  const estado = aviso === null ? 'idle' : aviso.tipo === 'paid' ? 'ok' : aviso.tipo
  const ordenFefo = ultimo ? api.lotesFefo(ultimo) : []
  const pUltimo = ultimo ? api.producto(ultimo) : null

  return (
    <div className="posw">
      <header className="pt">
        <Marca size={30} />
        <span className="md"><IcEscanear size={16} />Modo venta</span>
        <span className="lc">
          <span className="pulse" style={{ width: 7, height: 7, borderRadius: '50%', background: '#3BC99A' }} />
          Lector conectado
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" className="sw" onClick={() => nav(usuario.rol === 'auxiliar' ? '/modo' : '/inicio')}>
          <IcInventario size={16} />Cambiar a inventario
        </button>
        <Avatar nombre={usuario.nombre} />
        <span style={{ fontSize: 13, color: '#fff' }}>{usuario.nombre}</span>
        <button type="button" className="ib" aria-label="Cerrar sesión" onClick={() => nav('/ingreso')}><IcSalir size={18} /></button>
      </header>

      <div className="pg2">
        <section className={`stage ${estado}`}>
          <form onSubmit={enviar}>
            <input
              ref={entrada}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              aria-label="Código de barras"
              placeholder="Escribe el código de barras y Enter"
              style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
            />
          </form>
          <button type="button" className="b p lg cam-abrir" onClick={() => setCamara(true)}>
            <IcEscanear size={20} />Escanear con la cámara
          </button>

          {aviso === null && (
            <>
              <div className="frm">
                <svg width="150" height="96" viewBox="0 0 150 96" aria-hidden="true" fill="#14323A" shapeRendering="crispEdges">
                  {franjas.map(([x, w, h]) => <rect key={x} x={x} y="0" width={w} height={h} />)}
                </svg>
                <span className="sl" />
              </div>
              <div className="hint">
                Escanea la caja
                <small>Pasa el código de barras por el lector. La app asigna el lote por FEFO.</small>
              </div>
              <span className="soonb"><IcDataMatrix size={15} />Próximamente: GS1 DataMatrix con lote y vencimiento</span>
            </>
          )}

          {aviso?.tipo === 'ok' && (
            <>
              <div className="res ok">
                <span className="bdg"><Insignia tipo="ok" /></span>
                <div style={{ flex: 1 }}>
                  <h2>{aviso.titulo}</h2>
                  <p>{aviso.texto}</p>
                  <div className="meta">
                    <span className="big">+1 caja · {cop(aviso.precio)}</span>
                    <span>Toma del lote <b className="mono">{aviso.lote}</b></span>
                    <span>Vence {fecha(aviso.vence)}</span>
                    <span>FEFO automático</span>
                  </div>
                </div>
              </div>
              <div className="hint" style={{ fontSize: 18, fontWeight: 500 }}>
                Sigue escaneando
                <small>o termina la dispensación a la derecha.</small>
              </div>
            </>
          )}

          {aviso?.tipo === 'bad' && (
            <>
              <div className="res bad shake">
                <span className="bdg"><Insignia tipo="bad" /></span>
                <div style={{ flex: 1 }}>
                  <h2>{aviso.titulo}</h2>
                  <p>{aviso.texto}</p>
                  {aviso.loteId && aviso.lote && (
                    <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14 }}>¿No hay cajas de {aviso.lote} en el estante?</span>
                      <button className="b d" type="button" onClick={() => void reportarFaltante(aviso.loteId!, aviso.lote!)}>
                        <IcBandera size={15} />Reportar faltante
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="hint" style={{ fontSize: 18, fontWeight: 500 }}>
                No se vendió ni se cobró
                <small>Aparta la caja y escanea la siguiente.</small>
              </div>
            </>
          )}

          {aviso?.tipo === 'paid' && (
            <>
              <div className="res ok">
                <span className="bdg"><Insignia tipo="ok" /></span>
                <div style={{ flex: 1 }}>
                  <h2>Venta cobrada</h2>
                  <p>Comprobante N.º {aviso.venta.numero} impreso.</p>
                  <div className="meta">
                    <span className="big">{cop(aviso.venta.total)}</span>
                    <span>{nombrePago[aviso.venta.medioPago]}</span>
                    <button type="button" className="lnk" style={{ color: 'inherit' }} onClick={() => setComprobante(aviso.venta)}>
                      <IcImprimir size={15} /> Ver comprobante
                    </button>
                  </div>
                </div>
              </div>
              <div className="hint" style={{ fontSize: 18, fontWeight: 500 }}>
                Lista para la siguiente venta
                <small>Escanea la primera caja del próximo cliente.</small>
              </div>
            </>
          )}

          {aviso?.tipo === 'info' && (
            <div className="res info">
              <span className="bdg"><IcBandera size={30} /></span>
              <div style={{ flex: 1 }}>
                <h2>{aviso.titulo}</h2>
                <p>{aviso.texto}</p>
              </div>
            </div>
          )}

          <div className="sims">
            <span className="mono" style={{ fontSize: 11, color: '#7FA2A8', marginRight: 4 }}>SIMULAR LECTURA</span>
            {simulaciones.map(([t, ean]) => (
              <button key={ean} className="sim" type="button" onClick={() => leer(ean)}>{t}</button>
            ))}
            <button className="sim" type="button" onClick={reiniciar}>Reiniciar</button>
          </div>
        </section>

        <aside className="side">
          <div className="sh">
            <h2>Esta venta</h2>
            <span className="mu" style={{ fontSize: 12.5 }}>{nCajas} {nCajas === 1 ? 'caja' : 'cajas'}</span>
          </div>

          <div className="items">
            {lineas.length === 0 ? (
              <div className="empty">
                <IcDocumento size={28} />
                <span>Los productos que escanees<br />aparecen aquí con su precio.</span>
              </div>
            ) : lineas.map((l) => (
              <div className="it2" key={`${l.pid}-${l.lote}`}>
                <span className="q">{l.n}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{l.nombre}</b>
                  <small>Lote <span className="mono">{l.lote}</span> · {l.n} × {cop(l.precio)}</small>
                </div>
                <b className="num" style={{ fontSize: 14.5 }}>{cop(l.n * l.precio)}</b>
              </div>
            ))}
          </div>

          {pUltimo && ordenFefo.length > 0 && (
            <div className="fefo">
              <span className="ttl">Orden FEFO · {pUltimo.nombreComercial}</span>
              {ordenFefo.map((l, i) => {
                const enVenta = lineas.find((x) => x.pid === pUltimo.id && x.lote === l.codigo)?.n ?? 0
                return (
                  <div key={l.id} className={`fl2 ${l.retenido ? 'fal' : i === 0 ? 'on' : ''}`}>
                    <span className="n">{i + 1}</span>
                    <span className="mono">{l.codigo}</span>
                    <span className="mu">{fecha(l.fechaVencimiento)}</span>
                    <span className="r2">{l.cantidad - enVenta} cajas</span>
                  </div>
                )
              })}
              {ordenFefo[0] && !ordenFefo[0].retenido && (
                <button className="lnk" type="button" onClick={() => void reportarFaltante(ordenFefo[0].id, ordenFefo[0].codigo)}>
                  No encuentro {ordenFefo[0].codigo} · reportar faltante
                </button>
              )}
              {ordenFefo.some((l) => l.retenido) && (
                <span style={{ fontSize: 12.5, color: 'var(--ba)' }}>
                  {ordenFefo.find((l) => l.retenido)!.codigo} retenido hasta que el regente lo cuente.
                </span>
              )}
            </div>
          )}

          <div className="foot">
            <div className="tot">
              <span>Total a cobrar</span>
              <b className="num">{cop(total)}</b>
            </div>
            <div className="seg" role="group" aria-label="Medio de pago" style={{ width: '100%' }}>
              {(Object.keys(nombrePago) as MedioPago[]).map((m) => (
                <button key={m} type="button" className={medio === m ? 'on' : ''} style={{ flex: 1 }} onClick={() => setMedio(m)}>
                  {nombrePago[m]}
                </button>
              ))}
            </div>
            <button className={`b done ${nCajas ? 'p' : 'off'}`} type="button" onClick={() => void cobrar()}>
              <IcChequeo size={18} />{nCajas ? `Cobrar ${cop(total)}` : 'Escanea para cobrar'}
            </button>
            <span className="mu" style={{ fontSize: 11.5, textAlign: 'center' }}>
              Factura electrónica DIAN: próximamente. Hoy se imprime el comprobante de venta.
            </span>
          </div>
        </aside>
      </div>

      <Comprobante venta={comprobante} cerrar={() => { setComprobante(null); enfocar() }} />
      {camara && (
        <EscanerCamara
          alLeer={leer}
          cerrar={() => setCamara(false)}
          resumen={nCajas ? `Listo · ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'} · ${cop(total)}` : 'Cerrar cámara'}
        />
      )}
    </div>
  )
}

function Insignia({ tipo }: { tipo: 'ok' | 'bad' }) {
  return tipo === 'ok' ? <IcChequeo size={34} strokeWidth="2.4" /> : <IcCerrar size={34} strokeWidth="2.4" />
}

function Comprobante({ venta, cerrar }: { venta: Venta | null; cerrar: () => void }) {
  const db = api.useDb()
  if (!venta) return null
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth>
      <DialogContent>
        <div id="comprobante" className="mono" style={{ fontSize: 12.5 }}>
          <div style={{ textAlign: 'center', fontWeight: 600 }}>{db.configuracion.nombreDrogueria}</div>
          <div style={{ textAlign: 'center' }}>Comprobante interno de venta N.º {venta.numero}</div>
          <div style={{ textAlign: 'center', marginBottom: 12 }}>{fechaHora(venta.fecha)}</div>
          {venta.detalles.map((d, i) => {
            const p = api.producto(d.productoId)
            const l = api.lote(d.loteId)
            return (
              <div key={i} style={{ marginBottom: 8 }}>
                <div>{p.nombreComercial}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{d.cantidad} × {cop(d.precioUnitario)} · lote {l.codigo}</span>
                  <span>{cop(d.subtotal)}</span>
                </div>
              </div>
            )
          })}
          <div style={{ borderTop: '1px dashed #999', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
            <span>TOTAL</span><span>{cop(venta.total)}</span>
          </div>
          <div>Medio de pago: {nombrePago[venta.medioPago]}</div>
          <div>Atendió: {api.usuario(venta.usuarioId)?.nombre}</div>
          <div className="mu" style={{ marginTop: 12, fontSize: 11 }}>Este documento no es factura electrónica.</div>
        </div>
      </DialogContent>
      <DialogActions>
        <button type="button" className="b s" onClick={cerrar}>Cerrar</button>
        <button type="button" className="b p" onClick={() => window.print()}><IcImprimir size={15} />Imprimir</button>
      </DialogActions>
    </Dialog>
  )
}
