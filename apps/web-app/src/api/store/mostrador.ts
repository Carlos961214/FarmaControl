// Vender y recibir mercancía, con o sin señal.
import { http } from '../client'
import { ApiError, type Lote, type MedioPago, type Movimiento, type Venta } from '../types'
import { cop } from '../../utils/formato'
import { ahora, cambio, estado, id } from './nucleo'
import { recargar, sincronizarDespues } from './sincronizacion'
import { producto, repartoFefo } from './consultas'
import { poner } from './cola'

export function olvidarIntentos() {
  intentos.clear()
}

/**
 * Identificador de cada envío. Si falla y la persona vuelve a tocar el botón con lo mismo,
 * se usa el mismo: el servidor reconoce el reenvío y no lo registra dos veces.
 */
const intentos = new Map<string, { id: string; desde: number }>()

function idDeEnvio(firma: string): string {
  const previo = intentos.get(firma)
  if (previo && Date.now() - previo.desde < 10 * 60_000) return previo.id
  const nuevo = crypto.randomUUID()
  intentos.set(firma, { id: nuevo, desde: Date.now() })
  return nuevo
}

const enviado = (firma: string) => void intentos.delete(firma)

/** POST /ventas: el core reasigna lotes por FEFO y escribe el kardex. */
/** Fórmula médica de la venta (ver Vender). */
export interface FormulaVenta {
  verificada?: boolean
  numero?: string
  fechaFormula?: string
  pacienteNombre?: string
  pacienteDocumento?: string
  medicoNombre?: string
  medicoRegistro?: string
}

export async function crearVenta(items: { productoId: string; cantidad: number }[], medioPago: MedioPago, formula?: FormulaVenta): Promise<Venta> {
  const contenido = { items, medioPago, ...(formula ? { formula } : {}) }
  const firma = `venta:${JSON.stringify(contenido)}`
  const datos = { id: idDeEnvio(firma), ...contenido }
  try {
    const venta = await http.post<Venta>('/ventas', datos)
    enviado(firma)
    // La pantalla no espera un segundo viaje al servidor: el stock se descuenta aquí al instante y se confirma en segundo plano
    const lotes = new Map(estado.db.lotes.map((l) => [l.id, l]))
    for (const d of venta.detalles ?? []) {
      const l = lotes.get(d.loteId)
      if (l) { const cantidad = Math.max(0, l.cantidad - d.cantidad); lotes.set(l.id, { ...l, cantidad, estado: cantidad <= 0 ? 'agotado' : l.estado }) }
    }
    estado.db = { ...estado.db, lotes: [...lotes.values()], ventas: [venta, ...estado.db.ventas.filter((v) => v.id !== venta.id)] }
    cambio()
    sincronizarDespues()
    return venta
  } catch (e) {
    if (!(e instanceof ApiError) || !(e.codigo === 'SIN_CONEXION' || e.codigo === 'TIEMPO_AGOTADO') || !estado.usuarioActual) throw e
    enviado(firma) // queda en la cola con su identificador
    return encolarVenta(datos, items, medioPago, formula, esAmbigua(e))
  }
}

/** ¿Pudo el servidor haber recibido el pedido? Sí si se agotó la espera o si el teléfono creía tener internet. */
const esAmbigua = (e: ApiError) => e.codigo === 'TIEMPO_AGOTADO' || (typeof navigator !== 'undefined' && navigator.onLine)

/** Sin internet: la venta se guarda en el teléfono, descuenta del stock local y se envía sola al volver la señal. */
function encolarVenta(
  datos: Record<string, unknown>,
  items: { productoId: string; cantidad: number }[],
  medioPago: MedioPago,
  formula: FormulaVenta | undefined,
  ambigua: boolean,
): Venta {
  const detalles: Venta['detalles'] = []
  const lotes = new Map(estado.db.lotes.map((l) => [l.id, l]))
  for (const it of items) {
    const reparto = repartoFefo(it.productoId, it.cantidad)
    if (reparto.reduce((s, r) => s + r.cantidad, 0) < it.cantidad) {
      throw new ApiError(409, 'SIN_LOTES_DISPONIBLES', 'No alcanzan las cajas disponibles de un producto.')
    }
    const precio = producto(it.productoId).precioVenta
    for (const r of reparto) {
      detalles.push({ productoId: it.productoId, loteId: r.lote.id, cantidad: r.cantidad, precioUnitario: precio, subtotal: precio * r.cantidad })
      const l = lotes.get(r.lote.id)!
      const cantidad = l.cantidad - r.cantidad
      lotes.set(l.id, { ...l, cantidad, estado: cantidad <= 0 ? 'agotado' : l.estado })
    }
  }
  const idLocal = `local-${id()}${id()}`
  const venta: Venta = {
    id: idLocal,
    numero: 0,
    fecha: ahora(),
    usuarioId: estado.usuarioActual!.id,
    medioPago,
    total: detalles.reduce((s, d) => s + d.subtotal, 0),
    detalles,
    pendiente: true,
    formula: formula
      ? {
          tipo: formula.numero || formula.pacienteNombre ? 'control_especial' : 'ordinaria',
          numero: formula.numero ?? null,
          fechaFormula: formula.fechaFormula ?? null,
          pacienteNombre: formula.pacienteNombre ?? null,
          pacienteDocumento: formula.pacienteDocumento ?? null,
          medicoNombre: formula.medicoNombre ?? null,
          medicoRegistro: formula.medicoRegistro ?? null,
        }
      : null,
  }
  estado.db = { ...estado.db, lotes: [...lotes.values()], ventas: [venta, ...estado.db.ventas] }
  const cajas = items.reduce((s, i) => s + i.cantidad, 0)
  poner({
    id: idLocal,
    tipo: 'venta',
    creadaEn: venta.fecha,
    ambigua,
    datos,
    resumen: `Venta de ${cajas} ${cajas === 1 ? 'caja' : 'cajas'} · ${cop(venta.total)}`,
    estado: 'pendiente',
  })
  return venta
}

