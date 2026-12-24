import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, AlertTitle, AppBar, Avatar as MuiAvatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Checkbox, Divider, FormControlLabel, IconButton, InputAdornment, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Toolbar,
  Tooltip, Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MedioPago, type Producto, type Venta } from '../api/types'
import type { ResultadoLectura } from '../components/EscanerCamara'
import { EtiquetaDispensacion } from '../components/EtiquetaDispensacion'
import EstadoConexion from '../components/EstadoConexion'
import { IcBandera, IcBasura, IcBuscar, IcCamara, IcCerrar, IcChequeo, IcDocumento, IcImprimir, IcInventario, IcSalir, Marca } from '../components/iconos'
import { cop, fecha, fechaHora, hoyISO } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { precalentarLector } from '../utils/lectorRapido'
import { recordarUso } from '../utils/busqueda'
import { useAtras } from '../utils/atras'
import { Deslizable } from '../components/Gestos'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

const nombrePago: Record<MedioPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }
const MAX_SUGERENCIAS = 6

type Aviso =
  | { tipo: 'ok'; titulo: string; texto: string; deshacer?: { pid: string; cantidad: number } }
  | { tipo: 'error'; titulo: string; texto: string }
  | { tipo: 'info'; titulo: string; texto: string }

/** Por qué no se puede agregar `n` cajas más de un producto, o null si sí se puede. */
function motivoNoVendible(p: Producto, enCarrito: number, n = 1): string | null {
  if (!p.activo) return 'Producto desactivado: no vender.'
  if (!p.aLaVenta) return 'Producto apagado: no vender.'
  if (!p.invimaVigente) return 'Registro INVIMA no vigente: no vender.'
  const disponibles = api.disponiblesVenta(p.id)
  if (disponibles === 0) {
    return api.stock(p.id).enCuarentena > 0 ? 'Solo hay lotes en cuarentena: no vender.' : 'No quedan cajas disponibles.'
  }
  if (enCarrito + n > disponibles) return `Solo hay ${disponibles} ${disponibles === 1 ? 'caja disponible' : 'cajas disponibles'}.`
  return null
}

/** Billetes que suelen entregar por encima del total: redondeos y billetes comunes. */
function montosRapidos(total: number): number[] {
  if (total <= 0) return []
  const arriba = (paso: number) => Math.ceil(total / paso) * paso
  const candidatos = [arriba(1000), arriba(5000), arriba(10000), 20000, 50000, 100000]
  return [...new Set(candidatos)].filter((m) => m > total).sort((a, b) => a - b).slice(0, 3)
}

const soloDigitos = (v: string) => v.replace(/\D/g, '')

const FORMULA_VACIA: api.FormulaVenta = { verificada: false }
const CAMPOS_CONTROL: [keyof Omit<api.FormulaVenta, 'verificada'>, string][] = [
  ['numero', 'N.º de fórmula'],
  ['fechaFormula', 'Fecha de la fórmula'],
  ['pacienteNombre', 'Nombre del paciente'],
  ['pacienteDocumento', 'Documento del paciente'],
  ['medicoNombre', 'Nombre del médico'],
  ['medicoRegistro', 'Registro profesional del médico'],
]

