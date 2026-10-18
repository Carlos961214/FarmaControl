import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box, Button, ButtonBase, Chip, Dialog, DialogActions, DialogContent, IconButton, InputBase, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import QrCodeScannerOutlined from '@mui/icons-material/QrCodeScannerOutlined'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import BlockRounded from '@mui/icons-material/BlockRounded'
import PrintOutlined from '@mui/icons-material/PrintOutlined'
import { c } from '../theme'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MedioPago, type Venta } from '../api/types'
import { Avatar, Logo, MarcaIcono, Mono, Tag } from '../components/ui'
import { cop, fecha, fechaHora } from '../utils/formato'

type Aviso =
  | { tipo: 'ok'; productoId: string; loteCodigo: string; vence: string; precio: number; nombre: string; loteId: string }
  | { tipo: 'error'; titulo: string; texto: string }
  | { tipo: 'faltante'; texto: string }
  | { tipo: 'pagado'; venta: Venta }
  | null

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

  const enfocar = () => setTimeout(() => entrada.current?.focus(), 0)

  const leer = (ean: string) => {
    if (!ean.trim()) return
    try {
      const p = db.productos.find((x) => x.ean === ean.trim())
      const r = api.escanear(ean, p ? carrito[p.id] ?? 0 : 0)
      setCarrito((cur) => ({ ...cur, [r.producto.id]: (cur[r.producto.id] ?? 0) + 1 }))
      setUltimo(r.producto.id)
      setAviso({ tipo: 'ok', productoId: r.producto.id, nombre: r.producto.nombreComercial, loteCodigo: r.lote.codigo, loteId: r.lote.id, vence: r.lote.fechaVencimiento, precio: r.producto.precioVenta })
    } catch (e) {
      const err = e as ApiError
      const titulos: Record<string, string> = {
        PRODUCTO_APAGADO: 'No vender',
        INVIMA_NO_VIGENTE: 'No vender',
        SIN_LOTES_DISPONIBLES: 'No vender',
        PRODUCTO_NO_ENCONTRADO: 'Código desconocido',
      }
      setAviso({ tipo: 'error', titulo: titulos[err.codigo] ?? 'No se pudo leer', texto: err.message })
    }
    setCodigo('')
    enfocar()
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    leer(codigo)
  }

  const cambiarCantidad = (pid: string, delta: number) => {
    setCarrito((cur) => {
      const n = (cur[pid] ?? 0) + delta
      const disponibles = api.stock(pid).disponibles
      if (n > disponibles) return cur
      const sig = { ...cur }
      if (n <= 0) delete sig[pid]
      else sig[pid] = n
      return sig
    })
    enfocar()
  }

  // Reparte cada producto en sus lotes por FEFO solo para mostrarlo; el core lo vuelve a calcular al cobrar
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

  const cobrar = () => {
    try {
      const venta = api.crearVenta(Object.entries(carrito).map(([productoId, cantidad]) => ({ productoId, cantidad })), medio, usuario.id)
      setCarrito({})
      setUltimo(null)
      setAviso({ tipo: 'pagado', venta })
      setComprobante(venta)
    } catch (e) {
      setAviso({ tipo: 'error', titulo: 'No se pudo cobrar', texto: (e as ApiError).message })
    }
    enfocar()
  }

  const reportarFaltante = (loteId: string, codigoLote: string) => {
    api.reportarFaltante(loteId, usuario.id)
    // Las cajas de ese lote que estaban en la venta se reasignan al siguiente lote por FEFO
    setAviso({ tipo: 'faltante', texto: `${codigoLote} retenido hasta que el regente lo cuente. Las cajas de esta venta se toman del siguiente lote por FEFO.` })
    enfocar()
  }

  const ordenFefo = ultimo ? api.lotesFefo(ultimo) : []
  const pUltimo = ultimo ? api.producto(ultimo) : null

  const simulaciones = [
    ['Analgesil 500', '07701234567897'],
    ['Ibufen 400', '07703456789011'],
    ['Presiocard Plus (apagado)', '07702345678904'],
    ['Loratin 10 (INVIMA no vigente)', '07706789012342'],
    ['Gastrol 20 (cuarentena)', '07705678901235'],
    ['Código desconocido', '07709999999999'],
  ]

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: c.bg, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: 1.5, px: { xs: 2, md: 3 }, background: `linear-gradient(90deg, ${c.brand}, ${c.brand2})`, color: '#fff' }}>
        <MarcaIcono size={28} />
        <Box sx={{ display: { xs: 'none', sm: 'block' } }}><Logo claro /></Box>
        <Typography sx={{ fontWeight: 600, ml: 1 }}>Modo venta</Typography>
        <Chip size="small" label="Lector conectado" sx={{ bgcolor: 'rgba(95,211,169,.16)', color: '#9BE7C9', display: { xs: 'none', md: 'flex' } }} />
        <Box sx={{ flex: 1 }} />
        <Button size="small" onClick={() => nav(usuario.rol === 'auxiliar' ? '/inicio' : '/inventario')} sx={{ color: '#fff', border: '1px solid rgba(255,255,255,.25)' }}>Cambiar a inventario</Button>
        <Avatar nombre={usuario.nombre} />
      </Box>

      <Box sx={{ flex: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 400px' }, gap: 2.5, p: { xs: 2, md: 3 }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Box component="form" onSubmit={enviar} sx={{ bgcolor: '#fff', border: `1px solid ${c.bd}`, borderRadius: '12px', p: { xs: 2.5, md: 4 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
              <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: c.prs, color: c.pr, display: 'grid', placeItems: 'center' }}><QrCodeScannerOutlined /></Box>
              <Box>
                <Typography sx={{ fontSize: 20, fontWeight: 600 }}>Escanea la caja</Typography>
                <Typography sx={{ color: c.mu, fontSize: 13.5 }}>Pasa el código de barras por el lector. La app asigna el lote por FEFO.</Typography>
              </Box>
            </Box>
            <InputBase
              inputRef={entrada}
              autoFocus
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              placeholder="Código de barras (EAN)"
              inputProps={{ inputMode: 'numeric', 'aria-label': 'Código de barras' }}
              sx={{ width: '100%', height: 48, px: 2, border: `1px solid ${c.bd}`, borderRadius: '8px', fontFamily: "'Geist Mono', monospace", fontSize: 18, '&.Mui-focused': { borderColor: c.pr, boxShadow: '0 0 0 3px rgba(30,122,98,.14)' } }}
            />
            <Typography sx={{ fontSize: 12, color: c.mu, mt: 1 }}>Próximamente: GS1 DataMatrix con lote y vencimiento</Typography>

            {aviso && <Resultado aviso={aviso} onFaltante={reportarFaltante} onVerComprobante={(v) => setComprobante(v)} />}
          </Box>

          <Box sx={{ bgcolor: '#fff', border: `1px dashed ${c.bd}`, borderRadius: '12px', p: 2 }}>
            <Typography sx={{ fontSize: 11.5, letterSpacing: '.08em', color: c.mu, mb: 1 }}>SIMULAR LECTURA (DEMO)</Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {simulaciones.map(([t, ean]) => <Button key={ean} size="small" variant="outlined" onClick={() => leer(ean)}>{t}</Button>)}
              <Button size="small" onClick={() => { setCarrito({}); setAviso(null); setUltimo(null); enfocar() }}>Reiniciar</Button>
            </Box>
          </Box>
        </Box>

        <Box sx={{ bgcolor: '#fff', border: `1px solid ${c.bd}`, borderRadius: '12px', display: 'flex', flexDirection: 'column', position: { md: 'sticky' }, top: 24 }}>
          <Box sx={{ px: 2.5, py: 1.75, borderBottom: `1px solid ${c.bd2}`, display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="h2">Esta venta</Typography>
            <Typography sx={{ fontSize: 12.5, color: c.mu }}>{nCajas} {nCajas === 1 ? 'caja' : 'cajas'}</Typography>
          </Box>
          <Box sx={{ minHeight: 120 }}>
            {lineas.length === 0 && <Typography sx={{ p: 3, color: c.mu, fontSize: 13.5, textAlign: 'center' }}>Los productos que escanees aparecen aquí con su precio.</Typography>}
            {Object.keys(carrito).map((pid) => {
              const ls = lineas.filter((l) => l.pid === pid)
              const p = api.producto(pid)
              return (
                <Box key={pid} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2.5, py: 1.25, borderBottom: `1px solid ${c.bd2}` }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 500, fontSize: 13.5 }}>{p.nombreComercial}</Typography>
                    <Typography sx={{ fontSize: 12, color: c.mu }}>{ls.map((l) => `Lote ${l.lote} · ${l.n} × ${cop(l.precio)}`).join(' + ')}</Typography>
                  </Box>
                  <IconButton size="small" aria-label="Quitar una caja" onClick={() => cambiarCantidad(pid, -1)}><RemoveRounded fontSize="small" /></IconButton>
                  <Typography sx={{ minWidth: 18, textAlign: 'center', fontWeight: 500 }}>{carrito[pid]}</Typography>
                  <IconButton size="small" aria-label="Agregar una caja" onClick={() => cambiarCantidad(pid, 1)}><AddRounded fontSize="small" /></IconButton>
                  <Typography sx={{ minWidth: 72, textAlign: 'right', fontWeight: 500 }}>{cop(carrito[pid] * p.precioVenta)}</Typography>
                </Box>
              )
            })}
          </Box>

          {pUltimo && ordenFefo.length > 0 && (
            <Box sx={{ px: 2.5, py: 1.5, bgcolor: '#FBFBF9', borderBottom: `1px solid ${c.bd2}` }}>
              <Typography sx={{ fontSize: 12, color: c.mu, mb: 0.75 }}>Orden FEFO · {pUltimo.nombreComercial}</Typography>
              {ordenFefo.map((l, i) => {
                const enVenta = lineas.find((x) => x.pid === pUltimo.id && x.lote === l.codigo)?.n ?? 0
                return (
                  <Box key={l.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, fontSize: 13, py: 0.25 }}>
                    <Box sx={{ width: 18, height: 18, borderRadius: '4px', bgcolor: i === 0 ? c.pr : c.mub, color: i === 0 ? '#fff' : c.mu, fontSize: 11, display: 'grid', placeItems: 'center', fontWeight: 600 }}>{i + 1}</Box>
                    <Mono>{l.codigo}</Mono>
                    <Box sx={{ color: c.mu }}>{fecha(l.fechaVencimiento)}</Box>
                    <Box sx={{ flex: 1 }} />
                    <Box>{l.cantidad - enVenta} cajas</Box>
                  </Box>
                )
              })}
            </Box>
          )}

          <Box sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography sx={{ color: c.mu }}>Total a cobrar</Typography>
              <Typography sx={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>{cop(total)}</Typography>
            </Box>
            <ToggleButtonGroup exclusive fullWidth size="small" value={medio} onChange={(_, v) => v && setMedio(v)} aria-label="Medio de pago">
              <ToggleButton value="efectivo">Efectivo</ToggleButton>
              <ToggleButton value="tarjeta">Tarjeta</ToggleButton>
              <ToggleButton value="transferencia">Transferencia</ToggleButton>
            </ToggleButtonGroup>
            <Button variant="contained" size="large" disabled={!nCajas} onClick={cobrar} sx={{ height: 46, fontSize: 15 }}>
              {nCajas ? `Cobrar ${cop(total)}` : 'Escanea para cobrar'}
            </Button>
            <Typography sx={{ fontSize: 12, color: c.mu }}>Factura electrónica DIAN: próximamente. Hoy se imprime el comprobante de venta.</Typography>
          </Box>
        </Box>
      </Box>

      <Comprobante venta={comprobante} cerrar={() => { setComprobante(null); enfocar() }} />
    </Box>
  )
}