/** POST /faltantes */
export async function reportarFaltante(loteId: string): Promise<void> {
  await http.post('/faltantes', { loteId })
  await recargar()
}

/** POST /entradas */
export async function registrarEntrada(
  d: { productoId: string; codigoLote: string; fechaVencimiento: string; cajas: number; documento?: string; id?: string },
): Promise<Movimiento> {
  const firma = `entrada:${JSON.stringify(d)}`
  // La caja completa trae su propio identificador por línea, que sobrevive a cerrar la app
  const datos = { ...d, id: d.id ?? idDeEnvio(firma) }
  try {
    const mov = await http.post<Movimiento>('/entradas', datos)
    enviado(firma)
    const lote = estado.db.lotes.find((l) => l.id === mov.loteId)
    if (lote) estado.db = { ...estado.db, lotes: estado.db.lotes.map((l) => (l.id === lote.id ? { ...l, cantidad: mov.saldoLote, estado: l.estado === 'agotado' ? 'disponible' : l.estado } : l)) }
    estado.db = { ...estado.db, movimientos: [mov, ...estado.db.movimientos.filter((m) => m.id !== mov.id)] }
    cambio()
    sincronizarDespues()
    return mov
  } catch (e) {
    if (!(e instanceof ApiError) || !(e.codigo === 'SIN_CONEXION' || e.codigo === 'TIEMPO_AGOTADO') || !estado.usuarioActual) throw e
    enviado(firma)
    return encolarEntrada(datos, esAmbigua(e))
  }
}

/** Sin internet: la entrada queda guardada, suma al stock local y se envía sola al volver la señal. */
function encolarEntrada(d: { id: string; productoId: string; codigoLote: string; fechaVencimiento: string; cajas: number; documento?: string }, ambigua: boolean): Movimiento {
  const codigo = d.codigoLote.trim().toUpperCase()
  const existente = estado.db.lotes.find((l) => l.productoId === d.productoId && l.codigo.toUpperCase() === codigo && l.fechaVencimiento === d.fechaVencimiento)
  let lote: Lote
  if (existente) {
    lote = { ...existente, cantidad: existente.cantidad + d.cajas, estado: existente.estado === 'agotado' ? 'disponible' : existente.estado }
    estado.db = { ...estado.db, lotes: estado.db.lotes.map((l) => (l.id === lote.id ? lote : l)) }
  } else {
    lote = { id: `local-${id()}${id()}`, productoId: d.productoId, codigo, fechaVencimiento: d.fechaVencimiento, cantidad: d.cajas, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false }
    estado.db = { ...estado.db, lotes: [...estado.db.lotes, lote] }
  }
  const mov: Movimiento = {
    id: `local-${id()}${id()}`,
    fecha: ahora(),
    tipo: 'entrada',
    loteId: lote.id,
    cantidad: d.cajas,
    saldoLote: lote.cantidad,
    documento: d.documento ?? null,
    motivo: null,
    usuarioId: estado.usuarioActual!.id,
    producto: producto(d.productoId).nombreComercial,
    productoId: d.productoId,
    lote: codigo,
  }
  poner({
    id: mov.id,
    tipo: 'entrada',
    creadaEn: mov.fecha,
    ambigua,
    datos: d,
    resumen: `Entrada de ${d.cajas} ${d.cajas === 1 ? 'caja' : 'cajas'} · lote ${codigo}`,
    estado: 'pendiente',
  })
  return mov
}
