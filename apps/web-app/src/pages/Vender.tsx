import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, AlertTitle, AppBar, Avatar as MuiAvatar, Box, Button, Chip, Collapse, Fade, Grow,
  Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControl, FormControlLabel, FormLabel, IconButton, Paper,
  Radio, RadioGroup, Stack, Step, StepLabel, Stepper, TextField, Toolbar, Tooltip, Typography,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import { useUsuario } from '../auth/AuthContext'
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
  cantidad: number
  nombre: string
  detalle: string
  precio: number
  lote: string
  vence: string
}

const nombrePago: Record<MedioPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

function esAplicacionInstalada() {
  const navegador = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || navegador.standalone === true
}

export default function Vender() {
  const usuario = useUsuario()
  const db = api.useDb()
  const nav = useNavigate()
  const [esPwa] = useState(esAplicacionInstalada)
  const cantidadEntrada = useRef<HTMLInputElement>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const [paso, setPaso] = useState<0 | 1 | 2>(0)
  const [fasePwa, setFasePwa] = useState<'escanear' | 'cantidades'>('escanear')
  const [codigo, setCodigo] = useState('')
  const [cantidadAgregar, setCantidadAgregar] = useState('1')
  const [productoPendiente, setProductoPendiente] = useState<ProductoPendiente | null>(null)
  const [carrito, setCarrito] = useState<Record<string, number>>({})
  const [aviso, setAviso] = useState<Aviso>(null)
  const [lotesAbiertos, setLotesAbiertos] = useState<string | null>(null)
  const [medio, setMedio] = useState<MedioPago>('efectivo')
  const [comprobante, setComprobante] = useState<Venta | null>(null)
  const [camara, setCamara] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [procesandoCobro, setProcesandoCobro] = useState(false)
  const cantidadSolicitada = Number(cantidadAgregar)
  const cantidadValida = Number.isSafeInteger(cantidadSolicitada) && cantidadSolicitada > 0

  const enfocar = () => {
    if (esPwa || window.matchMedia('(pointer: coarse)').matches) return
    setTimeout(() => (paso === 0 ? cantidadEntrada.current : entrada.current)?.focus(), 0)
  }
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return
    const timer = window.setTimeout(() => {
      if (paso === 0) cantidadEntrada.current?.focus()
      if (paso === 1) entrada.current?.focus()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [paso])

  const mostrarErrorEscaneo = (error: unknown, ean: string): ResultadoLectura => {
    const err = error as ApiError
    const titulos: Record<string, string> = {
      PRODUCTO_APAGADO: 'No vender: producto apagado',
      INVIMA_NO_VIGENTE: 'No vender: INVIMA no vigente',
      SIN_LOTES_DISPONIBLES: 'No vender: sin cajas disponibles',
      PRODUCTO_NO_ENCONTRADO: 'Código desconocido',
    }
    const pr = db.productos.find((x) => api.mismoEan(x.ean, ean))
    const fefo = pr ? api.lotesFefo(pr.id)[0] : undefined
    const titulo = titulos[err.codigo] ?? 'No se pudo leer'
    setAviso({ tipo: 'bad', titulo, texto: err.message, lote: fefo?.codigo, loteId: fefo?.id })
    return { ok: false, titulo, detalle: `${err.message} (${ean.trim()})` }
  }

  const leer = (ean: string): ResultadoLectura => {
    if (!ean.trim()) {
      setAviso({ tipo: 'bad', titulo: 'Código vacío', texto: 'Escanea o escribe el código de barras del producto.' })
      return { ok: false, titulo: 'Código vacío' }
    }
    if (esPwa) {
      try {
        const r = api.escanear(ean, 0)
        const yaAgregado = carrito[r.producto.id] !== undefined
        if (yaAgregado) {
          setAviso({
            tipo: 'info',
            titulo: 'Producto ya escaneado',
            texto: `${r.producto.nombreComercial} ya está en la lista. Podrás ajustar la cantidad al terminar.`,
          })
          setCodigo('')
          return { ok: true, titulo: 'Ya está en la lista', detalle: 'Ajusta la cantidad al terminar el escaneo.' }
        }
        setCarrito((actual) => ({ ...actual, [r.producto.id]: 1 }))
        setAviso({
          tipo: 'info',
          titulo: 'Producto agregado a la lista',
          texto: `${r.producto.nombreComercial} quedó con 1 caja. Podrás ajustar la cantidad al terminar.`,
        })
        setCodigo('')
        return { ok: true, titulo: `${r.producto.nombreComercial} agregado`, detalle: 'Cantidad inicial: 1 caja.' }
      } catch (e) {
        const resultado = mostrarErrorEscaneo(e, ean)
        setCodigo('')
        return resultado
      }
    }
    if (!cantidadValida) {
      setAviso({ tipo: 'bad', titulo: 'Cantidad inválida', texto: 'Regresa al paso anterior e ingresa una cantidad válida.' })
      return { ok: false, titulo: 'Cantidad inválida', detalle: 'Ingresa un entero mayor que cero.' }
    }
    let resultado: ResultadoLectura
    try {
      const p = db.productos.find((x) => api.mismoEan(x.ean, ean))
      const enCarrito = p ? carrito[p.id] ?? 0 : 0
      const r = api.escanear(ean, enCarrito + cantidadSolicitada - 1)
      setProductoPendiente({
        productoId: r.producto.id,
        ean,
        cantidad: cantidadSolicitada,
        nombre: r.producto.nombreComercial,
        detalle: `${r.producto.principios.map((x) => `${x.nombre} ${x.concentracion}`).join(' · ')} · ${api.textoPresentacion(r.producto)}`,
        precio: r.producto.precioVenta,
        lote: r.lote.codigo,
        vence: r.lote.fechaVencimiento,
      })
      setPaso(2)
      setAviso(null)
      setCamara(false)
      const unidad = cantidadSolicitada === 1 ? 'caja' : 'cajas'
      resultado = {
        ok: true,
        titulo: `${r.producto.nombreComercial} · revisa ${cantidadSolicitada} ${unidad}`,
        detalle: `Lote ${r.lote.codigo} por FEFO`,
      }
    } catch (e) {
      resultado = mostrarErrorEscaneo(e, ean)
    }
    setCodigo('')
    return resultado
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    leer(codigo)
  }

  const confirmarProducto = () => {
    if (!productoPendiente) return
    try {
      const enCarrito = carrito[productoPendiente.productoId] ?? 0
      const r = api.escanear(productoPendiente.ean, enCarrito + productoPendiente.cantidad - 1)
      setCarrito((actual) => ({
        ...actual,
        [r.producto.id]: (actual[r.producto.id] ?? 0) + productoPendiente.cantidad,
      }))
      setAviso({
        tipo: 'ok',
        cantidad: productoPendiente.cantidad,
        titulo: r.producto.nombreComercial,
        texto: `${r.producto.principios.map((x) => `${x.nombre} ${x.concentracion}`).join(' · ')} · ${api.textoPresentacion(r.producto)}`,
        precio: r.producto.precioVenta,
        lote: r.lote.codigo,
        loteId: r.lote.id,
        vence: r.lote.fechaVencimiento,
      })
      setProductoPendiente(null)
      setCantidadAgregar('1')
      setPaso(0)
    } catch (e) {
      setProductoPendiente(null)
      setCodigo(productoPendiente.ean)
      setPaso(1)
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
  const cerrarCamara = () => {
    setCamara(false)
    if (esPwa) setFasePwa(nCajas > 0 ? 'cantidades' : 'escanear')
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
    enfocar()
  }



  const inicial = usuario.nombre.trim().charAt(0).toUpperCase()
  const pasosVenta = esPwa ? ['Escanear', 'Cantidades', 'Cobrar'] : ['Cantidad', 'Escanear', 'Revisar']
  const pasoActivo = esPwa ? (checkoutOpen ? 2 : fasePwa === 'cantidades' ? 1 : 0) : paso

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
            sx={{ borderColor: 'rgba(255,255,255,.28)', minWidth: 0, '& .MuiButton-startIcon': { mr: { xs: 0, sm: 1 } } }}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Cambiar de vista</Box>
          </Button>
          <MuiAvatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 14 }}>{inicial}</MuiAvatar>
          <Typography variant="body2" sx={{ display: { xs: 'none', md: 'block' }, whiteSpace: 'nowrap' }}>
            {usuario.nombre}
          </Typography>
          <Tooltip title="Cerrar sesión">
            <IconButton color="inherit" aria-label="Cerrar sesión" onClick={() => nav('/ingreso')} size="small">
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
          p: { xs: 1.25, sm: 2.5, lg: 3 },
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.4fr) minmax(360px, .9fr)' },
          alignItems: 'start',
          gap: { xs: 1.5, lg: 3 },
          flex: 1,
        }}
      >
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 3 }, borderRadius: 2 }}>
            <Stack spacing={{ xs: 1.75, sm: 2.5 }}>
              <Stack direction="row" sx={{ gap: 1.5, justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                  <Typography variant="h5" sx={{ fontSize: { xs: 21, sm: 24 }, fontWeight: 700, color: '#14323A' }}>Agregar productos</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {esPwa ? 'Escanea los productos y define sus cantidades antes de cobrar.' : 'Sigue cada paso para preparar la venta con seguridad.'}
                  </Typography>
                </Box>
                <Chip size="small" color="primary" variant="outlined" label="Venta activa" />
              </Stack>

              <Stepper
                activeStep={pasoActivo}
                alternativeLabel
                sx={{
                  px: { xs: 0, sm: 2 },
                  '& .MuiStepLabel-label': { fontSize: { xs: 10.5, sm: 13 }, mt: 0.5 },
                  '& .MuiStepIcon-root': { transition: 'color .25s ease, transform .25s ease' },
                  '& .MuiStepIcon-root.Mui-active': { transform: 'scale(1.12)' },
                  '& .MuiStepConnector-line': { transition: 'border-color .25s ease' },
                }}
              >
                {pasosVenta.map((titulo) => (
                  <Step key={titulo}>
                    <StepLabel>{titulo}</StepLabel>
                  </Step>
                ))}
              </Stepper>

              {esPwa ? (
                <Fade key={fasePwa} in timeout={260}>
                  <Box>
                    {fasePwa === 'escanear' ? (
                      <Stack spacing={{ xs: 1.5, sm: 2 }}>
                        <Alert severity="info" icon={<IcEscanear size={20} />} sx={{ borderRadius: 2 }}>
                          <AlertTitle>Escanea cada producto una vez</AlertTitle>
                          Al terminar, podrás elegir cuántas cajas llevarás de cada producto.
                        </Alert>
                        <Button
                          variant="contained"
                          size="large"
                          fullWidth
                          endIcon={<IcEscanear size={18} />}
                          onClick={() => { setAviso(null); setCamara(true) }}
                        >
                          Continuar con el escaneo
                        </Button>
                      </Stack>
                    ) : (
                      <Stack spacing={{ xs: 1.5, sm: 2 }}>
                        <Alert severity="success" icon={<IcChequeo size={20} />} sx={{ borderRadius: 2 }}>
                          <AlertTitle>Productos escaneados: {Object.keys(carrito).length}</AlertTitle>
                          Ajusta las cantidades en cada producto de la venta actual. Cada producto inicia con 1 caja.
                        </Alert>
                        <Button
                          variant="outlined"
                          size="large"
                          startIcon={<IcEscanear size={18} />}
                          onClick={() => { setAviso(null); setCamara(true) }}
                        >
                          Agregar más productos
                        </Button>
                      </Stack>
                    )}
                  </Box>
                </Fade>
              ) : (
                <Fade key={paso} in timeout={260}>
                  <Box>
                    {paso === 0 && (
                    <Stack spacing={{ xs: 1.5, sm: 2 }}>
                      <Box>
                        <Typography variant="h6" sx={{ fontWeight: 700 }}>¿Cuántas cajas vas a agregar?</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Puedes agregar varias cajas con una sola lectura.
                        </Typography>
                      </Box>
                      <TextField
                        inputRef={cantidadEntrada}
                        label="Cantidad de cajas"
                        type="number"
                        value={cantidadAgregar}
                        onChange={(e) => setCantidadAgregar(e.target.value)}
                        slotProps={{ htmlInput: { min: 1, step: 1, inputMode: 'numeric' } }}
                        error={!cantidadValida}
                        helperText={cantidadValida ? 'Elige cuántas unidades llevará el cliente.' : 'Ingresa un entero mayor que cero.'}
                        fullWidth
                        sx={{ maxWidth: 260 }}
                      />
                      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, alignItems: { xs: 'stretch', sm: 'center' } }}>
                        <Button
                          variant="contained"
                          size="large"
                          endIcon={<IcEscanear size={18} />}
                          disabled={!cantidadValida}
                          onClick={() => { setAviso(null); setPaso(1) }}
                        >
                          Continuar al escaneo
                        </Button>
                        <Typography variant="caption" color="text.secondary">
                          Cantidad seleccionada: {cantidadAgregar || 0}
                        </Typography>
                      </Stack>
                    </Stack>
                    )}

                    {paso === 1 && (
                    <Stack spacing={{ xs: 1.5, sm: 2 }}>
                      <Alert severity="info" icon={<IcEscanear size={20} />} sx={{ borderRadius: 2 }}>
                        <AlertTitle>Ahora escanea el producto</AlertTitle>
                        Se revisarán {cantidadSolicitada} {cantidadSolicitada === 1 ? 'caja' : 'cajas'} antes de agregarlas a la venta.
                      </Alert>
                      <Box component="form" onSubmit={enviar} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        <TextField
                          inputRef={entrada}
                          value={codigo}
                          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                          autoComplete="off"
                          label="Código de barras"
                          placeholder="Escanea o escribe el código"
                          helperText="Al validar, podrás revisar el producto antes de agregarlo."
                          fullWidth
                        />
                        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, alignItems: { xs: 'stretch', sm: 'center' } }}>
                          <Button type="submit" variant="contained" size="large" startIcon={<IcChequeo size={18} />}>
                            Validar producto
                          </Button>
                          <Button
                            variant="outlined"
                            size="large"
                            startIcon={<IcEscanear size={18} />}
                            onClick={() => setCamara(true)}
                          >
                            Escanear con cámara
                          </Button>
                          <Button color="inherit" onClick={() => setPaso(0)}>Cambiar cantidad</Button>
                        </Stack>
                      </Box>
                    </Stack>
                    )}

                    {paso === 2 && productoPendiente && (
                    <Stack spacing={{ xs: 1.5, sm: 2 }}>
                      <Grow in timeout={320}>
                        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 2, bgcolor: 'action.hover' }}>
                          <Stack spacing={1.5}>
                            <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                              <Chip color="success" icon={<IcChequeo size={16} />} label="Producto identificado" />
                              <Typography variant="caption" color="text.secondary">Paso final: revisa antes de agregar</Typography>
                            </Stack>
                            <Box>
                              <Typography variant="h6" sx={{ fontWeight: 700 }}>{productoPendiente.nombre}</Typography>
                              <Typography variant="body2" color="text.secondary">{productoPendiente.detalle}</Typography>
                            </Box>
                            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                              <Chip
                                color="primary"
                                label={`${productoPendiente.cantidad} ${productoPendiente.cantidad === 1 ? 'caja' : 'cajas'}`}
                              />
                              <Chip
                                variant="outlined"
                                label={`${cop(productoPendiente.precio)} c/u · ${cop(productoPendiente.precio * productoPendiente.cantidad)} total`}
                              />
                              <Chip
                                variant="outlined"
                                label={`Lote ${productoPendiente.lote} · vence ${fecha(productoPendiente.vence)}`}
                              />
                            </Stack>
                          </Stack>
                        </Paper>
                      </Grow>
                      <Alert severity="info" sx={{ borderRadius: 2 }}>
                        El producto todavía no se ha agregado. Confirma para incluirlo en la venta.
                      </Alert>
                      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, justifyContent: 'space-between' }}>
                        <Button color="inherit" onClick={() => { setProductoPendiente(null); setPaso(0) }}>
                          Cambiar cantidad
                        </Button>
                        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1 }}>
                          <Button variant="outlined" onClick={() => { setProductoPendiente(null); setAviso(null); setPaso(1) }}>
                            Volver al escaneo
                          </Button>
                          <Button variant="contained" size="large" startIcon={<IcChequeo size={18} />} onClick={confirmarProducto}>
                            Agregar a la venta
                          </Button>
                        </Stack>
                      </Stack>
                    </Stack>
                    )}
                  </Box>
                </Fade>
              )}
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
            minHeight: { xs: 280, lg: 'calc(100vh - 112px)' },
          }}
        >
          <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#14323A' }}>Venta actual</Typography>
              <Typography variant="body2" color="text.secondary">
                {esPwa ? 'Ajusta las cantidades escaneadas' : 'Revisa productos y cantidades'}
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

          <Stack spacing={{ xs: 1, sm: 1.5 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="body2" color="text.secondary">Total a pagar</Typography>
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
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
              Se genera un comprobante interno; no es factura electrónica DIAN.
            </Typography>
          </Stack>
        </Paper>
      </Box>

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

      <Comprobante venta={comprobante} cerrar={() => { setComprobante(null); enfocar() }} />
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
            resumen={esPwa ? 'Terminar y elegir cantidades' : 'Cerrar escaneo'}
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
