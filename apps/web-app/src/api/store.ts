// Backend simulado en memoria con las mismas reglas que tendrá el core-service.
// Cada función corresponde a un endpoint de docs/openapi.yaml; cuando el core esté listo
// se reemplazan por llamadas HTTP sin cambiar las pantallas.
import { useSyncExternalStore } from 'react'
import { crearDemo, type DemoDb } from '../data/demo'
import { diasRestantes, hoyISO, signo, sumarDias } from '../utils/formato'
import {
  ApiError, type Lote, type MedioPago, type MotivoAjuste, type MotivoApagado, type Movimiento, type Producto, type Rol, type Stock,
  type TipoMovimiento, type Usuario,
} from './types'

let db: DemoDb = crearDemo()
let version = 0
const listeners = new Set<() => void>()

function cambio() {
  version++
  listeners.forEach((l) => l())
}

export function useDb(): DemoDb {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
  return db
}

export function reiniciarDemo() {
  db = crearDemo()
  cambio()
}

const id = () => Math.random().toString(36).slice(2, 10)
const ahora = () => new Date().toISOString()

// ───────────── Consultas ─────────────

export function producto(pid: string): Producto {
  const p = db.productos.find((x) => x.id === pid)
  if (!p) throw new ApiError(404, 'PRODUCTO_NO_ENCONTRADO', 'El producto no existe')
  return p
}

export function lote(lid: string): Lote {
  const l = db.lotes.find((x) => x.id === lid)
  if (!l) throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe')
  return l
}

export function usuario(uid: string): Usuario | undefined {
  return db.usuarios.find((u) => u.id === uid)
}

/** Lotes en el orden en que deben salir: primero el que vence antes (FEFO). */
export function lotesFefo(pid: string, incluirTodos = false): Lote[] {
  return db.lotes
    .filter((l) => l.productoId === pid && (incluirTodos ? l.cantidad > 0 || l.estado !== 'agotado' : true))
    .filter((l) => incluirTodos || (l.estado === 'disponible' && !l.retenido && l.cantidad > 0))
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
}

export function stock(pid: string): Stock {
  const ls = db.lotes.filter((l) => l.productoId === pid)
  const sum = (f: (l: Lote) => boolean) => ls.filter(f).reduce((s, l) => s + l.cantidad, 0)
  return {
    disponibles: sum((l) => l.estado === 'disponible' && !l.retenido),
    enCuarentena: sum((l) => l.estado === 'cuarentena'),
    total: sum((l) => ['disponible', 'cuarentena', 'vencido'].includes(l.estado)),
  }
}

export function conAviso(l: Lote): boolean {
  return l.estado === 'disponible' && diasRestantes(l.fechaVencimiento) <= db.configuracion.diasAvisoVencimiento
}

export function fechaCuarentena(l: Lote): string {
  return sumarDias(l.fechaVencimiento, -db.configuracion.diasCuarentena)
}

export function devolverAMasTardar(l: Lote): string {
  return sumarDias(l.fechaVencimiento, -db.configuracion.diasEscalarAdmin)
}

export function buscarProductos(q: string): Producto[] {
  const t = q.trim().toLowerCase()
  if (!t) return db.productos
  return db.productos.filter(
    (p) =>
      p.nombreComercial.toLowerCase().includes(t) ||
      p.ean.includes(t) ||
      p.principios.some((x) => x.nombre.toLowerCase().includes(t)) ||
      db.lotes.some((l) => l.productoId === p.id && l.codigo.toLowerCase().includes(t)),
  )
}

export function notificacionesDe(rol: Rol) {
  return db.notificaciones.filter((n) => n.rolDestino === rol).sort((a, b) => b.creadaEn.localeCompare(a.creadaEn))
}

// ───────────── Autenticación ─────────────

export function login(nombreUsuario: string, password: string): Usuario {
  const u = db.usuarios.find((x) => x.usuario === nombreUsuario.trim().toLowerCase())
  if (!u || u.password !== password || !u.activo) {
    throw new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos.')
  }
  u.ultimoIngreso = ahora()
  cambio()
  const { password: _omit, ...publico } = u
  void _omit
  return publico
}

// ───────────── Ventas ─────────────

