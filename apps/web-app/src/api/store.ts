// Caché local hidratada desde el core-service. Las pantallas leen de aquí de
// forma síncrona y las mutaciones van al API. La primera carga trae lo vigente y lo
// reciente; después solo se piden los cambios (cursor), así el volumen no crece con
// los años de historia. El historial completo se consulta paginado al servidor.
import { useSyncExternalStore } from 'react'
import { borrarToken, guardarToken, hayToken, http } from './client'
import {
  ApiError, type Configuracion, type Devolucion, type Faltante, type Incidente, type ItemCatalogo, type LecturaLote, type Lote,
  type MedioPago, type MotivoAjuste, type MotivoApagado, type Movimiento, type Notificacion, type Producto, type Rol,
  type Stock, type TipoMovimiento, type ZonaAmbiental, type LibroControl, type RegistroAmbiental, type UnidadContenido, type Usuario, type Venta, type DatosProductoAnalizado,
} from './types'
import { diasRestantes, hoyISO, signo, sumarDias } from '../utils/formato'

export interface Db {
  usuarios: Usuario[]
  formas: ItemCatalogo[]
  presentaciones: ItemCatalogo[]
  productos: Producto[]
  lotes: Lote[]
  movimientos: Movimiento[]
  ventas: Venta[]
  devoluciones: Devolucion[]
  faltantes: Faltante[]
  incidentes: Incidente[]
  notificaciones: Notificacion[]
  configuracion: Configuracion
}

interface Snapshot {
  completo?: boolean
  cursor?: string
  usuarios: Usuario[]
  formas: ItemCatalogo[]
  presentaciones: ItemCatalogo[]
  productos: (Producto & { formaFarmaceuticaId?: string })[]
  lotes: Lote[]
  movimientos: Movimiento[]
  ventas: Venta[]
  devoluciones: Devolucion[]
  faltantes: Faltante[]
  incidentes: Incidente[]
  notificaciones: Notificacion[]
  configuracion: Configuracion
}

const CONFIG_BASE: Configuracion = {
  nombreDrogueria: '',
  diasAvisoVencimiento: 90,
  diasCuarentena: 30,
  diasPlazoSeparacion: 1,
  diasEscalarAdmin: 15,
  stockMinimoDefecto: 10,
  tempAmbienteMin: 15,
  tempAmbienteMax: 30,
  humedadMin: 35,
  humedadMax: 70,
  usaNevera: true,
  opera24h: false,
  tempNeveraMin: 2,
  tempNeveraMax: 8,
}

const vacio = (): Db => ({
  usuarios: [],
  formas: [],
  presentaciones: [],
  productos: [],
  lotes: [],
  movimientos: [],
  ventas: [],
  devoluciones: [],
  faltantes: [],
  incidentes: [],
  notificaciones: [],
  configuracion: { ...CONFIG_BASE },
})

let db: Db = vacio()
let version = 0
const listeners = new Set<() => void>()

function cambio() {
  version++
  listeners.forEach((l) => l())
}

export function useDb(): Db {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
  return db
}

const normalizarProducto = (p: Snapshot['productos'][number]): Producto => ({
  ...p,
  formaId: p.formaId ?? p.formaFarmaceuticaId ?? '',
  requiereFormula: p.requiereFormula ?? false,
  controlEspecial: p.controlEspecial ?? false,
})

/** Reemplaza por id lo que llegó y agrega lo nuevo. */
function unir<T extends { id: string }>(actual: T[], nuevos: T[] | undefined): T[] {
  if (!nuevos?.length) return actual
  const porId = new Map(actual.map((x) => [x.id, x]))
  for (const n of nuevos) porId.set(n.id, n)
  return [...porId.values()]
}

/** Lo reciente basta para las pantallas; lo anterior se consulta paginado. */
const MAX_MOVIMIENTOS = 3000
const MAX_VENTAS = 1000