export default function Vender() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const db = api.useDb()
  const nav = useNavigate()
  const movil = useMovil()

  // pid → cajas. `orden` guarda el último agregado primero, para verlo arriba.
  const [carrito, setCarrito] = useState<Record<string, number>>({})
  const [orden, setOrden] = useState<string[]>([])
  const [consulta, setConsulta] = useState('')
  const [resaltado, setResaltado] = useState(0)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [medio, setMedio] = useState<MedioPago>('efectivo')
  const [recibido, setRecibido] = useState('')
  const [procesando, setProcesando] = useState(false)
  const [exito, setExito] = useState<{ venta: Venta; cambio: number | null } | null>(null)
  const [comprobante, setComprobante] = useState<Venta | null>(null)
  const [confirmarVaciar, setConfirmarVaciar] = useState(false)
  const [camara, setCamara] = useState(() => window.matchMedia('(max-width: 900px)').matches)
  const [formula, setFormula] = useState<api.FormulaVenta>(FORMULA_VACIA)
  // En celular la venta va en dos pasos: primero los productos, luego el pago
  const [pagando, setPagando] = useState(false)
  const buscador = useRef<HTMLInputElement>(null)

  const lineas = orden.filter((pid) => carrito[pid]).map((pid) => ({ pid, p: api.producto(pid), n: carrito[pid] }))
  const total = lineas.reduce((s, l) => s + l.n * l.p.precioVenta, 0)
  const nCajas = lineas.reduce((s, l) => s + l.n, 0)
  const enPago = movil && pagando && nCajas > 0
  // «Atrás» del teléfono: del pago vuelve a los productos y de la cámara a la venta, sin salir de Vender
  // En celular no hay pantalla intermedia: el escáner es la pantalla de venta. Del pago se vuelve al escáner y al cerrar el escáner se sale de Vender.
  const volverAProductos = () => { setPagando(false); if (movil) setCamara(true) }
  const cerrarEscaner = () => { setCamara(false); if (movil) nav('/inicio', { replace: true }) }
  useAtras(enPago, volverAProductos)
  useAtras(camara, cerrarEscaner)
  useEffect(() => { if (!nCajas) setPagando(false) }, [nCajas])
  const montoRecibido = Number(recibido || 0)
  const faltaEfectivo = medio === 'efectivo' && recibido !== '' && montoRecibido < total
  const cambio = medio === 'efectivo' && recibido !== '' && montoRecibido >= total ? montoRecibido - total : null
  // Fórmula médica: control especial exige todos los datos; venta bajo fórmula, confirmar que se vio
  const conControl = lineas.filter((l) => l.p.controlEspecial).map((l) => l.p.nombreComercial)
  const conFormula = lineas.filter((l) => l.p.requiereFormula || l.p.controlEspecial).map((l) => l.p.nombreComercial)
  const faltaFormula = conControl.length
    ? CAMPOS_CONTROL.some(([k]) => !String(formula[k] ?? '').trim()) || (!!formula.fechaFormula && formula.fechaFormula > hoyISO())
    : conFormula.length > 0 && !formula.verificada
  const puedeCobrar = nCajas > 0 && !procesando && !faltaEfectivo && !faltaFormula

  // La letra se ve al instante; la lista de sugerencias se calcula sin frenar el teclado
  const consultaDiferida = useDeferredValue(consulta)
  const sugerencias = useMemo(() => {
    const q = consultaDiferida.trim()
    if (!q || /^\d+$/.test(q)) return []
    return api.buscarProductos(q).filter((p) => p.activo).slice(0, MAX_SUGERENCIAS)
    // db cambia cuando llegan datos nuevos del servidor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultaDiferida, db])

  const enfocarBuscador = () => window.setTimeout(() => buscador.current?.focus(), 0)

  /** Suma cajas de un producto al carrito. Las cajas salen por FEFO al cobrar. */
  const agregar = (p: Producto, n = 1): ResultadoLectura => {
    const enCarrito = carrito[p.id] ?? 0
    const motivo = motivoNoVendible(p, enCarrito, n)
    if (motivo) {
      setAviso({ tipo: 'error', titulo: p.nombreComercial, texto: motivo })
      return { ok: false, titulo: p.nombreComercial, detalle: motivo }
    }
    const nueva = enCarrito + n
    recordarUso(p.id)
    setCarrito((c) => ({ ...c, [p.id]: nueva }))
    setOrden((o) => [p.id, ...o.filter((x) => x !== p.id)])
    const reparto = api.repartoFefo(p.id, nueva)
    const siguiente = reparto[reparto.length - 1]?.lote
    const detalle = siguiente ? `Toma del lote ${siguiente.codigo} · vence ${fecha(siguiente.fechaVencimiento)}` : ''
    setAviso({ tipo: 'ok', titulo: `+${n} ${p.nombreComercial}`, texto: detalle, deshacer: { pid: p.id, cantidad: enCarrito } })
    setConsulta('')
    setResaltado(0)
    return { ok: true, titulo: `+${n} ${p.nombreComercial}`, detalle: `${nueva} en la venta · ${detalle}` }
  }

  const agregarPorCodigo = (codigo: string): ResultadoLectura => {
    const limpio = codigo.trim()
    const p = db.productos.find((x) => api.mismoEan(x.ean, limpio) && x.activo)
    if (!p) {
      const texto = 'No aparece en el catálogo. Aparta la caja y avísale al regente.'
      setAviso({ tipo: 'error', titulo: `Código ${limpio} no encontrado`, texto })
      return { ok: false, titulo: 'Código no encontrado', detalle: texto }
    }
    return agregar(p)
  }

  const cambiarCantidad = (pid: string, n: number) => {
    const actual = carrito[pid] ?? 0
    if (n > actual) {
      const motivo = motivoNoVendible(api.producto(pid), actual, n - actual)
      if (motivo) {
        setAviso({ tipo: 'error', titulo: api.producto(pid).nombreComercial, texto: motivo })
        return
      }
    }
    setCarrito((c) => {
      const nuevo = { ...c }
      if (n <= 0) delete nuevo[pid]
      else nuevo[pid] = n
      return nuevo
    })
    if (n <= 0) setOrden((o) => o.filter((x) => x !== pid))
    // Quitar un producto entero se puede deshacer; al editar la cantidad a mano ya no corresponde
    if (n <= 0 && actual > 0) setAviso({ tipo: 'ok', titulo: `Quitaste ${api.producto(pid).nombreComercial}`, texto: `${actual} ${actual === 1 ? 'caja' : 'cajas'} fuera de la venta`, deshacer: { pid, cantidad: actual } })
    else setAviso((a) => (a?.tipo === 'ok' ? null : a))
  }

  const deshacer = (pid: string, cantidad: number) => {
    cambiarCantidad(pid, cantidad)
    setAviso(null)
    enfocarBuscador()
  }

  const enviarBusqueda = () => {
    const q = consulta.trim()
    if (!q) return
    if (/^\d{6,14}$/.test(q)) {
      agregarPorCodigo(q)
      setConsulta('')
      return
    }
    const elegido = sugerencias[resaltado] ?? sugerencias[0]
    if (elegido) agregar(elegido)
    else setAviso({ tipo: 'error', titulo: 'Sin resultados', texto: `No hay productos que coincidan con «${q}».` })
  }

  const teclaBuscador = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      enviarBusqueda()
    } else if (e.key === 'ArrowDown' && sugerencias.length) {
      e.preventDefault()
      setResaltado((r) => (r + 1) % sugerencias.length)
    } else if (e.key === 'ArrowUp' && sugerencias.length) {
      e.preventDefault()
      setResaltado((r) => (r - 1 + sugerencias.length) % sugerencias.length)
    } else if (e.key === 'Escape') {
      setConsulta('')
    }
  }

  const reportarFaltante = async (loteId: string, codigoLote: string) => {
    try {
      await api.reportarFaltante(loteId)
      setAviso({
        tipo: 'info',
        titulo: `Lote ${codigoLote} reportado al regente`,
        texto: 'Queda retenido hasta que lo cuenten. Las cajas se toman del siguiente lote que vence.',
      })
    } catch (e) {
      setAviso({ tipo: 'error', titulo: 'No se pudo reportar el faltante', texto: (e as ApiError).message })
    }
  }

  const cobrar = async () => {
    if (!puedeCobrar) return
    setProcesando(true)
    try {
      const venta = await api.crearVenta(
        lineas.map((l) => ({ productoId: l.pid, cantidad: l.n })),
        medio,
        conFormula.length ? { ...formula, verificada: conControl.length ? true : formula.verificada } : undefined,
      )
      setExito({ venta, cambio })
      setPagando(false)
      setFormula(FORMULA_VACIA)
      setCarrito({})
      setOrden([])
      setRecibido('')
      setAviso(null)
    } catch (e) {
      setAviso({ tipo: 'error', titulo: 'No se pudo cobrar', texto: (e as ApiError).message })
      void api.recargar().catch(() => {})
    } finally {
      setProcesando(false)
    }
  }

  const nuevaVenta = () => {
    setExito(null)
    setMedio('efectivo')
    if (movil) setCamara(true)
    else enfocarBuscador()
  }

  // Atajos de mostrador: F2 buscar, F9 cobrar. Un lector USB que escribe con la página
  // sin foco en un campo también llega al buscador.
  const atajos = useRef({ cobrar, puedeCobrar })
  atajos.current = { cobrar, puedeCobrar }
  useEffect(() => {
    const manejar = (e: globalThis.KeyboardEvent) => {
      if (document.querySelector('.MuiDialog-root')) return
      if (e.key === 'F2') {
        e.preventDefault()
        buscador.current?.focus()
        return
      }
      if (e.key === 'F9') {
        e.preventDefault()
        if (atajos.current.puedeCobrar) void atajos.current.cobrar()
        return
      }
      const destino = e.target as HTMLElement
      const escribiendo = destino.closest('input, textarea, select, [contenteditable="true"]')
      if (!escribiendo && /^[0-9a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buscador.current?.focus()
      }
    }
    window.addEventListener('keydown', manejar)
    return () => window.removeEventListener('keydown', manejar)
  }, [])

  useEffect(() => {
    if (!movil) buscador.current?.focus()
  }, [movil])

  // El escáner y su lector se cargan apenas se abre Vender: la cámara abre y lee sin esperas
  useEffect(() => {
    void import('../components/EscanerCamara')
    precalentarLector()
    api.precalentarServidor() // la primera venta del día no paga el arranque en frío del servidor
  }, [])

  const inicial = usuario.nombre.trim().charAt(0).toUpperCase()
  const resumenCarrito = `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} · ${cop(total)}`

  const campoFormula = (k: keyof Omit<api.FormulaVenta, 'verificada'>, etiqueta: string, extra?: { type?: string; inputMode?: 'numeric' }) => (
    <TextField
      key={k}
      size="small"
      label={etiqueta}
      type={extra?.type ?? 'text'}
      value={formula[k] ?? ''}
      onChange={(e) => setFormula((f) => ({ ...f, [k]: e.target.value }))}
      slotProps={{ inputLabel: extra?.type === 'date' ? { shrink: true } : undefined, htmlInput: { inputMode: extra?.inputMode, max: extra?.type === 'date' ? hoyISO() : undefined } }}
      required={conControl.length > 0}
    />
  )

  const panelFormula = conFormula.length > 0 && (
    <Box sx={{ border: 1, borderColor: conControl.length ? '#E5B8B0' : '#BFD3EA', bgcolor: conControl.length ? '#FDF3F1' : '#F1F6FC', borderRadius: 2.5, p: 1.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'text.primary' }}>
        {conControl.length ? 'Fórmula de control especial' : 'Venta bajo fórmula médica'}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        {conControl.length
          ? `${conControl.join(', ')}: escribe los datos de la fórmula. Quedan en el libro oficial; guarda la fórmula física.`
          : `${conFormula.join(', ')}: pide la fórmula al cliente antes de entregar.`}
      </Typography>
      {conControl.length > 0 ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25 }}>
          {CAMPOS_CONTROL.map(([k, etiqueta]) =>
            campoFormula(k, etiqueta, k === 'fechaFormula' ? { type: 'date' } : k === 'pacienteDocumento' ? { inputMode: 'numeric' } : undefined))}
        </Box>
      ) : (
        <Stack spacing={1}>
          <FormControlLabel
            control={<Checkbox checked={!!formula.verificada} onChange={(e) => setFormula((f) => ({ ...f, verificada: e.target.checked }))} />}
            label={<Typography variant="body2" sx={{ fontWeight: 600 }}>Vi la fórmula médica vigente</Typography>}
          />
          {formula.verificada && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25 }}>
              {campoFormula('numero', 'N.º de fórmula (opcional)')}
              {campoFormula('medicoNombre', 'Médico (opcional)')}
            </Box>
          )}
        </Stack>
      )}
    </Box>
  )

  const panelPago = (
    <Stack spacing={1.5}>
      {panelFormula}
      <Typography variant="overline" sx={{ fontWeight: 700, color: 'text.secondary', lineHeight: 1.6 }}>Medio de pago</Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={medio}
        onChange={(_, v: MedioPago | null) => { if (v) { setMedio(v); setRecibido('') } }}
        aria-label="Medio de pago"
        sx={{ '& .MuiToggleButton-root': { py: 1.25, fontWeight: 700, textTransform: 'none', fontSize: 14.5 }, '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'primary.main', color: '#fff', '&:hover': { bgcolor: 'primary.dark' } } }}
      >
        {(Object.keys(nombrePago) as MedioPago[]).map((m) => (
          <ToggleButton key={m} value={m}>{nombrePago[m]}</ToggleButton>
        ))}
      </ToggleButtonGroup>
      {medio === 'efectivo' && (
        <Stack spacing={1}>
          <TextField
            label="Recibido"
            value={recibido ? Number(recibido).toLocaleString('es-CO') : ''}
            onChange={(e) => setRecibido(soloDigitos(e.target.value).slice(0, 9))}
            disabled={!nCajas}
            slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { inputMode: 'numeric', 'aria-label': 'Efectivo recibido' } }}
            error={faltaEfectivo}
            helperText={faltaEfectivo ? `Faltan ${cop(total - montoRecibido)}` : 'Opcional: para calcular el cambio'}
          />
          {nCajas > 0 && (
            <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
              <Chip label="Exacto" onClick={() => setRecibido(String(total))} variant={montoRecibido === total ? 'filled' : 'outlined'} color="primary" />
              {montosRapidos(total).map((m) => (
                <Chip key={m} label={cop(m)} onClick={() => setRecibido(String(m))} variant={montoRecibido === m ? 'filled' : 'outlined'} color="primary" />
              ))}
            </Stack>
          )}
          {cambio !== null && (
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', bgcolor: 'action.hover', borderRadius: 2, px: 1.5, py: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main' }}>Cambio</Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'primary.main' }}>{cop(cambio)}</Typography>
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  )

  return (
    <Box sx={{ minHeight: { xs: '100dvh', sm: '100vh' }, display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      <AppBar component="header" position="static" elevation={0} sx={{ bgcolor: '#2E4A4F', color: '#fff', borderRadius: '0 0 22px 22px', boxShadow: '0 8px 20px -14px rgba(46, 74, 79,.6)' }}>
        <Toolbar sx={{ minHeight: { xs: 'calc(58px + env(safe-area-inset-top))', sm: 64 }, pt: { xs: 'env(safe-area-inset-top)', sm: 0 }, gap: { xs: 1, sm: 1.5 }, px: { xs: 1.5, sm: 3 } }}>
          <Marca size={32} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>FarmaControl</Typography>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,.7)' }}>Punto de venta</Typography>
          </Box>
          <Box sx={{ flexGrow: 1 }} />
          <Typography variant="caption" sx={{ display: { xs: 'none', lg: 'block' }, color: 'text.secondary', mr: 1 }}>
            F2 buscar · F9 cobrar
          </Typography>
          <Button
            color="inherit"
            variant="outlined"
            size="small"
            startIcon={<IcInventario size={16} />}
            onClick={() => nav(usuario.rol === 'auxiliar' ? '/modo' : '/inicio')}
            sx={{ borderColor: 'rgba(255,255,255,.35)', color: '#fff', minWidth: 0, minHeight: 40, borderRadius: 2.5, bgcolor: 'rgba(255,255,255,.08)' }}
          >
            <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{usuario.rol === 'auxiliar' ? 'Modos' : 'Inicio'}</Box>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Cambiar de vista</Box>
          </Button>
          <MuiAvatar sx={{ width: 32, height: 32, bgcolor: '#85CED1', color: '#2E4A4F', fontWeight: 700, fontSize: 14 }}>{inicial}</MuiAvatar>
          <Typography variant="body2" sx={{ display: { xs: 'none', md: 'block' }, whiteSpace: 'nowrap' }}>{usuario.nombre}</Typography>
          <Tooltip title="Cerrar sesión">
            <IconButton color="inherit" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }} sx={{ width: 40, height: 40, color: '#fff' }}>
              <IcSalir size={18} />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box
        role="main"
        sx={{
          width: '100%', maxWidth: 1600, mx: 'auto', flex: 1,
          p: { xs: 1.5, sm: 2.5, lg: 3 },
          pb: { xs: 'calc(112px + env(safe-area-inset-bottom))', lg: 3 },
          display: 'grid', alignItems: 'start', alignContent: 'start',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.5fr) minmax(360px, .85fr)' },
          gap: { xs: 1.5, lg: 3 },
        }}
      >
        <Stack spacing={1.5} sx={{ minWidth: 0 }}>
          <EstadoConexion />
          {!enPago && (
          <>
          {/* Buscador único: lector USB, código escrito o nombre */}
          <Paper variant="outlined" sx={{ p: { xs: 1.25, sm: 1.5 }, borderRadius: 3, position: 'relative' }}>
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
              <TextField
                inputRef={buscador}
                fullWidth
                value={consulta}
                onChange={(e) => { setConsulta(e.target.value); setResaltado(0) }}
                onKeyDown={teclaBuscador}
                placeholder={movil ? 'Código o nombre del producto' : 'Escanea, escribe el código o busca por nombre'}
                autoComplete="off"
                slotProps={{
                  input: { startAdornment: <InputAdornment position="start"><IcBuscar size={18} /></InputAdornment>, sx: { borderRadius: 2.5, fontSize: 16 } },
                  htmlInput: { 'aria-label': 'Buscar producto o escribir código', enterKeyHint: 'search' },
                }}
              />
              {movil && (
                <Button variant="contained" onClick={() => { setAviso(null); setCamara(true) }} aria-label="Escanear con la cámara" sx={{ minWidth: 56, height: 56, borderRadius: 2.5, flexShrink: 0, bgcolor: '#85CED1', color: '#2E4A4F', '&:hover': { bgcolor: '#5FD9B2' } }}>
                  <IcCamara size={22} />
                </Button>
              )}
            </Stack>
            {sugerencias.length > 0 && (
              <Paper elevation={8} role="listbox" aria-label="Productos encontrados" sx={{ position: 'absolute', left: 8, right: 8, top: 'calc(100% - 4px)', zIndex: 20, borderRadius: 2.5, overflow: 'hidden' }}>
                {sugerencias.map((p, i) => {
                  const motivo = motivoNoVendible(p, carrito[p.id] ?? 0)
                  const disponibles = api.disponiblesVenta(p.id)
                  return (
                    <Box
                      key={p.id}
                      role="option"
                      aria-selected={i === resaltado}
                      aria-disabled={!!motivo}
                      onMouseEnter={() => setResaltado(i)}
                      onMouseDown={(e) => { e.preventDefault(); agregar(p) }}
                      sx={{ px: 2, py: 1.25, display: 'flex', gap: 1.5, alignItems: 'center', cursor: 'pointer', bgcolor: i === resaltado ? 'action.hover' : 'transparent', borderTop: i ? 1 : 0, borderColor: 'divider', opacity: motivo ? 0.6 : 1 }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{p.nombreComercial}</Typography>
                        <Typography variant="caption" color={motivo ? 'error' : 'text.secondary'} noWrap sx={{ display: 'block' }}>
                          {motivo ?? `${p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')} · ${api.textoPresentacion(p)} · ${disponibles} disp.`}
                        </Typography>
                      </Box>
                      <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{cop(p.precioVenta)}</Typography>
                    </Box>
                  )
                })}
              </Paper>
            )}
          </Paper>

          </>
          )}

          {aviso && (
            <Alert
              severity={aviso.tipo === 'ok' ? 'success' : aviso.tipo === 'error' ? 'error' : 'info'}
              onClose={() => setAviso(null)}
              action={aviso.tipo === 'ok' && aviso.deshacer ? (
                <Button color="inherit" size="small" onClick={() => deshacer(aviso.deshacer!.pid, aviso.deshacer!.cantidad)}>Deshacer</Button>
              ) : undefined}
              sx={{ borderRadius: 2.5, alignItems: 'center', py: 0.25 }}
            >
              <AlertTitle sx={{ mb: aviso.texto ? 0 : 0, fontWeight: 700 }}>{aviso.titulo}</AlertTitle>
              {aviso.texto}
            </Alert>
          )}

          {!enPago && (
          <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
            <Stack direction="row" sx={{ px: { xs: 1.75, sm: 2.25 }, py: 1.5, justifyContent: 'space-between', alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
                Venta actual{nCajas ? ` · ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}` : ''}
              </Typography>
              {nCajas > 0 && (
                <Button size="small" color="inherit" startIcon={<IcBasura size={15} />} onClick={() => setConfirmarVaciar(true)} sx={{ color: 'text.secondary' }}>
                  Vaciar
                </Button>
              )}
            </Stack>

            {lineas.length === 0 ? (
              <Stack spacing={1} sx={{ alignItems: 'center', py: { xs: 4, sm: 6 }, px: 2, color: 'text.secondary', textAlign: 'center' }}>
                <IcDocumento size={32} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>Aún no hay productos</Typography>
                <Typography variant="body2">
                  {movil ? 'Toca la cámara para escanear o busca el producto por nombre.' : 'Pasa el lector por el código de barras o busca el producto por nombre.'}
                </Typography>
              </Stack>
            ) : (
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {lineas.map(({ pid, p, n }, i) => (
                  <LineaVenta
                    key={pid}
                    producto={p}
                    cantidad={n}
                    destacada={i === 0 && aviso?.tipo === 'ok'}
                    cambiar={(nueva) => cambiarCantidad(pid, nueva)}
                    reportarFaltante={reportarFaltante}
                  />
                ))}
              </Box>
            )}
          </Paper>

          )}

          {/* Paso 2 (celular): resumen corto de lo agregado y el pago */}
          {enPago && (
            <>
              <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                <Stack direction="row" sx={{ px: 1.75, py: 1.25, justifyContent: 'space-between', alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
                    {lineas.length} {lineas.length === 1 ? 'producto' : 'productos'} · {nCajas} {nCajas === 1 ? 'caja' : 'cajas'}
                  </Typography>
                  <Button size="small" onClick={volverAProductos} sx={{ fontWeight: 700 }}>Cambiar</Button>
                </Stack>
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {lineas.map(({ pid, p, n }, i) => (
                    <Stack component="li" key={pid} direction="row" sx={{ px: 1.75, py: 1, gap: 1.5, alignItems: 'baseline', borderTop: i ? 1 : 0, borderColor: 'divider' }}>
                      <Typography variant="body2" sx={{ flex: 1, minWidth: 0, fontWeight: 600 }} noWrap>{n} × {p.nombreComercial}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{cop(p.precioVenta * n)}</Typography>
                    </Stack>
                  ))}
                </Box>
              </Paper>
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 3 }}>{panelPago}</Paper>
            </>
          )}
        </Stack>

        {!movil && (
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3, position: { lg: 'sticky' }, top: { lg: 24 } }}>
            <Stack spacing={2}>
              <Box>
                <Typography variant="body2" color="text.secondary">Total a pagar</Typography>
                <Typography sx={{ fontSize: 40, fontWeight: 800, color: 'text.primary', lineHeight: 1.1, letterSpacing: '-0.02em' }}>{cop(total)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {nCajas ? `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} · ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}` : 'Sin productos'}
                </Typography>
              </Box>
              <Divider />
              {panelPago}
              <Button
                variant="contained"
                size="large"
                fullWidth
                disabled={!puedeCobrar}
                onClick={() => void cobrar()}
                startIcon={<IcChequeo size={18} />}
                sx={{ minHeight: 56, borderRadius: 2.5, fontSize: 17, fontWeight: 800 }}
              >
                {procesando ? 'Registrando…' : !nCajas ? 'Agrega productos' : faltaFormula ? 'Falta la fórmula médica' : `Cobrar ${cop(total)}`}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                Las cajas salen del lote que vence primero (FEFO). Se genera un comprobante interno; no es factura electrónica DIAN.
              </Typography>
            </Stack>
          </Paper>
        )}
      </Box>

      {movil && (
        <Box
          sx={{
            position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100,
            bgcolor: 'background.paper', backdropFilter: 'blur(14px)',
            borderRadius: '22px 22px 0 0', boxShadow: '0 -10px 24px -14px rgba(46, 74, 79,.35)',
            px: 2, pt: 1.25, pb: 'calc(12px + env(safe-area-inset-bottom))',
            display: 'flex', alignItems: 'center', gap: 1.5,
          }}
        >
          {enPago && (
            <IconButton aria-label="Volver a los productos" onClick={volverAProductos} sx={{ border: 1, borderColor: 'divider', width: 48, height: 48 }}>
              <ArrowBackRoundedIcon />
            </IconButton>
          )}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              {enPago ? `${nombrePago[medio]}${cambio !== null ? ` · cambio ${cop(cambio)}` : ''}` : nCajas ? `${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}` : 'Total'}
            </Typography>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: 'text.primary', lineHeight: 1.15 }}>{cop(total)}</Typography>
          </Box>
          {enPago ? (
            <Button
              variant="contained"
              disabled={!puedeCobrar}
              onClick={() => void cobrar()}
              sx={{ minHeight: 52, borderRadius: 3.5, px: 3, fontSize: 16, fontWeight: 800 }}
            >
              {procesando ? 'Registrando…' : faltaFormula ? 'Falta fórmula' : 'Cobrar'}
            </Button>
          ) : (
            <Button
              variant="contained"
              disabled={!nCajas}
              onClick={() => { setAviso(null); setPagando(true); window.scrollTo({ top: 0 }) }}
              endIcon={<ArrowForwardRoundedIcon />}
              sx={{ minHeight: 52, borderRadius: 3.5, px: 2.5, fontSize: 16, fontWeight: 800 }}
            >
              {nCajas ? 'Ir a pagar' : 'Agrega productos'}
            </Button>
          )}
        </Box>
      )}

      <Dialog open={confirmarVaciar} onClose={() => setConfirmarVaciar(false)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Vaciar la venta?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Se quitarán {nCajas} {nCajas === 1 ? 'caja' : 'cajas'}. No se registra nada.</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 0 }}>
          <Button color="inherit" onClick={() => setConfirmarVaciar(false)}>Cancelar</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => { setCarrito({}); setOrden([]); setRecibido(''); setAviso(null); setConfirmarVaciar(false); enfocarBuscador() }}
          >
            Vaciar venta
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!exito} onClose={nuevaVenta} maxWidth="xs" fullWidth>
        {exito && (
          <>
            <DialogContent sx={{ textAlign: 'center', pt: 4 }}>
              <Box sx={{ width: 64, height: 64, borderRadius: '50%', bgcolor: 'action.hover', color: 'primary.main', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.5 }}>
                <IcChequeo size={32} />
              </Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'text.primary' }}>Venta registrada</Typography>
              <Typography variant="body2" color="text.secondary">
                {exito.venta.pendiente ? 'Guardada sin internet' : `Comprobante N.º ${exito.venta.numero}`} · {nombrePago[exito.venta.medioPago]}
              </Typography>
              <Typography sx={{ fontSize: 34, fontWeight: 800, color: 'text.primary', mt: 1.5 }}>{cop(exito.venta.total)}</Typography>
              {exito.cambio !== null && (
                <Box sx={{ mt: 1.5, bgcolor: 'action.hover', borderRadius: 2, py: 1.25 }}>
                  <Typography variant="body2" sx={{ color: 'primary.main' }}>Entrega de cambio</Typography>
                  <Typography sx={{ fontSize: 28, fontWeight: 800, color: 'primary.main' }}>{cop(exito.cambio)}</Typography>
                </Box>
              )}
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1, flexDirection: { xs: 'column-reverse', sm: 'row' }, '& > :not(style) ~ :not(style)': { ml: { xs: 0, sm: 1 } } }}>
              <Button fullWidth variant="outlined" startIcon={<IcImprimir size={16} />} onClick={() => setComprobante(exito.venta)}>
                Ver o imprimir
              </Button>
              <Button fullWidth variant="contained" autoFocus onClick={nuevaVenta} sx={{ minHeight: 48, fontWeight: 800 }}>
                Nueva venta
              </Button>
            </DialogActions>
          </>
        )}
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
            alLeer={agregarPorCodigo}
            cerrar={cerrarEscaner}
            resumen="Cerrar escáner"
            carritoResumen={resumenCarrito}
            verCarrito={() => setCamara(false)}
            ingresarCodigo={() => { setCamara(false); enfocarBuscador() }}
            venta={{
              lineas: lineas.map(({ pid, p, n }) => {
                const lote = api.repartoFefo(pid, n)[0]?.lote
                return { id: pid, nombre: p.nombreComercial, detalle: lote ? `Lote ${lote.codigo}` : '', cantidad: n, subtotal: cop(n * p.precioVenta) }
              }),
              total: cop(total),
              nCajas,
              cambiar: cambiarCantidad,
              buscar: (texto: string) => (/^\d+$/.test(texto.trim()) ? [] : api.buscarProductos(texto.trim()).filter((x) => x.activo).slice(0, 5).map((x) => ({ id: x.id, nombre: x.nombreComercial, detalle: `${cop(x.precioVenta)} · ${api.disponiblesVenta(x.id)} disp.`, agotado: api.disponiblesVenta(x.id) <= 0 }))),
              agregarProducto: (id: string) => agregar(api.producto(id)),
              puedeCobrar: nCajas > 0,
              cobrar: () => { setCamara(false); setAviso(null); setPagando(true); window.scrollTo({ top: 0 }) },
            }}
          />
        </Suspense>
      )}
    </Box>
  )
}