function Resultado({ aviso, onFaltante, onVerComprobante }: { aviso: NonNullable<Aviso>; onFaltante: (loteId: string, codigo: string) => void; onVerComprobante: (v: Venta) => void }) {
  if (aviso.tipo === 'ok') {
    return (
      <Box sx={{ mt: 2.5, p: 2.5, borderRadius: '10px', bgcolor: c.okb, border: `1px solid ${c.okl}` }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: c.ok }}>
          <CheckCircleRounded />
          <Typography sx={{ fontWeight: 600, fontSize: 17 }}>{aviso.nombre} · +1 caja · {cop(aviso.precio)}</Typography>
        </Box>
        <Typography sx={{ mt: 1 }}>Toma del lote <Mono sx={{ fontWeight: 600 }}>{aviso.loteCodigo}</Mono> · vence {fecha(aviso.vence)} <Tag tono="ok">FEFO automático</Tag></Typography>
        <Typography sx={{ fontSize: 13, color: c.mu, mt: 0.5 }}>Sigue escaneando o termina la dispensación a la derecha.</Typography>
        <ButtonBase onClick={() => onFaltante(aviso.loteId, aviso.loteCodigo)} sx={{ mt: 1.5, fontSize: 13, color: c.ba, textDecoration: 'underline' }}>
          ¿No hay cajas de {aviso.loteCodigo} en el estante? Reportar faltante
        </ButtonBase>
      </Box>
    )
  }
  if (aviso.tipo === 'error') {
    return (
      <Box sx={{ mt: 2.5, p: 2.5, borderRadius: '10px', bgcolor: c.bab, border: `1px solid ${c.bal}` }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: c.ba }}>
          <BlockRounded />
          <Typography sx={{ fontWeight: 600, fontSize: 17 }}>{aviso.titulo}</Typography>
        </Box>
        <Typography sx={{ mt: 1 }}>{aviso.texto}</Typography>
        <Typography sx={{ fontSize: 13, color: c.mu, mt: 0.5 }}>No se vendió ni se cobró. Aparta la caja y escanea la siguiente.</Typography>
      </Box>
    )
  }
  if (aviso.tipo === 'faltante') {
    return (
      <Box sx={{ mt: 2.5, p: 2.5, borderRadius: '10px', bgcolor: c.inb, border: `1px solid ${c.inl}` }}>
        <Typography sx={{ fontWeight: 600, color: c.in }}>Faltante reportado al regente</Typography>
        <Typography sx={{ mt: 0.5 }}>{aviso.texto}</Typography>
      </Box>
    )
  }
  return (
    <Box sx={{ mt: 2.5, p: 2.5, borderRadius: '10px', bgcolor: c.prs, border: `1px solid ${c.okl}` }}>
      <Typography sx={{ fontWeight: 600, fontSize: 17 }}>{cop(aviso.venta.total)} · {aviso.venta.medioPago}</Typography>
      <Typography sx={{ mt: 0.5 }}>Comprobante {aviso.venta.numero} impreso. Lista para la siguiente venta.</Typography>
      <Typography sx={{ fontSize: 13, color: c.mu }}>Escanea la primera caja del próximo cliente.</Typography>
      <Button size="small" startIcon={<PrintOutlined />} onClick={() => onVerComprobante(aviso.venta)} sx={{ mt: 1 }}>Ver comprobante</Button>
    </Box>
  )
}