function aplicar(s: Snapshot) {
  if (s.completo === false) {
    const movimientos = unir(db.movimientos, s.movimientos)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, MAX_MOVIMIENTOS)
    const ventas = unir(db.ventas, s.ventas)
      .sort((a, b) => b.numero - a.numero)
      .slice(0, MAX_VENTAS)
    db = {
      usuarios: unir(db.usuarios, s.usuarios),
      formas: s.formas ?? db.formas,
      presentaciones: s.presentaciones ?? db.presentaciones,
      productos: unir(db.productos, (s.productos ?? []).map(normalizarProducto)),
      lotes: unir(db.lotes, s.lotes),
      movimientos,
      ventas,
      devoluciones: unir(db.devoluciones, s.devoluciones),
      faltantes: unir(db.faltantes, s.faltantes),
      incidentes: unir(db.incidentes, s.incidentes),
      notificaciones: s.notificaciones ?? db.notificaciones,
      configuracion: s.configuracion ?? db.configuracion,
    }
  } else {
    db = {
      usuarios: s.usuarios ?? [],
      formas: s.formas ?? [],
      presentaciones: s.presentaciones ?? [],
      productos: (s.productos ?? []).map(normalizarProducto),
      lotes: s.lotes ?? [],
      movimientos: s.movimientos ?? [],
      ventas: s.ventas ?? [],
      devoluciones: s.devoluciones ?? [],
      faltantes: s.faltantes ?? [],
      incidentes: s.incidentes ?? [],
      notificaciones: s.notificaciones ?? [],
      configuracion: { ...CONFIG_BASE, ...s.configuracion },
    }
  }
  cursor = s.cursor ?? null
  cambio()
}

let recargaEnCurso: Promise<void> | null = null
let cursor: string | null = null

/**
 * Trae del core-service lo que cambió desde la última consulta (o todo, la primera
 * vez o con `completa`).
 */
export function recargar(completa = false): Promise<void> {
  if (!hayToken()) return Promise.resolve()
  if (!recargaEnCurso) {
    const ruta = !completa && cursor ? `/sync?desde=${encodeURIComponent(cursor)}` : '/sync'
    recargaEnCurso = http
      .get<Snapshot>(ruta)
      .then(aplicar)
      .finally(() => {
        recargaEnCurso = null
      })
  }
  return recargaEnCurso
}

/** Mantiene los datos al día entre varios equipos (otra caja, el regente) sin recargar todo. */
let vigilancia = 0
function vigilarCambios() {
  if (vigilancia || typeof window === 'undefined') return
  const alVolver = () => { if (document.visibilityState === 'visible') void recargar().catch(() => {}) }
  document.addEventListener('visibilitychange', alVolver)
  vigilancia = window.setInterval(() => {
    if (document.visibilityState === 'visible') void recargar().catch(() => {})
  }, 60_000)
}

function dejarDeVigilar() {
  window.clearInterval(vigilancia)
  vigilancia = 0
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

/**
 * Lotes en el orden en que deben salir: primero el que vence antes (FEFO).
 * Sin `incluirTodos` devuelve solo los vendibles, con la misma regla del servidor:
 * disponible, no retenido, con cajas y fuera de la ventana de cuarentena.
 * Con la misma fecha de vencimiento se ordena por código de lote.
 */
export function lotesFefo(pid: string, incluirTodos = false): Lote[] {
  const limite = sumarDias(hoyISO(), db.configuracion.diasCuarentena)
  return db.lotes
    .filter((l) => l.productoId === pid && (incluirTodos ? l.cantidad > 0 || l.estado !== 'agotado' : true))
    .filter((l) => incluirTodos || (l.estado === 'disponible' && !l.retenido && l.cantidad > 0 && l.fechaVencimiento > limite))
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.codigo.localeCompare(b.codigo))
}

/** Reparte cajas de un producto entre sus lotes vendibles en orden FEFO, como lo hará el servidor al cobrar. */
export function repartoFefo(pid: string, cantidad: number): { lote: Lote; cantidad: number }[] {
  const reparto: { lote: Lote; cantidad: number }[] = []
  let falta = cantidad
  for (const lote of lotesFefo(pid)) {
    if (falta <= 0) break
    const toma = Math.min(falta, lote.cantidad)
    reparto.push({ lote, cantidad: toma })
    falta -= toma
  }
  return reparto
}