/** Una línea de la venta: cantidad, subtotal y de qué lotes salen las cajas (FEFO). */
function LineaVenta({ producto: p, cantidad, destacada, cambiar, reportarFaltante }: {
  producto: Producto
  cantidad: number
  destacada: boolean
  cambiar: (n: number) => void
  reportarFaltante: (loteId: string, codigo: string) => Promise<void>
}) {
  const reparto = api.repartoFefo(p.id, cantidad)
  const disponibles = api.disponiblesVenta(p.id)
  const primero = reparto[0]?.lote
  return (
    <Deslizable alQuitar={() => cambiar(0)}>
    <Box sx={{ px: { xs: 1.75, sm: 2.25 }, py: 1.5, bgcolor: destacada ? 'action.hover' : 'background.paper', transition: 'background-color .6s' }}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{p.nombreComercial} <EtiquetaDispensacion p={p} /></Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {api.textoPresentacion(p)} · {cop(p.precioVenta)} c/u
          </Typography>
        </Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 800, whiteSpace: 'nowrap', pt: 0.25 }}>{cop(cantidad * p.precioVenta)}</Typography>
        <Tooltip title="Quitar de la venta">
          <IconButton size="small" aria-label={`Quitar ${p.nombreComercial}`} onClick={() => cambiar(0)} sx={{ mt: -0.5, mr: -0.75, color: 'text.secondary' }}>
            <IcCerrar size={16} />
          </IconButton>
        </Tooltip>
      </Stack>
      <Stack direction="row" sx={{ mt: 1, gap: 1.5, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Stack direction="row" sx={{ alignItems: 'center', border: 1, borderColor: 'divider', borderRadius: 2.5, overflow: 'hidden' }}>
          <IconButton aria-label={`Quitar una caja de ${p.nombreComercial}`} onClick={() => cambiar(cantidad - 1)} sx={{ borderRadius: 0, width: 40, height: 38 }}>
            <RemoveIcon fontSize="small" />
          </IconButton>
          <CampoCantidad cantidad={cantidad} maximo={disponibles} nombre={p.nombreComercial} cambiar={cambiar} />
          <IconButton aria-label={`Agregar una caja de ${p.nombreComercial}`} disabled={cantidad >= disponibles} onClick={() => cambiar(cantidad + 1)} sx={{ borderRadius: 0, width: 40, height: 38 }}>
            <AddIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1, minWidth: 0 }} aria-label="Lotes de donde salen las cajas, el que vence primero">
          {reparto.map(({ lote, cantidad: n }) => (
            <Chip
              key={lote.id}
              size="small"
              variant="outlined"
              label={`Lote ${lote.codigo} · vence ${fecha(lote.fechaVencimiento)}${reparto.length > 1 ? ` · ${n}` : ''}`}
              sx={{ fontSize: 11.5, maxWidth: '100%' }}
            />
          ))}
        </Stack>
      </Stack>
      {primero && (
        <Button
          size="small"
          color="inherit"
          startIcon={<IcBandera size={14} />}
          onClick={() => void reportarFaltante(primero.id, primero.codigo)}
          sx={{ mt: 0.5, ml: -0.75, color: 'text.secondary', fontSize: 12, fontWeight: 500, textTransform: 'none' }}
        >
          ¿No encuentras el lote {primero.codigo}? Reportar faltante
        </Button>
      )}
    </Box>
    </Deslizable>
  )
}

