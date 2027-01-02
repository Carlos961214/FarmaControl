import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Paper, Stack, Typography,
} from '@mui/material'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type MedioPago, type Producto, type Venta } from '../api/types'
import type { ResultadoLectura } from '../components/EscanerCamara'
import { Miniatura } from '../components/diseno'
import EstadoConexion from '../components/EstadoConexion'
import { IcBandera, IcBuscar, IcCamara, IcCerrar, IcChequeo, IcChevronIzquierda, IcEscanear, IcImprimir, IcInventario, IcSalir } from '../components/iconos'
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
    const detalle = [api.textoUbicacion(p), siguiente ? `Toma del lote ${siguiente.codigo} · vence ${fecha(siguiente.fechaVencimiento)}` : ''].filter(Boolean).join(' · ')
    setAviso({ tipo: 'ok', titulo: `+${n} ${p.nombreComercial}`, texto: detalle, deshacer: { pid: p.id, cantidad: enCarrito } })
    setConsulta('')
    setResaltado(0)
    return { ok: true, titulo: `+${n} ${p.nombreComercial}`, detalle, cantidad: nueva }
  }

  const agregarPorCodigo = (codigo: string): ResultadoLectura => {
    const limpio = codigo.trim()
    const p = db.productos.find((x) => api.tieneEan(x, limpio) && x.activo)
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

  const cuantos = `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'}, ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'}`
  const resumenCarrito = `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} · ${cop(total)}`

  const campoFormula = (k: keyof Omit<api.FormulaVenta, 'verificada'>, etiqueta: string, extra?: { type?: string; inputMode?: 'numeric' }) => (
    <label key={k} className="d-campo">{etiqueta}
      <input
        type={extra?.type ?? 'text'}
        inputMode={extra?.inputMode}
        max={extra?.type === 'date' ? hoyISO() : undefined}
        value={formula[k] ?? ''}
        onChange={(e) => setFormula((f) => ({ ...f, [k]: e.target.value }))}
        required={conControl.length > 0}
      />
    </label>
  )

  const panelFormula = conControl.length > 0 ? (
    <div className="v-control">
      <span><strong>Fórmula de control especial</strong>{conControl.join(', ')}: estos datos quedan en el libro oficial. Guarda la fórmula física.</span>
      <div className="v-campos">
        {CAMPOS_CONTROL.map(([k, etiqueta]) =>
          campoFormula(k, etiqueta, k === 'fechaFormula' ? { type: 'date' } : k === 'pacienteDocumento' ? { inputMode: 'numeric' } : undefined))}
      </div>
    </div>
  ) : conFormula.length > 0 && (
    <>
      <label className="v-formula">
        <input type="checkbox" checked={!!formula.verificada} onChange={(e) => setFormula((f) => ({ ...f, verificada: e.target.checked }))} />
        <span><strong>Venta bajo fórmula médica</strong>Vi la fórmula médica vigente</span>
      </label>
      {formula.verificada && (
        <div className="v-campos">
          {campoFormula('numero', 'N.º de fórmula (opcional)')}
          {campoFormula('medicoNombre', 'Médico (opcional)')}
        </div>
      )}
    </>
  )

  const panelPago = (
    <>
      <div className="v-grupo">
        <strong>Medio de pago</strong>
        <div className="d-filtros" role="group" aria-label="Medio de pago">
          {(Object.keys(nombrePago) as MedioPago[]).map((m) => (
            <button key={m} type="button" aria-pressed={medio === m} onClick={() => { setMedio(m); setRecibido('') }}>{nombrePago[m]}</button>
          ))}
        </div>
      </div>
      {medio === 'efectivo' && (
        <div className="v-grupo">
          <label className="d-campo">Efectivo recibido (opcional)
            <span className="v-cop">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Efectivo recibido"
                placeholder="Para calcular el cambio"
                disabled={!nCajas}
                value={recibido ? Number(recibido).toLocaleString('es-CO') : ''}
                onChange={(e) => setRecibido(soloDigitos(e.target.value).slice(0, 9))}
              />
              <span>COP</span>
            </span>
          </label>
          {nCajas > 0 && (
            <div className="d-filtros" role="group" aria-label="Billetes">
              <button type="button" aria-pressed={montoRecibido === total} onClick={() => setRecibido(String(total))}>Exacto</button>
              {montosRapidos(total).map((m) => (
                <button key={m} type="button" aria-pressed={montoRecibido === m} onClick={() => setRecibido(String(m))}>{cop(m)}</button>
              ))}
            </div>
          )}
          {faltaEfectivo && <div role="status" className="msg ba"><span>Faltan {cop(total - montoRecibido)} para completar el total.</span></div>}
          {cambio !== null && <div className="v-cambio"><span>Cambio</span><strong>{cop(cambio)}</strong></div>}
        </div>
      )}
      {panelFormula}
    </>
  )

  const botonCobrar = (
    <button type="button" className="d-bt p ancho v-cobrar" disabled={!puedeCobrar} onClick={() => void cobrar()}>
      {procesando ? 'Registrando…' : !nCajas ? 'Agrega productos' : faltaFormula ? 'Falta la fórmula médica' : `Cobrar ${cop(total)}`}
    </button>
  )

  const quitado = aviso?.tipo === 'ok' && aviso.titulo.startsWith('Quitaste')
  const mensaje = aviso && (quitado ? (
    <div role="status" className="v-quitado">
      <span>{aviso.titulo}</span>
      {aviso.tipo === 'ok' && aviso.deshacer && <button type="button" onClick={() => deshacer(aviso.deshacer!.pid, aviso.deshacer!.cantidad)}>Deshacer</button>}
    </div>
  ) : (
    <div role={aviso.tipo === 'error' ? 'alert' : 'status'} className={`v-aviso ${aviso.tipo}`}>
      <span className="v-marca" aria-hidden="true">{aviso.tipo === 'ok' ? <IcChequeo size={20} /> : aviso.tipo === 'error' ? <IcCerrar size={20} /> : <IcBandera size={20} />}</span>
      <span><strong>{aviso.titulo}</strong><span>{aviso.texto}</span></span>
      {aviso.tipo === 'ok' && aviso.deshacer && <button type="button" className="v-deshacer" onClick={() => deshacer(aviso.deshacer!.pid, aviso.deshacer!.cantidad)}>Deshacer</button>}
      <button type="button" className="v-x" aria-label="Cerrar aviso" onClick={() => setAviso(null)}><IcCerrar size={18} /></button>
    </div>
  ))

  return (
    <div className="v-pantalla">
      {enPago ? (
        <header className="v-top clara">
          <button type="button" className="v-x" aria-label="Volver a los productos" onClick={volverAProductos}><IcChevronIzquierda size={22} /></button>
          <h1>Pago</h1>
        </header>
      ) : (
        <header className="v-top">
          <IcEscanear size={24} />
          <h1>Punto de venta</h1>
          <span className="v-atajos">{movil ? '' : 'F2 buscar, F9 cobrar'}</span>
          <button type="button" onClick={() => nav('/inicio')}><IcInventario size={18} />Inicio</button>
          {usuario.rol === 'auxiliar' && <button type="button" onClick={() => nav('/modo')}>Cambiar de modo</button>}
          <button type="button" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }}><IcSalir size={18} /></button>
        </header>
      )}

      {exito ? (
        <section role="status" className="v-listo">
          <span className="v-marca" aria-hidden="true"><IcChequeo size={44} /></span>
          <h2>Venta registrada</h2>
          {exito.cambio !== null && (
            <div>
              <span>Entrega de cambio</span>
              <strong>{cop(exito.cambio)}</strong>
            </div>
          )}
          <p>{exito.venta.pendiente ? 'Guardada sin internet' : `Comprobante N.º ${exito.venta.numero}`}. {cop(exito.venta.total)} en {nombrePago[exito.venta.medioPago].toLowerCase()}.</p>
          <div className="v-botones">
            <button type="button" className="d-bt g" onClick={() => setComprobante(exito.venta)}><IcImprimir size={18} />Ver o imprimir</button>
            <button type="button" className="d-bt p g" autoFocus onClick={nuevaVenta}>Nueva venta</button>
          </div>
        </section>
      ) : (
        <div className="v-cuerpo">
          <div role="main" className="v-main">
            <EstadoConexion />
            {!enPago && (
              <>
                {/* Buscador único: lector USB, código escrito o nombre */}
                <div className="v-busca">
                  <label>
                    <IcBuscar size={22} />
                    <input
                      ref={buscador}
                      type="search"
                      value={consulta}
                      onChange={(e) => { setConsulta(e.target.value); setResaltado(0) }}
                      onKeyDown={teclaBuscador}
                      placeholder={movil ? 'Código o nombre del producto' : 'Pasa el lector, escribe el código o busca por nombre'}
                      autoComplete="off"
                      enterKeyHint="search"
                      aria-label="Buscar producto o escribir código"
                    />
                  </label>
                  <button type="button" aria-label="Escanear con la cámara" onClick={() => { setAviso(null); setCamara(true) }}><IcCamara size={22} />{!movil && 'Cámara'}</button>
                  {sugerencias.length > 0 && (
                    <div className="v-sug" role="listbox" aria-label="Productos encontrados">
                      {sugerencias.map((p, i) => {
                        const motivo = motivoNoVendible(p, carrito[p.id] ?? 0)
                        return (
                          <div
                            key={p.id}
                            role="option"
                            aria-selected={i === resaltado}
                            aria-disabled={!!motivo}
                            onMouseEnter={() => setResaltado(i)}
                            onMouseDown={(e) => { e.preventDefault(); agregar(p) }}
                          >
                            <Miniatura producto={p} size={50} />
                            <span>
                              <strong>{p.nombreComercial}</strong>
                              <small className={motivo ? 'ba' : ''}>{motivo ?? `${p.principios.map((x) => `${x.nombre} ${x.concentracion}${x.unidad}`).join(' · ')}. ${api.textoPresentacion(p)}, ${api.disponiblesVenta(p.id)} disp.`}</small>
                            </span>
                            <b>{cop(p.precioVenta)}</b>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {enPago && <div className="v-total"><span>{cuantos}</span><strong>{cop(total)}</strong></div>}
            {mensaje}

            {enPago ? panelPago : (
              <section className="v-venta">
                <div className="v-venta-cab">
                  <h2>{nCajas ? cuantos : 'Venta actual'}</h2>
                  {nCajas > 0 && <button type="button" className="d-bt t" onClick={() => setConfirmarVaciar(true)}>Vaciar</button>}
                </div>
                {lineas.length === 0 ? (
                  <div className="v-vacio">
                    <strong>Aún no hay productos</strong>
                    <span>{movil ? 'Toca la cámara para escanear o busca el producto por nombre.' : 'Pasa el lector por el código de barras o busca el producto por nombre.'}</span>
                  </div>
                ) : (
                  <ul>
                    {lineas.map(({ pid, p, n }, i) => (
                      <LineaVenta
                        key={pid}
                        producto={p}
                        cantidad={n}
                        destacada={i === 0 && aviso?.tipo === 'ok' && !quitado}
                        cambiar={(nueva) => cambiarCantidad(pid, nueva)}
                        reportarFaltante={reportarFaltante}
                      />
                    ))}
                  </ul>
                )}
              </section>
            )}

            {movil && (
              <div className="v-pie">
                {enPago ? botonCobrar : (
                  <>
                    <span><small>Total</small><strong>{cop(total)}</strong></span>
                    <button type="button" className="d-bt p g" disabled={!nCajas} onClick={() => { setAviso(null); setPagando(true); window.scrollTo({ top: 0 }) }}>
                      {nCajas ? 'Ir a pagar' : 'Agrega productos'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {!movil && (
            <aside className="v-pago">
              <div className="v-total">
                <span>Total a pagar</span>
                <strong>{cop(total)}</strong>
              </div>
              {panelPago}
              <div className="v-abajo">{botonCobrar}</div>
            </aside>
          )}
        </div>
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
                return { id: pid, nombre: p.nombreComercial, detalle: [api.textoUbicacion(p), lote ? `Lote ${lote.codigo}` : ''].filter(Boolean).join(' · '), cantidad: n, subtotal: cop(n * p.precioVenta) }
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
    </div>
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
    <li>
      <Deslizable alQuitar={() => cambiar(0)}>
        <div className={destacada ? 'v-linea nueva' : 'v-linea'}>
          <Miniatura producto={p} size={72} />
          <div className="v-info">
            <strong>{p.nombreComercial}</strong>
            {api.textoUbicacion(p) && <span>{api.textoUbicacion(p)}</span>}
            {reparto.map(({ lote, cantidad: n }, i) => (
              <span key={lote.id}>{i ? 'y del lote' : 'Toma del lote'} <b>{lote.codigo}</b>, vence {fecha(lote.fechaVencimiento)}{reparto.length > 1 ? ` (${n})` : ''}</span>
            ))}
            <div>
              {p.controlEspecial ? <em className="d-p mo">Control especial</em> : p.requiereFormula && <em className="d-p wa">Fórmula médica</em>}
              {primero && <button type="button" aria-label={`No encuentro el lote ${primero.codigo}: reportar faltante`} onClick={() => void reportarFaltante(primero.id, primero.codigo)}>No encuentro este lote</button>}
            </div>
          </div>
          <div className="v-cant">
            <button type="button" aria-label={`Quitar una caja de ${p.nombreComercial}`} onClick={() => cambiar(cantidad - 1)}>−</button>
            <CampoCantidad cantidad={cantidad} maximo={disponibles} nombre={p.nombreComercial} cambiar={cambiar} />
            <button type="button" aria-label={`Agregar una caja de ${p.nombreComercial}`} disabled={cantidad >= disponibles} onClick={() => cambiar(cantidad + 1)}>+</button>
          </div>
          <strong className="v-sub">{cop(cantidad * p.precioVenta)}</strong>
          <button type="button" className="v-x" aria-label={`Quitar ${p.nombreComercial}`} onClick={() => cambiar(0)}><IcCerrar size={18} /></button>
        </div>
      </Deslizable>
    </li>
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
    <input
      value={valor}
      inputMode="numeric"
      aria-label={`Cantidad de ${nombre}`}
      onChange={(e) => setValor(soloDigitos(e.target.value).slice(0, 4))}
      onBlur={confirmar}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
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