export interface Escaneo {
  producto: Producto
  lote: Lote
  ordenFefo: Lote[]
}

/** POST /ventas/escanear: no toca inventario, solo dice qué lote sale o por qué no se puede vender. */
export function escanear(ean: string, cantidadEnCarrito: number): Escaneo {
  const p = db.productos.find((x) => x.ean === ean.trim() && x.activo)
  if (!p) throw new ApiError(404, 'PRODUCTO_NO_ENCONTRADO', 'Este código no está en el catálogo. Aparta la caja y avísale al regente.')
  if (!p.aLaVenta) throw new ApiError(409, 'PRODUCTO_APAGADO', 'Producto apagado: no vender.')
  if (!p.invimaVigente) throw new ApiError(409, 'INVIMA_NO_VIGENTE', 'Registro INVIMA no vigente: no vender.')
  const orden = lotesFefo(p.id)
  let restante = cantidadEnCarrito
  for (const l of orden) {
    if (restante < l.cantidad) return { producto: p, lote: l, ordenFefo: orden }
    restante -= l.cantidad
  }
  const enCuarentena = stock(p.id).enCuarentena > 0
  throw new ApiError(
    409,
    'SIN_LOTES_DISPONIBLES',
    enCuarentena ? 'Solo hay lotes en cuarentena: no vender.' : 'No quedan cajas disponibles de este producto.',
  )
}

/** POST /ventas: reasigna lotes por FEFO, descuenta saldos y escribe el kardex. */
export function crearVenta(items: { productoId: string; cantidad: number }[], medioPago: MedioPago, uid: string) {
  if (!items.length) throw new ApiError(422, 'VENTA_VACIA', 'La venta no tiene productos.')
  const numero = Math.max(0, ...db.ventas.map((v) => v.numero)) + 1
  const ventaId = id()
  const detalles: { productoId: string; loteId: string; cantidad: number; precioUnitario: number; subtotal: number }[] = []
  // Validar todo antes de mover saldos
  for (const it of items) {
    const p = producto(it.productoId)
    if (!p.aLaVenta) throw new ApiError(409, 'PRODUCTO_APAGADO', `${p.nombreComercial}: producto apagado.`)
    if (!p.invimaVigente) throw new ApiError(409, 'INVIMA_NO_VIGENTE', `${p.nombreComercial}: INVIMA no vigente.`)
    if (stock(p.id).disponibles < it.cantidad) throw new ApiError(409, 'STOCK_INSUFICIENTE', `${p.nombreComercial}: no hay cajas suficientes.`)
  }
  for (const it of items) {
    const p = producto(it.productoId)
    let falta = it.cantidad
    for (const l of lotesFefo(p.id)) {
      if (!falta) break
      const toma = Math.min(falta, l.cantidad)
      l.cantidad -= toma
      if (l.cantidad === 0) l.estado = 'agotado'
      falta -= toma
      detalles.push({ productoId: p.id, loteId: l.id, cantidad: toma, precioUnitario: p.precioVenta, subtotal: toma * p.precioVenta })
      db.movimientos.push({ id: id(), fecha: ahora(), tipo: 'salida', loteId: l.id, cantidad: -toma, saldoLote: l.cantidad, documento: `Comprobante ${numero}`, motivo: 'Dispensación', usuarioId: uid, ventaId })
    }
  }
  const venta = { id: ventaId, numero, fecha: ahora(), usuarioId: uid, medioPago, total: detalles.reduce((s, d) => s + d.subtotal, 0), detalles }
  db.ventas.push(venta)
  revisarStock()
  cambio()
  return venta
}

/** POST /faltantes */
export function reportarFaltante(loteId: string, uid: string) {
  const l = lote(loteId)
  l.retenido = true
  db.faltantes.push({ id: id(), loteId, reportadoPor: uid, reportadoEn: ahora(), estado: 'abierto' })
  const p = producto(l.productoId)
  const quien = usuario(uid)?.nombre ?? 'Un auxiliar'
  db.notificaciones.push({ id: id(), tipo: 'faltante', rolDestino: 'regente', titulo: `Faltante reportado · ${p.nombreComercial} · ${l.codigo}`, detalle: `${quien} no encontró cajas en el estante. Cuéntalo y registra el ajuste.`, creadaEn: ahora(), leidaPor: [] })
  cambio()
}

