import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, AlertTitle, AppBar, Avatar as MuiAvatar, Box, Button, Chip, Collapse, Fade,
  Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControl, FormControlLabel, FormLabel, IconButton, Paper,
  Radio, RadioGroup, Stack, TextField, Toolbar, Tooltip, Typography,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MedioPago, type Venta } from '../api/types'
import type { ResultadoLectura } from '../components/EscanerCamara'
import { IcBandera, IcChequeo, IcDocumento, IcEscanear, IcImprimir, IcInventario, IcSalir, Marca } from '../components/iconos'
import { cop, fecha, fechaHora } from '../utils/formato'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

type Aviso =
  | { tipo: 'ok'; cantidad: number; titulo: string; texto: string; precio: number; lote: string; loteId: string; vence: string }
  | { tipo: 'bad'; titulo: string; texto: string; lote?: string; loteId?: string }
  | { tipo: 'info'; titulo: string; texto: string }
  | { tipo: 'paid'; venta: Venta }
  | null

type ProductoPendiente = {
  productoId: string
  ean: string
  nombre: string
  detalle: string
}

const nombrePago: Record<MedioPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

export default function Vender() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const db = api.useDb()
  const nav = useNavigate()
  const [faseVenta, setFaseVenta] = useState<'escanear' | 'cantidad'>('escanear')
  const [ingresoManual, setIngresoManual] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [ultimoCodigoValidado, setUltimoCodigoValidado] = useState('')
  const [cantidadAgregar, setCantidadAgregar] = useState('1')
  const [productoPendiente, setProductoPendiente] = useState<ProductoPendiente | null>(null)
  const [carrito, setCarrito] = useState<Record<string, number>>({})
  const [aviso, setAviso] = useState<Aviso>(null)
  const [lotesAbiertos, setLotesAbiertos] = useState<string | null>(null)
  const [medio, setMedio] = useState<MedioPago>('efectivo')
  const [comprobante, setComprobante] = useState<Venta | null>(null)
  const [camara, setCamara] = useState(true)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [procesandoCobro, setProcesandoCobro] = useState(false)
  const cantidadSolicitada = Number(cantidadAgregar)
  const cantidadValida = Number.isSafeInteger(cantidadSolicitada) && cantidadSolicitada > 0

  const mostrarErrorEscaneo = (error: unknown, ean: string): ResultadoLectura => {
    const err = error as ApiError
    const titulos: Record<string, string> = {
      PRODUCTO_APAGADO: 'Producto no disponible',
      INVIMA_NO_VIGENTE: 'Producto no disponible',
      SIN_LOTES_DISPONIBLES: 'Sin existencias disponibles',
      PRODUCTO_NO_ENCONTRADO: 'Código no encontrado',
    }
    const detalles: Record<string, string> = {
      PRODUCTO_APAGADO: 'Producto desactivado.',
      INVIMA_NO_VIGENTE: 'Registro INVIMA no vigente.',
      SIN_LOTES_DISPONIBLES: 'No quedan cajas vendibles.',
      PRODUCTO_NO_ENCONTRADO: 'No aparece en el catálogo.',
    }
    const pr = db.productos.find((x) => api.mismoEan(x.ean, ean))
    const fefo = pr ? api.lotesFefo(pr.id)[0] : undefined
    const titulo = titulos[err.codigo] ?? 'No se pudo validar'
    const detalle = detalles[err.codigo] ?? 'Intenta de nuevo o ingresa el código.'
    setAviso({ tipo: 'bad', titulo, texto: detalle, lote: fefo?.codigo, loteId: fefo?.id })
    return { ok: false, titulo, detalle }
  }

  const leer = (ean: string): ResultadoLectura => {
    if (!ean.trim()) {
      setAviso({ tipo: 'bad', titulo: 'Código vacío', texto: 'Escribe el código de barras del producto.' })
      return { ok: false, titulo: 'Código vacío', detalle: 'Ingresa un código de barras.' }
    }
    try {
      const productoEnCarrito = db.productos.find((p) => api.mismoEan(p.ean, ean))
      const cantidadEnCarrito = productoEnCarrito ? carrito[productoEnCarrito.id] ?? 0 : 0
      const r = api.escanear(ean, cantidadEnCarrito)
      setProductoPendiente({
        productoId: r.producto.id,
        ean,
        nombre: r.producto.nombreComercial,
        detalle: `${r.producto.principios.map((x) => `${x.nombre} ${x.concentracion}`).join(' · ')} · ${api.textoPresentacion(r.producto)}`,
      })
      setUltimoCodigoValidado(ean.trim())
      setCantidadAgregar('1')
      setFaseVenta('cantidad')
      setAviso(null)
      setCamara(false)
      setCodigo('')
      return { ok: true, titulo: `${r.producto.nombreComercial} identificado`, detalle: 'Indica la cantidad para agregarlo.' }
    } catch (e) {
      return mostrarErrorEscaneo(e, ean)
    }
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (leer(codigo).ok) setIngresoManual(false)
  }

  const agregarProducto = () => {
    if (!productoPendiente) return
    if (!cantidadValida || cantidadSolicitada > disponiblePendiente) {
      setAviso({
        tipo: 'bad',
        titulo: 'Cantidad no disponible',
        texto: `Ingresa una cantidad entre 1 y ${disponiblePendiente} cajas.`,
      })
      return
    }
    try {
      const enCarrito = carrito[productoPendiente.productoId] ?? 0
      const r = api.escanear(productoPendiente.ean, enCarrito + cantidadSolicitada - 1)
      setCarrito((actual) => ({
        ...actual,
        [r.producto.id]: (actual[r.producto.id] ?? 0) + cantidadSolicitada,
      }))
      setAviso({
        tipo: 'ok',
        cantidad: cantidadSolicitada,
        titulo: r.producto.nombreComercial,
        texto: `${r.producto.principios.map((x) => `${x.nombre} ${x.concentracion}`).join(' · ')} · ${api.textoPresentacion(r.producto)}`,
        precio: r.producto.precioVenta,
        lote: r.lote.codigo,
        loteId: r.lote.id,
        vence: r.lote.fechaVencimiento,
      })
      setProductoPendiente(null)
      setCantidadAgregar('1')
      setFaseVenta('escanear')
      setCamara(true)
    } catch (e) {
      mostrarErrorEscaneo(e, productoPendiente.ean)
    }
  }

  const actualizarCantidad = (pid: string, cantidad: number) => {
    if (!Number.isSafeInteger(cantidad) || cantidad < 0) {
      setAviso({ tipo: 'bad', titulo: 'Cantidad inválida', texto: 'Ingresa un número entero igual o mayor que cero.' })
      return
    }

    const disponibles = api.lotesFefo(pid).reduce((total, lote) => total + lote.cantidad, 0)
    if (cantidad > disponibles && cantidad > (carrito[pid] ?? 0)) {
      setAviso({ tipo: 'bad', titulo: 'Stock insuficiente', texto: `Solo hay ${disponibles} cajas disponibles de este producto.` })
      return
    }

    setCarrito((actual) => {
      const actualizado = { ...actual }
      if (cantidad === 0) delete actualizado[pid]
      else actualizado[pid] = cantidad
      return actualizado
    })
    if (cantidad === 0) setLotesAbiertos((actual) => actual === pid ? null : actual)
    setAviso(null)
  }

  const lineas = Object.entries(carrito).flatMap(([pid, cant]) => {
    const p = api.producto(pid)
    const res: { pid: string; nombre: string; lote: string; vence: string; n: number; precio: number }[] = []
    let falta = cant
    for (const l of api.lotesFefo(pid)) {
      if (!falta) break
      const toma = Math.min(falta, l.cantidad)
      res.push({ pid, nombre: p.nombreComercial, lote: l.codigo, vence: l.fechaVencimiento, n: toma, precio: p.precioVenta })
      falta -= toma
    }
    return res
  })
  const total = lineas.reduce((s, l) => s + l.n * l.precio, 0)
  const nCajas = Object.values(carrito).reduce((s, n) => s + n, 0)
  const disponiblePendiente = productoPendiente
    ? api.lotesFefo(productoPendiente.productoId).reduce((total, lote) => total + lote.cantidad, 0)
      - (carrito[productoPendiente.productoId] ?? 0)
    : 0
  const cerrarCamara = () => {
    setCamara(false)
  }

  const cobrar = async () => {
    if (!nCajas || procesandoCobro) return
    setProcesandoCobro(true)
    try {
      const venta = await api.crearVenta(
        Object.entries(carrito).map(([productoId, cantidad]) => ({ productoId, cantidad })),
        medio,
      )
      setCarrito({})
      setLotesAbiertos(null)
      setCheckoutOpen(false)
      setProductoPendiente(null)
      setFaseVenta('escanear')
      setAviso({ tipo: 'paid', venta })
      setComprobante(venta)
    } catch (e) {
      setCheckoutOpen(false)
      setAviso({ tipo: 'bad', titulo: 'No se pudo cobrar', texto: (e as ApiError).message })
    } finally {
      setProcesandoCobro(false)
    }
  }

  const reportarFaltante = async (loteId: string, codigoLote: string) => {
    try {
      await api.reportarFaltante(loteId)
      setAviso({ tipo: 'info', titulo: 'Faltante reportado al regente', texto: `${codigoLote} queda retenido hasta que el regente lo cuente. Las cajas de esta venta se toman del siguiente lote por FEFO.` })
    } catch (e) {
      setAviso({ tipo: 'bad', titulo: 'No se pudo reportar el faltante', texto: (e as ApiError).message })
    }
  }



  const inicial = usuario.nombre.trim().charAt(0).toUpperCase()
  const nProductos = Object.keys(carrito).length
  const resumenCarrito = `${nProductos} ${nProductos === 1 ? 'producto' : 'productos'} · ${cop(total)}`

  return (
    <Box sx={{ minHeight: { xs: '100dvh', sm: '100vh' }, display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      <AppBar component="header" position="static" elevation={0} sx={{ bgcolor: '#14323A' }}>
        <Toolbar sx={{ minHeight: { xs: 'calc(58px + env(safe-area-inset-top))', sm: 64 }, pt: { xs: 'env(safe-area-inset-top)', sm: 0 }, gap: { xs: 1, sm: 1.5 }, px: { xs: 1.5, sm: 3 } }}>
          <Marca size={32} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>FarmaControl</Typography>
            <Typography variant="caption" sx={{ color: '#B9CFD0' }}>Punto de venta</Typography>
          </Box>
          <Box sx={{ flexGrow: 1 }} />
          <Button
            color="inherit"
            variant="outlined"
            size="small"
            startIcon={<IcInventario size={16} />}
            onClick={() => nav(usuario.rol === 'auxiliar' ? '/modo' : '/inicio')}
            sx={{ borderColor: 'rgba(255,255,255,.28)', minWidth: 0, minHeight: 40, borderRadius: 2.5 }}
          >
            <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{usuario.rol === 'auxiliar' ? 'Modos' : 'Inicio'}</Box>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Cambiar de vista</Box>
          </Button>
          <MuiAvatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 14 }}>{inicial}</MuiAvatar>
          <Typography variant="body2" sx={{ display: { xs: 'none', md: 'block' }, whiteSpace: 'nowrap' }}>
            {usuario.nombre}
          </Typography>
          <Tooltip title="Cerrar sesión">
            <IconButton color="inherit" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }} sx={{ width: 40, height: 40 }}>
              <IcSalir size={18} />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box
        component="div"
        role="main"
        sx={{
          width: '100%',
          maxWidth: 1600,
          mx: 'auto',
          p: { xs: 1.5, sm: 2.5, lg: 3 },
          pb: { xs: 'calc(150px + env(safe-area-inset-bottom))', lg: 3 },
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.4fr) minmax(360px, .9fr)' },
          alignItems: 'start',
          alignContent: 'start',
          gap: { xs: 1.5, lg: 3 },
          flex: 1,
        }}
      >
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 3 }, borderRadius: 2 }}>
            <Stack spacing={{ xs: 1.75, sm: 2.5 }}>
              <Stack direction="row" sx={{ gap: 1.5, justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                  <Typography variant="h5" sx={{ fontSize: { xs: 21, sm: 24 }, fontWeight: 700, color: '#14323A' }}>
                    {faseVenta === 'escanear' ? 'Escanea productos' : 'Confirma la cantidad'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {faseVenta === 'escanear' ? 'La cámara está lista para leer el siguiente producto.' : 'Revisa la cantidad antes de añadir al carrito.'}
                  </Typography>
                </Box>
                <Chip size="small" color="primary" variant="outlined" label="Venta activa" />
              </Stack>

              <Fade key={faseVenta} in timeout={260}>
                <Box>
                  {faseVenta === 'escanear' ? (
                    <Stack spacing={{ xs: 1.5, sm: 2 }}>
                      <Alert severity="info" icon={<IcEscanear size={20} />} sx={{ borderRadius: 2 }}>
                        <AlertTitle>Escanea el siguiente producto</AlertTitle>
                        También puedes ingresar el código manualmente desde la cámara.
                      </Alert>
                      {!camara && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1 }}>
                          <Button
                            variant="contained"
                            size="large"
                            fullWidth
                            endIcon={<IcEscanear size={18} />}
                            onClick={() => { setAviso(null); setCamara(true) }}
                          >
                            Abrir escáner
                          </Button>
                          {nCajas > 0 && (
                            <Button variant="outlined" size="large" onClick={() => setCheckoutOpen(true)}>
                              Revisar venta
                            </Button>
                          )}
                        </Stack>
                      )}
                    </Stack>
                  ) : productoPendiente ? (
                    <Stack spacing={{ xs: 1.5, sm: 2 }}>
                      <Alert severity="info" icon={<IcChequeo size={20} />} sx={{ borderRadius: 2 }}>
                        <AlertTitle>{productoPendiente.nombre}</AlertTitle>
                        {productoPendiente.detalle}
                        <Typography component="span" variant="body2" sx={{ display: 'block', mt: 0.5 }}>
                          Disponibles para agregar: {disponiblePendiente} {disponiblePendiente === 1 ? 'caja' : 'cajas'}.
                        </Typography>
                      </Alert>
                      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <IconButton
                          aria-label="Disminuir cantidad"
                          size="large"
                          sx={{ width: 52, height: 52, border: 1, borderColor: 'divider', bgcolor: '#F4F8F7', borderRadius: 3.5, '&:hover': { bgcolor: '#E9F3EF' } }}
                          disabled={cantidadSolicitada <= 1}
                          onClick={() => setCantidadAgregar(String(Math.max(1, cantidadSolicitada - 1)))}
                        >
                          <RemoveIcon />
                        </IconButton>
                        <TextField
                          label="Cantidad de cajas"
                          type="number"
                          value={cantidadAgregar}
                          onChange={(e) => setCantidadAgregar(e.target.value)}
                          slotProps={{ htmlInput: { min: 1, max: disponiblePendiente, step: 1, inputMode: 'numeric' } }}
                          error={!cantidadValida || cantidadSolicitada > disponiblePendiente}
                          helperText={
                            !cantidadValida
                              ? 'Ingresa un entero mayor que cero.'
                              : cantidadSolicitada > disponiblePendiente
                                ? `Máximo disponible: ${disponiblePendiente}.`
                                : `Máximo disponible: ${disponiblePendiente}.`
                          }
                          sx={{ width: { xs: 150, sm: 220 }, '& input': { textAlign: 'center', fontSize: 20, fontWeight: 700 } }}
                        />
                        <IconButton
                          aria-label="Aumentar cantidad"
                          size="large"
                          sx={{ width: 52, height: 52, border: 1, borderColor: 'divider', bgcolor: '#F4F8F7', borderRadius: 3.5, '&:hover': { bgcolor: '#E9F3EF' } }}
                          disabled={cantidadSolicitada >= disponiblePendiente}
                          onClick={() => setCantidadAgregar(String(Math.min(disponiblePendiente, cantidadSolicitada + 1)))}
                        >
                          <AddIcon />
                        </IconButton>
                      </Stack>
                      <Button
                        variant="contained"
                        size="large"
                        fullWidth
                        startIcon={<IcChequeo size={18} />}
                        disabled={!cantidadValida || cantidadSolicitada > disponiblePendiente}
                        onClick={agregarProducto}
                      >
                        Añadir al carrito
                      </Button>
                      <Button
                        color="inherit"
                        onClick={() => {
                          setProductoPendiente(null)
                          setCantidadAgregar('1')
                          setFaseVenta('escanear')
                          setCamara(true)
                        }}
                      >
                        Cancelar y escanear otro
                      </Button>
                    </Stack>
                  ) : null}
                </Box>
              </Fade>
            </Stack>
          </Paper>

          {aviso?.tipo === 'ok' && (
            <Alert severity="success" icon={<IcChequeo size={20} />} sx={{ borderRadius: 2, alignItems: 'flex-start' }}>
              <AlertTitle>{aviso.titulo}</AlertTitle>
              <Typography variant="body2">{aviso.texto}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                <Chip
                  size="small"
                  color="primary"
                  label={`+${aviso.cantidad} ${aviso.cantidad === 1 ? 'caja' : 'cajas'} · ${cop(aviso.precio * aviso.cantidad)}`}
                />
                <Chip
                  size="small"
                  variant="outlined"
                  label={aviso.cantidad === 1 ? `Lote ${aviso.lote} · vence ${fecha(aviso.vence)}` : 'Lotes asignados por vencimiento'}
                />
              </Box>
            </Alert>
          )}

          {aviso?.tipo === 'bad' && (
            <Alert severity="error" sx={{ borderRadius: 2, alignItems: 'flex-start' }}>
              <AlertTitle>{aviso.titulo}</AlertTitle>
              <Typography variant="body2">{aviso.texto}</Typography>
              {aviso.loteId && aviso.lote && (
                <Button
                  size="small"
                  color="error"
                  startIcon={<IcBandera size={16} />}
                  onClick={() => void reportarFaltante(aviso.loteId!, aviso.lote!)}
                  sx={{ mt: 1 }}
                >
                  Reportar faltante del lote {aviso.lote}
                </Button>
              )}
            </Alert>
          )}

          {aviso?.tipo === 'info' && (
            <Alert severity="info" icon={<IcBandera size={20} />} sx={{ borderRadius: 2 }}>
              <AlertTitle>{aviso.titulo}</AlertTitle>
              {aviso.texto}
            </Alert>
          )}

          {aviso?.tipo === 'paid' && (
            <Alert
              severity="success"
              action={
                <Button color="inherit" size="small" startIcon={<IcImprimir size={16} />} onClick={() => setComprobante(aviso.venta)}>
                  Ver comprobante
                </Button>
              }
              sx={{ borderRadius: 2 }}
            >
              <AlertTitle>Venta registrada</AlertTitle>
              Comprobante interno N.º {aviso.venta.numero} · {cop(aviso.venta.total)}
            </Alert>
          )}

        </Stack>

        <Paper
          variant="outlined"
          sx={{
            p: { xs: 1.5, sm: 2.5 },
            borderRadius: 2,
            display: 'flex',
            flexDirection: 'column',
            minHeight: { xs: 0, lg: 'calc(100vh - 112px)' },
          }}
        >
          <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#14323A' }}>Venta actual</Typography>
              <Typography variant="body2" color="text.secondary">
                Productos agregados a la venta
              </Typography>
            </Box>
            <Chip
              color={nCajas ? 'primary' : 'default'}
              variant={nCajas ? 'filled' : 'outlined'}
              label={`${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}`}
            />
          </Stack>

          <Divider sx={{ my: { xs: 1.25, sm: 2 } }} />

          <Box sx={{ flex: 1, minHeight: 0, overflowY: { xs: 'visible', lg: 'auto' }, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {lineas.length === 0 ? (
              <Stack spacing={1} sx={{ flex: 1, alignItems: 'center', justifyContent: 'center', py: { xs: 2.5, sm: 5 }, color: 'text.secondary', textAlign: 'center' }}>
                <IcDocumento size={32} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>Aún no hay productos</Typography>
                <Typography variant="body2">Escanea un producto para iniciar la venta.</Typography>
              </Stack>
            ) : Object.entries(carrito).map(([pid, cantidad]) => {
              const p = api.producto(pid)
              const asignaciones = lineas.filter((l) => l.pid === pid)
              const existencias = api.lotesFefo(pid)
              const disponibles = existencias.reduce((total, lote) => total + lote.cantidad, 0)
              const abierto = lotesAbiertos === pid
              const lotePrioritario = existencias[0]
              return (
                <Paper key={pid} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                  <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                    <ControlCantidad
                      cantidad={cantidad}
                      maximo={disponibles}
                      nombre={p.nombreComercial}
                      cambiar={(nuevaCantidad) => actualizarCantidad(pid, nuevaCantidad)}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{p.nombreComercial}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {cantidad} {cantidad === 1 ? 'caja' : 'cajas'} × {cop(p.precioVenta)} cada una
                      </Typography>
                      <Button
                        size="small"
                        variant="text"
                        aria-expanded={abierto}
                        aria-controls={`lots-${pid}`}
                        endIcon={<ExpandMoreIcon sx={{ transform: abierto ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />}
                        onClick={() => setLotesAbiertos((actual) => actual === pid ? null : pid)}
                        sx={{ px: 0, minWidth: 0 }}
                      >
                        {abierto ? 'Ocultar lotes' : `Ver ${asignaciones.length === 1 ? 'lote' : 'lotes'} (${asignaciones.length})`}
                      </Button>
                    </Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {cop(cantidad * p.precioVenta)}
                    </Typography>
                  </Stack>

                  <Collapse in={abierto} unmountOnExit>
                    <Stack id={`lots-${pid}`} spacing={1.5} sx={{ mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                      <Box>
                        <Typography variant="overline" sx={{ fontWeight: 700 }}>Lotes asignados a esta venta</Typography>
                        <Stack spacing={0.75} sx={{ mt: 0.5 }}>
                          {asignaciones.map((l) => (
                            <Paper key={l.lote} variant="outlined" sx={{ px: 1.25, py: 1, borderRadius: 1.5, bgcolor: 'background.default' }}>
                              <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
                                <Box>
                                  <Typography variant="body2" sx={{ fontWeight: 600 }}>Lote {l.lote}</Typography>
                                  <Typography variant="caption" color="text.secondary">Vence {fecha(l.vence)}</Typography>
                                </Box>
                                <Chip size="small" label={`${l.n} ${l.n === 1 ? 'caja' : 'cajas'}`} />
                              </Stack>
                            </Paper>
                          ))}
                        </Stack>
                      </Box>

                      <Divider />

                      <Box>
                        <Typography variant="overline" sx={{ fontWeight: 700 }}>Stock después de esta venta</Typography>
                        <Stack spacing={0.75} sx={{ mt: 0.5 }}>
                          {existencias.map((l) => {
                            const usado = asignaciones.find((x) => x.lote === l.codigo)?.n ?? 0
                            const saldo = Math.max(0, l.cantidad - usado)
                            return (
                              <Stack key={l.id} direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
                                <Box>
                                  <Typography variant="body2" sx={{ fontWeight: 600 }}>Lote {l.codigo}</Typography>
                                  <Typography variant="caption" color="text.secondary">Vence {fecha(l.fechaVencimiento)}</Typography>
                                </Box>
                                <Chip
                                  size="small"
                                  color={l.retenido ? 'error' : 'default'}
                                  variant="outlined"
                                  label={l.retenido ? 'Retenido' : `${saldo} ${saldo === 1 ? 'caja' : 'cajas'}`}
                                />
                              </Stack>
                            )
                          })}
                        </Stack>
                        {lotePrioritario && !lotePrioritario.retenido && (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<IcBandera size={16} />}
                            onClick={() => void reportarFaltante(lotePrioritario.id, lotePrioritario.codigo)}
                            sx={{ mt: 1 }}
                          >
                            Reportar faltante del lote {lotePrioritario.codigo}
                          </Button>
                        )}
                      </Box>
                    </Stack>
                  </Collapse>
                </Paper>
              )
            })}
          </Box>

          <Divider sx={{ my: { xs: 1.25, sm: 2 } }} />

          <Stack
            spacing={{ xs: 1, sm: 1.5 }}
            sx={{
              // En celular y tablet el total y el botón quedan fijos abajo, siempre a la mano
              position: { xs: 'fixed', lg: 'static' },
              left: 0, right: 0, bottom: 0,
              zIndex: { xs: 1100, lg: 'auto' },
              bgcolor: { xs: 'rgba(255,255,255,.96)', lg: 'transparent' },
              backdropFilter: { xs: 'blur(14px)', lg: 'none' },
              borderTop: { xs: 1, lg: 0 },
              borderColor: 'divider',
              boxShadow: { xs: '0 -10px 24px -18px rgba(20,50,58,.4)', lg: 'none' },
              px: { xs: 2, lg: 0 },
              pt: { xs: 1.25, lg: 0 },
              pb: { xs: 'calc(12px + env(safe-area-inset-bottom))', lg: 0 },
              '& .MuiButton-root': { minHeight: { xs: 52, lg: 48 }, borderRadius: { xs: 3.5, lg: 2 }, fontSize: { xs: 16, lg: 15 }, fontWeight: 700 },
            }}
          >
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="body2" color="text.secondary">Total a pagar{nCajas ? ` · ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}` : ''}</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#14323A' }}>{cop(total)}</Typography>
            </Stack>
            <Button
              variant="contained"
              size="large"
              fullWidth
              startIcon={<IcChequeo size={18} />}
              disabled={!nCajas}
              onClick={() => { setAviso(null); setCheckoutOpen(true) }}
            >
              {nCajas ? 'Revisar venta' : 'Escanea para continuar'}
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', display: { xs: 'none', lg: 'block' } }}>
              Se genera un comprobante interno; no es factura electrónica DIAN.
            </Typography>
          </Stack>
        </Paper>
      </Box>

      <Dialog
        open={ingresoManual}
        onClose={() => {
          setIngresoManual(false)
          setCamara(true)
        }}
        fullWidth
        maxWidth="xs"
      >
        <Box component="form" onSubmit={enviar}>
          <DialogTitle>Ingresar código</DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              label="Código de barras"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, ''))
                setAviso(null)
              }}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              autoComplete="off"
              helperText={aviso?.tipo === 'bad' ? aviso.texto : 'Escribe los números del código de barras.'}
              error={aviso?.tipo === 'bad'}
              sx={{ mt: 1 }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2, pt: 0 }}>
            <Button
              color="inherit"
              onClick={() => {
                setIngresoManual(false)
                setCamara(true)
              }}
            >
              Volver al escáner
            </Button>
            <Button type="submit" variant="contained" disabled={!codigo.trim()}>
              Validar código
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={checkoutOpen}
        onClose={() => { if (!procesandoCobro) setCheckoutOpen(false) }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ pb: 1 }}>Revisar y confirmar venta</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            <Box>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Productos ({nCajas} cajas)</Typography>
                <Button size="small" onClick={() => setCheckoutOpen(false)}>Editar venta</Button>
              </Stack>
              <Stack spacing={1} sx={{ mt: 1 }}>
                {Object.entries(carrito).map(([pid, cantidad]) => {
                  const p = api.producto(pid)
                  return (
                    <Paper key={pid} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                      <Stack direction="row" sx={{ gap: 2, justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.nombreComercial}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {cantidad} {cantidad === 1 ? 'caja' : 'cajas'} × {cop(p.precioVenta)} cada una
                          </Typography>
                        </Box>
                        <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {cop(cantidad * p.precioVenta)}
                        </Typography>
                      </Stack>
                    </Paper>
                  )
                })}
              </Stack>
            </Box>

            <Divider />

            <FormControl>
              <FormLabel id="medio-pago-label" sx={{ fontWeight: 600, color: 'text.primary' }}>
                Medio de pago
              </FormLabel>
              <RadioGroup
                row
                aria-labelledby="medio-pago-label"
                name="medio-pago"
                value={medio}
                onChange={(_, value) => {
                  if (value === 'efectivo' || value === 'tarjeta' || value === 'transferencia') setMedio(value)
                }}
                sx={{ flexWrap: 'wrap' }}
              >
                {(Object.keys(nombrePago) as MedioPago[]).map((m) => (
                  <FormControlLabel key={m} value={m} control={<Radio size="small" />} label={nombrePago[m]} />
                ))}
              </RadioGroup>
            </FormControl>

            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'divider', pt: 1.5 }}>
              <Typography variant="body2" color="text.secondary">Total a pagar</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#14323A' }}>{cop(total)}</Typography>
            </Stack>
            <Alert severity="info" sx={{ borderRadius: 2 }}>
              Al confirmar se registrará la venta y se generará un comprobante interno.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button color="inherit" disabled={procesandoCobro} onClick={() => setCheckoutOpen(false)}>
            Volver a la venta
          </Button>
          <Button variant="contained" disabled={!nCajas || procesandoCobro} onClick={() => void cobrar()}>
            {procesandoCobro ? 'Procesando…' : `Confirmar y cobrar ${cop(total)}`}
          </Button>
        </DialogActions>
      </Dialog>

      <Comprobante venta={comprobante} cerrar={() => setComprobante(null)} />
      {camara && (
        <Suspense
          fallback={
            <Box role="status" sx={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'grid', placeItems: 'center', bgcolor: '#000', color: '#fff' }}>
              Abriendo el escáner…
            </Box>
          }
        >
          <EscanerCamara
            alLeer={leer}
            cerrar={cerrarCamara}
            resumen="Cerrar escáner"
            codigoInicial={ultimoCodigoValidado}
            carritoResumen={resumenCarrito}
            verCarrito={cerrarCamara}
            ingresarCodigo={() => {
              setCodigo('')
              setAviso(null)
              setCamara(false)
              setIngresoManual(true)
            }}
          />
        </Suspense>
      )}
    </Box>
  )
}