function Comprobante({ venta, cerrar }: { venta: Venta | null; cerrar: () => void }) {
  const db = api.useDb()
  if (!venta) return null
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth>
      <DialogContent>
        <Box id="comprobante" sx={{ fontFamily: "'Geist Mono', monospace", fontSize: 12.5 }}>
          <Typography sx={{ textAlign: 'center', fontWeight: 600, fontFamily: 'inherit' }}>{db.configuracion.nombreDrogueria}</Typography>
          <Typography sx={{ textAlign: 'center', fontFamily: 'inherit', fontSize: 12 }}>Comprobante interno de venta N.º {venta.numero}</Typography>
          <Typography sx={{ textAlign: 'center', fontFamily: 'inherit', fontSize: 12, mb: 1.5 }}>{fechaHora(venta.fecha)}</Typography>
          {venta.detalles.map((d, i) => {
            const p = api.producto(d.productoId)
            const l = api.lote(d.loteId)
            return (
              <Box key={i} sx={{ mb: 1 }}>
                <Box>{p.nombreComercial}</Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{d.cantidad} × {cop(d.precioUnitario)} · lote {l.codigo}</span>
                  <span>{cop(d.subtotal)}</span>
                </Box>
              </Box>
            )
          })}
          <Box sx={{ borderTop: '1px dashed #999', mt: 1, pt: 1, display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
            <span>TOTAL</span><span>{cop(venta.total)}</span>
          </Box>
          <Box>Medio de pago: {venta.medioPago}</Box>
          <Box>Atendió: {api.usuario(venta.usuarioId)?.nombre}</Box>
          <Box sx={{ mt: 1.5, fontSize: 11, color: c.mu }}>Este documento no es factura electrónica.</Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={cerrar}>Cerrar</Button>
        <Button variant="contained" startIcon={<PrintOutlined />} onClick={() => window.print()}>Imprimir</Button>
      </DialogActions>
    </Dialog>
  )
}