// ───────────── Entradas ─────────────

/** POST /entradas */
export function registrarEntrada(d: { productoId: string; codigoLote: string; fechaVencimiento: string; cajas: number; documento?: string }, uid: string) {
  const p = producto(d.productoId)
  if (!p.activo) throw new ApiError(409, 'PRODUCTO_INACTIVO', 'El producto está desactivado.')
  if (!Number.isInteger(d.cajas) || d.cajas <= 0) throw new ApiError(422, 'CAJAS_INVALIDAS', 'Número entero mayor que cero.')
  const codigo = d.codigoLote.trim().toUpperCase()
  if (!codigo) throw new ApiError(422, 'LOTE_REQUERIDO', 'Escribe el lote.')
  if (diasRestantes(d.fechaVencimiento) <= db.configuracion.diasCuarentena) {
    throw new ApiError(409, 'LOTE_POR_VENCER', `No se reciben lotes a ${db.configuracion.diasCuarentena} días o menos de vencer.`)
  }
  let l = db.lotes.find((x) => x.productoId === p.id && x.codigo === codigo)
  if (l && l.fechaVencimiento !== d.fechaVencimiento) {
    throw new ApiError(409, 'LOTE_FECHA_DISTINTA', `El lote ${codigo} ya existe con otro vencimiento. Revisa la caja.`)
  }
  if (!l) {
    l = { id: id(), productoId: p.id, codigo, fechaVencimiento: d.fechaVencimiento, cantidad: 0, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false }
    db.lotes.push(l)
  }
  l.cantidad += d.cajas
  if (l.estado === 'agotado') l.estado = 'disponible'
  const m: Movimiento = { id: id(), fecha: ahora(), tipo: 'entrada', loteId: l.id, cantidad: d.cajas, saldoLote: l.cantidad, documento: d.documento?.trim() || null, motivo: 'Recepción', usuarioId: uid }
  db.movimientos.push(m)
  revisarStock()
  cambio()
  return m
}

// ───────────── Catálogo ─────────────

export type ProductoInput = Omit<Producto, 'id' | 'activo'>

function validarProducto(d: ProductoInput, excluirId?: string) {
  if (!d.nombreComercial.trim()) throw new ApiError(422, 'NOMBRE_REQUERIDO', 'Escribe el nombre comercial.')
  if (!/^[0-9]{8,14}$/.test(d.ean)) throw new ApiError(422, 'EAN_INVALIDO', 'El código de barras debe tener entre 8 y 14 dígitos.')
  if (db.productos.some((p) => p.ean === d.ean && p.id !== excluirId)) throw new ApiError(409, 'EAN_DUPLICADO', 'Ya existe un producto con ese código de barras.')
  if (!(d.precioVenta > 0)) throw new ApiError(422, 'PRECIO_INVALIDO', 'El precio debe ser mayor que cero.')
  if (!d.principios.length || d.principios.some((x) => !x.nombre.trim() || !(x.concentracion > 0))) {
    throw new ApiError(422, 'PRINCIPIOS_REQUERIDOS', 'Agrega al menos un principio activo con su concentración.')
  }
  if (!d.aLaVenta && !d.motivoApagado) throw new ApiError(422, 'MOTIVO_REQUERIDO', 'Indica el motivo del apagado.')
}

export function crearProducto(d: ProductoInput): Producto {
  validarProducto(d)
  const p: Producto = { ...d, id: id(), activo: true, motivoApagado: d.aLaVenta ? null : d.motivoApagado }
  db.productos.push(p)
  cambio()
  return p
}

export function editarProducto(pid: string, cambios: Partial<Producto>): Producto {
  const p = producto(pid)
  const nuevo = { ...p, ...cambios }
  if (nuevo.aLaVenta) nuevo.motivoApagado = null
  validarProducto(nuevo, pid)
  Object.assign(p, nuevo)
  cambio()
  return p
}