export function disponiblesVenta(pid: string): number {
  return lotesFefo(pid).reduce((total, l) => total + l.cantidad, 0)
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

/** Mismo código aunque uno venga con ceros a la izquierda (EAN-13 leído como GTIN-14 o al revés). */
export function mismoEan(a: string, b: string): boolean {
  return a.trim().replace(/^0+/, '') === b.trim().replace(/^0+/, '')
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

export async function login(nombreUsuario: string, password: string, recordar = false): Promise<Usuario> {
  const r = await http.post<{ accessToken: string; usuario: Usuario }>('/auth/login', {
    usuario: nombreUsuario.trim().toLowerCase(),
    password,
    recordar,
  })
  guardarToken(r.accessToken, recordar)
  try {
    await recargar(true)
    vigilarCambios()
  } catch (e) {
    borrarToken()
    throw e
  }
  return r.usuario
}

/** Recupera la sesión guardada en la pestaña (token + foto del servidor). */
export async function restaurarSesion(): Promise<Usuario | null> {
  if (!hayToken()) return null
  try {
    const u = await http.get<Usuario>('/auth/me')
    await recargar(true)
    vigilarCambios()
    return u
  } catch (e) {
    // Solo una sesión vencida o revocada la borra; sin conexión se conserva para reintentar
    if (e instanceof ApiError && e.statusCode === 401) cerrarSesion()
    return null
  }
}

export function cerrarSesion() {
  borrarToken()
  dejarDeVigilar()
  cursor = null
  db = vacio()
  cambio()
}

// ───────────── Ventas ─────────────

export interface Escaneo {
  producto: Producto
  lote: Lote
  ordenFefo: Lote[]
}

/** Espejo local de POST /ventas/escanear: la validación final la hace el core al cobrar. */
export function escanear(ean: string, cantidadEnCarrito: number): Escaneo {
  const p = db.productos.find((x) => mismoEan(x.ean, ean) && x.activo)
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
  const venta = await http.post<Venta>('/ventas', { items, medioPago, ...(formula ? { formula } : {}) })
  await recargar()
  return venta
}

/** POST /faltantes */
export async function reportarFaltante(loteId: string): Promise<void> {
  await http.post('/faltantes', { loteId })
  await recargar()
}

// ───────────── Entradas ─────────────

/** POST /entradas */
export async function registrarEntrada(
  d: { productoId: string; codigoLote: string; fechaVencimiento: string; cajas: number; documento?: string },
): Promise<Movimiento> {
  const mov = await http.post<Movimiento>('/entradas', d)
  await recargar()
  return mov
}

// ───────────── Catálogo ─────────────

export type ProductoInput = Omit<Producto, 'id' | 'activo'>

export function nombreForma(p: Producto): string {
  return db.formas.find((x) => x.id === p.formaId)?.nombre ?? '—'
}

/** "Caja x10", "Frasco x120 ml" */
export function textoPresentacion(p: Producto): string {
  const e = db.presentaciones.find((x) => x.id === p.presentacionId)?.nombre ?? '—'
  const UNIDADES_CONTENIDO: Record<UnidadContenido, string> = { und: '', ml: ' ml', g: ' g' }
  return `${e} x${p.contenido}${UNIDADES_CONTENIDO[p.contenidoUnidad]}`
}

const aApi = (d: Partial<ProductoInput>) => {
  const { formaId, ...resto } = d
  return {
    ...resto,
    ...(formaId !== undefined ? { formaFarmaceuticaId: formaId } : {}),
    ...(resto.principios
      ? { principios: resto.principios.map((p) => ({ nombre: p.nombre, concentracion: p.concentracion, unidad: p.unidad })) }
      : {}),
  }
}

export async function crearForma(nombre: string): Promise<ItemCatalogo> {
  const item = await http.post<ItemCatalogo>('/formas-farmaceuticas', { nombre })
  await recargar()
  return item
}

export async function crearPresentacion(nombre: string): Promise<ItemCatalogo> {
  const item = await http.post<ItemCatalogo>('/presentaciones', { nombre })
  await recargar()
  return item
}

export async function crearProducto(d: ProductoInput): Promise<Producto> {
  const p = await http.post<Producto>('/productos', aApi(d))
  await recargar()
  return p
}

export async function analizarFotosProducto(
  fotos: File[],
  codigoBarras?: string,
): Promise<DatosProductoAnalizado> {
  const datos = new FormData()
  fotos.forEach((foto) => datos.append('fotos', foto))
  if (codigoBarras) datos.append('codigoBarras', codigoBarras)
  return http.postForm<DatosProductoAnalizado>('/productos/analizar-fotos', datos)
}

/** Despierta el servidor y la conexión antes de la primera lectura con cámara (arranque en frío). */
export function precalentarServidor(): void {
  void http.get('/auth/me').catch(() => {})
}

/** Lee lote y vencimiento de una foto recortada de la caja. */
export async function leerLote(foto: Blob): Promise<LecturaLote> {
  const datos = new FormData()
  datos.append('foto', foto, 'lote.jpg')
  return http.postForm<LecturaLote>('/entradas/leer-lote', datos)
}

export async function editarProducto(pid: string, cambios: Partial<Producto>): Promise<Producto> {
  const p = await http.patch<Producto>(`/productos/${pid}`, aApi(cambios as Partial<ProductoInput>))
  await recargar()
  return p
}

export const MOTIVOS_APAGADO: Record<MotivoApagado, string> = {
  retiro_laboratorio: 'Retiro preventivo del laboratorio',
  alerta_sanitaria: 'Alerta sanitaria INVIMA',
  revision_calidad: 'Revisión de calidad',
  otro: 'Otro',
}

// ───────────── Cuarentena ─────────────

export async function confirmarSeparacion(loteId: string): Promise<void> {
  await http.post(`/lotes/${loteId}/separacion`)
  await recargar()
}

export async function registrarDevolucion(
  d: { loteId: string; destino: 'proveedor' | 'bodega'; documentoSoporte: string; cajas: number },
): Promise<Devolucion> {
  const dev = await http.post<Devolucion>('/devoluciones', d)
  await recargar()
  return dev
}

export async function cerrarIncidente(incidenteId: string, acta: string): Promise<void> {
  await http.post(`/incidentes/${incidenteId}/cierre`, { acta })
  await recargar()
}

// ───────────── Ajustes ─────────────

export const MOTIVOS_AJUSTE: Record<MotivoAjuste, string> = {
  faltante_conteo: 'Faltante en conteo físico',
  caja_danada: 'Caja dañada',
  error_registro: 'Error de registro',
  sobrante_conteo: 'Sobrante en conteo físico',
}

export async function registrarAjuste(
  d: { loteId: string; cantidad: number; motivo: MotivoAjuste; soporte: string },
): Promise<Movimiento> {
  const mov = await http.post<Movimiento>('/ajustes', d)
  await recargar()
  return mov
}

// ───────────── Administración ─────────────

export async function crearUsuario(d: { nombre: string; usuario: string; rol: Rol; passwordTemporal: string }): Promise<void> {
  await http.post('/usuarios', d)
  await recargar()
}

export async function cambiarActivo(uid: string, activo: boolean): Promise<void> {
  await http.patch(`/usuarios/${uid}`, { activo })
  await recargar()
}

/** Cambia un ajuste al instante en pantalla y lo guarda en segundo plano; si falla, lo devuelve. */
export async function guardarConfiguracionRapido(c: Partial<Configuracion>): Promise<void> {
  const antes = db.configuracion
  db = { ...db, configuracion: { ...antes, ...c } }
  cambio()
  try {
    await http.put('/configuracion', c)
  } catch (e) {
    db = { ...db, configuracion: antes }
    cambio()
    throw e
  }
}

export async function guardarConfiguracion(c: Partial<Configuracion>): Promise<void> {
  await http.put('/configuracion', c)
  await recargar()
}

export async function marcarLeida(nid: string, uid: string): Promise<void> {
  await http.post(`/notificaciones/${nid}/leida`)
  const n = db.notificaciones.find((x) => x.id === nid)
  if (n && !n.leidaPor.includes(uid)) {
    n.leidaPor.push(uid)
    cambio()
  }
}

export async function marcarTodasLeidas(rol: Rol, uid: string): Promise<void> {
  await http.post('/notificaciones/leidas')
  notificacionesDe(rol).forEach((n) => !n.leidaPor.includes(uid) && n.leidaPor.push(uid))
  cambio()
}

// ───────────── Historial completo (paginado en el servidor) ─────────────

export interface PaginaHistorial {
  entradas: number
  salidas: number
  ajustes: number
  devoluciones: number
  total: number
  porPagina: number
  items: Movimiento[]
}

export function historial(f: {
  productoId?: string; usuarioId?: string; tipo?: TipoMovimiento | ''; desde: string; hasta: string; pagina: number
}): Promise<PaginaHistorial> {
  const q = new URLSearchParams({ desde: f.desde, hasta: f.hasta, pagina: String(f.pagina) })
  if (f.productoId) q.set('productoId', f.productoId)
  if (f.usuarioId) q.set('usuarioId', f.usuarioId)
  if (f.tipo) q.set('tipo', f.tipo)
  return http.get<PaginaHistorial>(`/movimientos?${q}`)
}

export interface Kardex {
  saldoInicial: number
  entradas: number
  salidas: number
  saldoFinal: number
  movimientos: Movimiento[]
}

export function kardex(productoId: string, desde: string, hasta: string, loteId?: string | null): Promise<Kardex> {
  const q = new URLSearchParams({ desde, hasta })
  if (loteId) q.set('loteId', loteId)
  return http.get<Kardex>(`/productos/${productoId}/kardex?${q}`)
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

// Compatibilidad con utilidades que generaban ids locales.
void id
void ahora

// ───────────── Regulatorio ─────────────

export type DatosZona = {
  nombre: string
  tipo: 'ambiente' | 'nevera'
  tempMin: number
  tempMax: number
  humedadMin?: number | null
  humedadMax?: number | null
}

export async function zonasAmbientales(todas = false) {
  return (await http.get<{ zonas: ZonaAmbiental[] }>(`/ambiente/zonas${todas ? '?todas=1' : ''}`)).zonas
}

export function crearZona(d: DatosZona) {
  return http.post<ZonaAmbiental>('/ambiente/zonas', d)
}

export function actualizarZona(id: string, d: Partial<Omit<DatosZona, 'tipo'>> & { activa?: boolean }) {
  return http.patch<ZonaAmbiental>(`/ambiente/zonas/${id}`, d)
}

export async function registrarAmbiental(d: {
  fecha?: string
  jornada?: 'manana' | 'tarde' | 'noche'
  motivoTardio?: string
  zonaId: string
  temperatura: number
  humedad?: number | null
  accionCorrectiva?: string
}): Promise<RegistroAmbiental> {
  const r = await http.post<RegistroAmbiental>('/ambiente', d)
  // El aviso de fuera de rango llega como notificación
  if (r.fueraRango) void recargar().catch(() => {})
  return r
}

export function registrosAmbientales(desde: string, hasta: string) {
  return http.get<{ desde: string; hasta: string; registros: RegistroAmbiental[] }>(
    `/ambiente?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
  )
}

export function libroControlEspecial(desde: string, hasta: string, productoId?: string) {
  const q = new URLSearchParams({ desde, hasta })
  if (productoId) q.set('productoId', productoId)
  return http.get<{ desde: string; hasta: string; productos: LibroControl[] }>(`/control-especial/libro?${q}`)
}