function CampoCantidad({ cantidad, maximo, nombre, cambiar }: { cantidad: number; maximo: number; nombre: string; cambiar: (n: number) => void }) {
  const [valor, setValor] = useState(String(cantidad))
  useEffect(() => setValor(String(cantidad)), [cantidad])
  const confirmar = () => {
    const n = Number(valor)
    if (!valor || !Number.isSafeInteger(n)) setValor(String(cantidad))
    else if (n !== cantidad) cambiar(Math.min(n, Math.max(maximo, cantidad)))
  }
  return (
    <Box
      component="input"
      value={valor}
      inputMode="numeric"
      aria-label={`Cantidad de ${nombre}`}
      onChange={(e) => setValor(soloDigitos(e.target.value).slice(0, 4))}
      onBlur={confirmar}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }}
      sx={{ width: 44, height: 38, border: 0, borderLeft: 1, borderRight: 1, borderColor: 'divider', textAlign: 'center', font: 'inherit', fontWeight: 700, fontSize: 15, outline: 'none', bgcolor: 'transparent', '&:focus': { bgcolor: 'action.hover' } }}
    />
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
            <Typography variant="h5" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {db.configuracion.nombreDrogueria}
            </Typography>
            <Typography variant="subtitle2">{venta.pendiente ? 'Venta pendiente de enviar' : `Venta N.º ${venta.numero}`}</Typography>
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
            <Typography variant="h5" sx={{ fontWeight: 700, color: 'text.primary' }}>{cop(venta.total)}</Typography>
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