export const MOTIVOS_APAGADO: Record<MotivoApagado, string> = {
  retiro_laboratorio: 'Retiro preventivo del laboratorio',
  alerta_sanitaria: 'Alerta sanitaria INVIMA',
  revision_calidad: 'Revisión de calidad',
  otro: 'Otro',
}

// ───────────── Cuarentena ─────────────

export function confirmarSeparacion(loteId: string, uid: string) {
  const l = lote(loteId)
  if (l.estado !== 'cuarentena' && l.estado !== 'vencido') throw new ApiError(409, 'LOTE_NO_EN_CUARENTENA', 'El lote no está en cuarentena.')
  l.separadoEn = ahora()
  l.separadoPor = uid
  const p = producto(l.productoId)
  db.notificaciones = db.notificaciones.filter((n) => !(n.tipo === 'sin_separar' && n.titulo.includes(l.codigo)))
  void p
  cambio()
}

export function registrarDevolucion(d: { loteId: string; destino: 'proveedor' | 'bodega'; documentoSoporte: string; cajas: number }, uid: string) {
  const l = lote(d.loteId)
  if (l.estado !== 'cuarentena' && l.estado !== 'vencido') throw new ApiError(409, 'LOTE_NO_DEVOLVIBLE', 'Solo se devuelven lotes en cuarentena o vencidos.')
  if (!d.documentoSoporte.trim()) throw new ApiError(422, 'SOPORTE_REQUERIDO', 'Escribe el documento de soporte.')
  if (!Number.isInteger(d.cajas) || d.cajas <= 0 || d.cajas > l.cantidad) throw new ApiError(409, 'CAJAS_EXCEDEN_SALDO', `Puedes devolver entre 1 y ${l.cantidad} cajas.`)
  const dev = { id: id(), fecha: ahora(), loteId: l.id, destino: d.destino, documentoSoporte: d.documentoSoporte.trim(), cantidad: d.cajas, usuarioId: uid }
  db.devoluciones.push(dev)
  l.cantidad -= d.cajas
  if (l.cantidad === 0) l.estado = 'devuelto'
  db.movimientos.push({ id: id(), fecha: ahora(), tipo: 'devolucion', loteId: l.id, cantidad: -d.cajas, saldoLote: l.cantidad, documento: dev.documentoSoporte, motivo: `Devolución a ${d.destino}`, usuarioId: uid })
  if (l.cantidad === 0) {
    db.notificaciones = db.notificaciones.filter((n) => !n.titulo.includes(l.codigo))
  }
  cambio()
  return dev
}

export function cerrarIncidente(incidenteId: string, acta: string) {
  const inc = db.incidentes.find((i) => i.id === incidenteId)
  if (!inc) throw new ApiError(404, 'INCIDENTE_NO_ENCONTRADO', 'El incidente no existe')
  if (lote(inc.loteId).cantidad > 0) throw new ApiError(409, 'LOTE_CON_SALDO', 'Primero registra la devolución de las cajas.')
  if (!acta.trim()) throw new ApiError(422, 'ACTA_REQUERIDA', 'Escribe el número del acta.')
  inc.estado = 'cerrado'
  inc.acta = acta.trim()
  cambio()
}

// ───────────── Ajustes ─────────────

export const MOTIVOS_AJUSTE: Record<MotivoAjuste, string> = {
  faltante_conteo: 'Faltante en conteo físico',
  caja_danada: 'Caja dañada',
  error_registro: 'Error de registro',
  sobrante_conteo: 'Sobrante en conteo físico',
}