function Comprobante({ venta, cerrar }: { venta: Venta | null; cerrar: () => void }) {
  const db = api.useDb()
  if (!venta) return null
  const atendio = api.usuario(venta.usuarioId)?.nombre ?? '—'
  return (
    <Dialog open onClose={cerrar} maxWidth="sm" fullWidth>
      <DialogTitle>Comprobante de venta</DialogTitle>
      <DialogContent>
        <Paper id="comprobante" variant="outlined" sx={{ maxWidth: 620, mx: 'auto', p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
          <Stack spacing={0.5} sx={{ alignItems: 'center', textAlign: 'center' }}>
            <Chip size="small" color="primary" variant="outlined" label="Comprobante interno" />
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#14323A' }}>
              {db.configuracion.nombreDrogueria}
            </Typography>
            <Typography variant="subtitle2">Venta N.º {venta.numero}</Typography>
            <Typography variant="caption" color="text.secondary">{fechaHora(venta.fecha)}</Typography>
          </Stack>

          <Divider sx={{ my: 2 }} />

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Atendió</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{atendio}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Medio de pago</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{nombrePago[venta.medioPago]}</Typography>
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />

          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Productos vendidos</Typography>
            {venta.detalles.map((d, i) => {
              const p = api.producto(d.productoId)
              const l = api.lote(d.loteId)
              return (
                <Paper key={`${d.productoId}-${d.loteId}-${i}`} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                  <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.nombreComercial}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{cop(d.subtotal)}</Typography>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {d.cantidad} × {cop(d.precioUnitario)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Lote {l.codigo} · Vence {fecha(l.fechaVencimiento)}
                  </Typography>
                </Paper>
              )
            })}
          </Stack>

          <Divider sx={{ my: 2 }} />

          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Total pagado</Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#14323A' }}>{cop(venta.total)}</Typography>
          </Stack>

          <Alert severity="info" icon={false} sx={{ mt: 2, borderRadius: 2 }}>
            Este documento es un comprobante interno; no es factura electrónica DIAN.
          </Alert>
        </Paper>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={cerrar}>Cerrar</Button>
        <Button variant="contained" startIcon={<IcImprimir size={16} />} onClick={() => window.print()}>
          Imprimir comprobante
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function ControlCantidad({
  cantidad,
  maximo,
  nombre,
  cambiar,
}: {
  cantidad: number
  maximo: number
  nombre: string
  cambiar: (cantidad: number) => void
}) {
  const [valor, setValor] = useState(String(cantidad))
  const [error, setError] = useState('')

  useEffect(() => {
    setValor(String(cantidad))
    setError('')
  }, [cantidad])

  const confirmar = () => {
    const nuevaCantidad = Number(valor)
    if (!Number.isSafeInteger(nuevaCantidad) || nuevaCantidad < 0) {
      setError('Ingresa un entero igual o mayor que cero.')
      return
    }
    if (nuevaCantidad > maximo && nuevaCantidad > cantidad) {
      setError(`Disponibles: ${maximo} cajas.`)
      return
    }
    setError('')
    if (nuevaCantidad !== cantidad) cambiar(nuevaCantidad)
  }

  const ajustar = (nuevaCantidad: number) => {
    setError('')
    setValor(String(nuevaCantidad))
    cambiar(nuevaCantidad)
  }

  return (
    <Stack direction="row" sx={{ gap: 0.25, alignItems: 'center', flexShrink: 0 }}>
      <Tooltip title={`Quitar una caja de ${nombre}`}>
        <span>
          <IconButton
            size="small"
            aria-label={`Quitar una caja de ${nombre}`}
            disabled={cantidad <= 0}
            onClick={() => ajustar(Math.max(0, cantidad - 1))}
          >
            <RemoveIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <TextField
        size="small"
        value={valor}
        error={Boolean(error)}
        helperText={error}
        onChange={(e) => {
          setValor(e.target.value.replace(/\D/g, ''))
          setError('')
        }}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        slotProps={{
          htmlInput: {
            inputMode: 'numeric',
            pattern: '[0-9]*',
            'aria-label': `Cantidad de ${nombre}`,
          },
        }}
        sx={{
          width: 76,
          '& .MuiInputBase-input': { textAlign: 'center', px: 0.5 },
        }}
      />
      <Tooltip title={`Agregar una caja de ${nombre}`}>
        <span>
          <IconButton
            size="small"
            aria-label={`Agregar una caja de ${nombre}`}
            disabled={cantidad >= maximo}
            onClick={() => ajustar(cantidad + 1)}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  )
}