export function registrarAjuste(d: { loteId: string; cantidad: number; motivo: MotivoAjuste; soporte: string }, uid: string) {
  const l = lote(d.loteId)
  if (!Number.isInteger(d.cantidad) || d.cantidad === 0) throw new ApiError(422, 'CANTIDAD_INVALIDA', 'La diferencia no puede ser cero.')
  if (l.cantidad + d.cantidad < 0) throw new ApiError(409, 'SALDO_NEGATIVO', 'El ajuste dejaría el lote en negativo.')
  if (!d.soporte.trim()) throw new ApiError(422, 'SOPORTE_REQUERIDO', 'Escribe el soporte (acta o foto).')
  l.cantidad += d.cantidad
  l.retenido = false
  if (l.cantidad === 0 && l.estado === 'disponible') l.estado = 'agotado'
  if (l.cantidad > 0 && l.estado === 'agotado') l.estado = 'disponible'
  db.faltantes.filter((f) => f.loteId === l.id && f.estado === 'abierto').forEach((f) => (f.estado = 'resuelto'))
  db.notificaciones = db.notificaciones.filter((n) => !(n.tipo === 'faltante' && n.titulo.includes(l.codigo)))
  const m: Movimiento = { id: id(), fecha: ahora(), tipo: 'ajuste', loteId: l.id, cantidad: d.cantidad, saldoLote: l.cantidad, documento: d.soporte.trim(), motivo: MOTIVOS_AJUSTE[d.motivo], usuarioId: uid }
  db.movimientos.push(m)
  revisarStock()
  cambio()
  return m
}

// ───────────── Administración ─────────────

export function crearUsuario(d: { nombre: string; usuario: string; rol: Rol; passwordTemporal: string }) {
  const u = d.usuario.trim().toLowerCase()
  if (!d.nombre.trim()) throw new ApiError(422, 'NOMBRE_REQUERIDO', 'Escribe el nombre completo.')
  if (!/^[a-z0-9._]{3,30}$/.test(u)) throw new ApiError(422, 'USUARIO_INVALIDO', 'Usa de 3 a 30 letras minúsculas, números, punto o guion bajo.')
  if (db.usuarios.some((x) => x.usuario === u)) throw new ApiError(409, 'USUARIO_DUPLICADO', 'Ese usuario ya existe.')
  if (d.rol === 'administrador') throw new ApiError(409, 'UN_ADMINISTRADOR', 'Hay un solo administrador.')
  if (d.passwordTemporal.length < 8) throw new ApiError(422, 'PASSWORD_CORTA', 'La contraseña temporal debe tener al menos 8 caracteres.')
  db.usuarios.push({ id: id(), nombre: d.nombre.trim(), usuario: u, rol: d.rol, activo: true, debeCambiarPassword: true, ultimoIngreso: null, password: d.passwordTemporal })
  cambio()
}

export function cambiarActivo(uid: string, activo: boolean) {
  const u = db.usuarios.find((x) => x.id === uid)
  if (!u) return
  if (u.rol === 'administrador' && !activo) throw new ApiError(409, 'UN_ADMINISTRADOR', 'No puedes desactivar al único administrador.')
  u.activo = activo
  cambio()
}

export function guardarConfiguracion(c: Partial<DemoDb['configuracion']>) {
  const n = { ...db.configuracion, ...c, diasCuarentena: 30 }
  if (n.diasAvisoVencimiento <= n.diasCuarentena) throw new ApiError(422, 'AVISO_INVALIDO', 'El aviso debe ser mayor que los 30 días de cuarentena.')
  if (n.diasPlazoSeparacion < 1) throw new ApiError(422, 'PLAZO_INVALIDO', 'El plazo mínimo es 1 día.')
  db.configuracion = n
  cambio()
}

export function marcarLeida(nid: string, uid: string) {
  const n = db.notificaciones.find((x) => x.id === nid)
  if (n && !n.leidaPor.includes(uid)) {
    n.leidaPor.push(uid)
    cambio()
  }
}

export function marcarTodasLeidas(rol: Rol, uid: string) {
  notificacionesDe(rol).forEach((n) => !n.leidaPor.includes(uid) && n.leidaPor.push(uid))
  cambio()
}

// ───────────── Reglas internas ─────────────

/** Genera o retira avisos de stock bajo según las existencias disponibles. */
function revisarStock() {
  for (const p of db.productos.filter((x) => x.activo)) {
    const s = stock(p.id)
    if (s.disponibles >= p.stockMinimo) {
      db.notificaciones = db.notificaciones.filter((n) => !((n.tipo === 'stock_bajo' || n.tipo === 'sin_stock') && n.titulo.includes(p.nombreComercial)))
    }
  }
}

export const etiquetaMovimiento: Record<TipoMovimiento, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
  devolucion: 'Devolución',
}

export function textoCantidad(n: number) {
  return signo(n)
}

export function hoy() {
  return hoyISO()
}
