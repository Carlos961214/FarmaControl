// Caché local hidratada desde el core-service. Las pantallas leen de aquí de
// forma síncrona y las mutaciones van al API. La primera carga trae lo vigente y lo
// reciente; después solo se piden los cambios (cursor), así el volumen no crece con
// los años de historia. El historial completo se consulta paginado al servidor.
import { useSyncExternalStore } from 'react'
import { borrarToken, guardarToken, hayToken, http, almacenSesion } from './client'
import {
  ApiError, type Configuracion, type Devolucion, type Faltante, type Incidente, type ItemCatalogo, type LecturaLote, type Lote,
  type MedioPago, type MotivoApagado, type Movimiento, type Notificacion, type Producto, type Rol,
  type Stock, type TipoMovimiento, type ZonaAmbiental, type LibroControl, type RegistroAmbiental, type UnidadContenido, type Usuario, type Venta, type DatosProductoAnalizado,
} from './types'
import { cop, diasRestantes, hoyISO, signo, sumarDias } from '../utils/formato'
import { leerUsos, normalizar, palabrasDe, preparar, puntajePreparado, type BuscablePreparado } from '../utils/busqueda'
import { borrarLocal, guardarLocal, leerLocal } from './offline'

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
    // Sin novedades: no se redibuja nada (antes cada consulta de rutina repintaba toda la pantalla)
    const hay = [s.usuarios, s.productos, s.lotes, s.movimientos, s.ventas, s.devoluciones, s.faltantes, s.incidentes].some((a) => a?.length)
    const igual = (a: unknown, b: unknown) => a === undefined || JSON.stringify(a) === JSON.stringify(b)
    if (!hay && igual(s.formas, db.formas) && igual(s.presentaciones, db.presentaciones) && igual(s.notificaciones, db.notificaciones) && igual(s.configuracion, db.configuracion)) {
      cursor = s.cursor ?? cursor
      return
    }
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
  // Una descarga que salió antes del guardado no devuelve el interruptor a como estaba
  for (const [pid, e] of porGuardar) ponerEnProducto(pid, e.cambios)
  cambio()
  guardarCopia()
}

/** Interruptores ya movidos en pantalla que el servidor todavía no ha confirmado. */
const porGuardar = new Map<string, { cambios: Partial<Producto>; turno: Promise<unknown> }>()
const INTERRUPTORES: (keyof Producto)[] = ['aLaVenta', 'invimaVigente', 'motivoApagado']

function ponerEnProducto(pid: string, cambios: Partial<Producto>) {
  db = { ...db, productos: db.productos.map((p) => (p.id === pid ? { ...p, ...cambios } : p)) }
}

// ───────────── Copia local y cola sin conexión ─────────────

/** Venta u entrada hecha sin internet que espera enviarse al servidor. */
export interface Pendiente {
  id: string
  tipo: 'venta' | 'entrada'
  creadaEn: string
  /** Si falló la red con la conexión aparentemente activa, el servidor pudo haberla recibido */
  ambigua: boolean
  datos: Record<string, unknown>
  resumen: string
  estado: 'pendiente' | 'rechazada'
  error?: string
}

let cola: Pendiente[] = []
let usuarioActual: Usuario | null = null
let temporizadorCopia = 0

/** Guarda en el teléfono lo último que se vio, para poder abrir la app sin internet. */
function guardarCopia() {
  if (typeof window === 'undefined' || !usuarioActual) return
  window.clearTimeout(temporizadorCopia)
  temporizadorCopia = window.setTimeout(() => {
    void guardarLocal('copia', { db, cursor, usuario: usuarioActual, guardadaEn: ahora() })
  }, 800)
}
function guardarCola() {
  void guardarLocal('cola', cola)
}

export function usePendientes(): Pendiente[] {
  useDb()
  return cola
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

// ───────────── Lecturas con caché ─────────────

interface Lectura { tiene: boolean; dato: unknown; en: number; pendiente?: Promise<unknown> }
const lecturas = new Map<string, Lectura>()

/** Muestra al instante lo último que se leyó y avisa de nuevo solo si el servidor trae algo distinto. */
export function conCache<T>(clave: string, pedir: () => Promise<T>, alDato: (d: T) => void): Promise<void> {
  const previo = lecturas.get(clave)
  if (previo?.tiene) alDato(previo.dato as T)
  return pedir().then((d) => {
    const antes = lecturas.get(clave)
    lecturas.set(clave, { tiene: true, dato: d, en: Date.now() })
    if (!antes?.tiene || JSON.stringify(antes.dato) !== JSON.stringify(d)) alDato(d)
  })
}

/** Tras guardar una lectura o editar una zona, las copias guardadas dejan de valer. */
function invalidarAmbiente() {
  for (const k of [...lecturas.keys()]) if (k.startsWith('amb:') || k.startsWith('zonas:')) lecturas.delete(k)
}

/** Evita repetir una lectura reciente (y las que se piden a la vez comparten una sola llamada). */
export function conTTL<T>(clave: string, ttlMs: number, pedir: () => Promise<T>): Promise<T> {
  const g = lecturas.get(clave)
  if (g?.pendiente) return g.pendiente as Promise<T>
  if (g?.tiene && Date.now() - g.en < ttlMs) return Promise.resolve(g.dato as T)
  const p = pedir().then(
    (d) => { lecturas.set(clave, { tiene: true, dato: d, en: Date.now() }); return d },
    (e: unknown) => { const a = lecturas.get(clave); if (a) delete a.pendiente; throw e },
  )
  lecturas.set(clave, { tiene: g?.tiene ?? false, dato: g?.dato, en: g?.en ?? 0, pendiente: p })
  return p
}

/** Confirma en segundo plano lo que el servidor ya aceptó, sin hacer esperar a la persona (y sin pisar una consulta en curso). */
/**
 * Confirma con el servidor después de un cambio. Si el mostrador cobra varias ventas seguidas,
 * se junta todo en una sola sincronización: la pantalla ya cambió al instante y el servidor
 * no recibe una descarga por cada venta.
 */
let esperaSync: ReturnType<typeof setTimeout> | undefined
function sincronizarDespues() {
  clearTimeout(esperaSync)
  esperaSync = setTimeout(() => {
    void (recargaEnCurso ?? Promise.resolve()).catch(() => {}).then(() => recargar()).catch(() => {})
  }, 1500)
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
  lecturas.clear()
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
/** Lotes agrupados por producto: se arma una sola vez por cambio de datos (antes cada consulta recorría todos los lotes). */
let indiceLotes: { ref: Lote[]; mapa: Map<string, Lote[]> } | null = null
const SIN_LOTES: Lote[] = []
export function lotesDe(pid: string): Lote[] {
  if (!indiceLotes || indiceLotes.ref !== db.lotes) {
    const mapa = new Map<string, Lote[]>()
    for (const l of db.lotes) {
      const a = mapa.get(l.productoId)
      if (a) a.push(l); else mapa.set(l.productoId, [l])
    }
    indiceLotes = { ref: db.lotes, mapa }
  }
  return indiceLotes.mapa.get(pid) ?? SIN_LOTES
}

export function lotesFefo(pid: string, incluirTodos = false): Lote[] {
  const limite = sumarDias(hoyISO(), db.configuracion.diasCuarentena)
  return lotesDe(pid)
    .filter((l) => (incluirTodos ? l.cantidad > 0 || l.estado !== 'agotado' : true))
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
  const ls = lotesDe(pid)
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

/** El principal y los códigos adicionales del producto. */
export const codigosDe = (p: { ean: string; eansExtra?: string[] }) => [p.ean, ...(p.eansExtra ?? [])].filter(Boolean)
export const tieneEan = (p: { ean: string; eansExtra?: string[] }, codigo: string) => codigosDe(p).some((e) => mismoEan(e, codigo))

/** Textos y códigos de cada producto ya normalizados; se rehace solo cuando cambian los productos o los lotes. */
let indiceBusqueda: { productos: unknown; lotes: unknown; mapa: Map<string, BuscablePreparado> } | null = null
function buscables(): Map<string, BuscablePreparado> {
  if (!indiceBusqueda || indiceBusqueda.productos !== db.productos || indiceBusqueda.lotes !== db.lotes) {
    const mapa = new Map<string, BuscablePreparado>()
    for (const p of db.productos) {
      mapa.set(p.id, preparar({
        id: p.id,
        textos: [p.nombreComercial, p.laboratorio, ...p.principios.map((x) => x.nombre)],
        codigos: [...codigosDe(p), ...lotesDe(p.id).map((l) => l.codigo)],
      }))
    }
    indiceBusqueda = { productos: db.productos, lotes: db.lotes, mapa }
  }
  return indiceBusqueda.mapa
}

export function buscarProductos(q: string): Producto[] {
  const t = q.trim()
  if (!t) return db.productos
  const indice = buscables()
  const palabras = palabrasDe(t)
  const bruto = normalizar(t)
  const usos = leerUsos()
  return db.productos
    .map((p) => {
      const item = indice.get(p.id)
      const base = item ? puntajePreparado(palabras, bruto, item) : 0
      return { p, valor: base ? base + Math.min(usos[p.id] ?? 0, 10) : 0 }
    })
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.p.nombreComercial.localeCompare(b.p.nombreComercial))
    .map((x) => x.p)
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
  usuarioActual = r.usuario
  // Con contraseña temporal el servidor no entrega datos: primero se cambia
  if (r.usuario.debeCambiarPassword) return r.usuario
  try {
    await recargar(true)
    vigilarCambios()
    void enviarPendientes()
  } catch (e) {
    borrarToken()
    throw e
  }
  return r.usuario
}

const faltaCambiarPassword = (e: unknown) => {
  if (e instanceof ApiError && e.codigo === 'CAMBIO_PASSWORD_REQUERIDO') return
  throw e
}

/** Cambia la contraseña temporal y, ya habilitada la cuenta, carga los datos. */
export async function cambiarPassword(actual: string, nueva: string): Promise<Usuario> {
  const r = await http.post<{ accessToken?: string } | undefined>('/auth/cambiar-password', { actual, nueva })
  if (r?.accessToken) guardarToken(r.accessToken, almacenSesion() === localStorage)
  const u = { ...(usuarioActual ?? (await http.get<Usuario>('/auth/me'))), debeCambiarPassword: false }
  usuarioActual = u
  // Si la carga falla (mala señal) la clave ya quedó cambiada: se reintenta sola
  await recargar(true).catch(() => {})
  vigilarCambios()
  void enviarPendientes()
  return u
}

/** Recupera la sesión guardada en la pestaña (token + foto del servidor). */
export async function restaurarSesion(): Promise<Usuario | null> {
  if (!hayToken()) return null
  cola = (await leerLocal<Pendiente[]>('cola')) ?? []

  // Con una copia guardada en el teléfono la app abre al instante: la sesión se valida
  // y los datos se actualizan por detrás, sin pantalla de carga esperando al servidor.
  const copia = await leerLocal<{ db: Db; cursor: string | null; usuario: Usuario }>('copia')
  if (copia?.usuario) {
    db = { ...vacio(), ...copia.db }
    cursor = copia.cursor
    usuarioActual = copia.usuario
    cambio()
    vigilarCambios()
    void validarEnSegundoPlano()
    return copia.usuario
  }

  // Primera vez en este teléfono (sin copia): hay que esperar al servidor
  try {
    // La sesión y los datos se piden a la vez, no uno detrás del otro
    const [u] = await Promise.all([http.get<Usuario>('/auth/me'), recargar(true).catch(faltaCambiarPassword)])
    usuarioActual = u
    if (u.debeCambiarPassword) return u
    guardarCopia() // los datos llegaron antes de conocer al usuario: se guarda la copia ahora
    vigilarCambios()
    void enviarPendientes()
    return u
  } catch (e) {
    // Solo una sesión vencida o revocada la borra; sin conexión se conserva para reintentar
    if (e instanceof ApiError && e.statusCode === 401) {
      cerrarSesion()
      return null
    }
    return null
  }
}

/** Confirma la sesión y trae lo nuevo sin que la pantalla espere. Si la sesión venció, cierra con aviso. */
async function validarEnSegundoPlano() {
  try {
    const [u] = await Promise.all([http.get<Usuario>('/auth/me'), recargar().catch(faltaCambiarPassword)])
    if (usuarioActual && (u.rol !== usuarioActual.rol || u.nombre !== usuarioActual.nombre || u.debeCambiarPassword !== usuarioActual.debeCambiarPassword)) {
      window.dispatchEvent(new CustomEvent('farmacontrol:usuario', { detail: u }))
    }
    usuarioActual = u
    if (!u.debeCambiarPassword) void enviarPendientes()
  } catch (e) {
    if (e instanceof ApiError && e.statusCode === 401) {
      cerrarSesion()
      window.dispatchEvent(new Event('farmacontrol:sesion-expirada'))
    }
    // sin conexión u otro fallo: se sigue con la copia y se reintenta solo (vigilancia y cola)
    else void enviarPendientes()
  }
}

export function cerrarSesion() {
  borrarToken()
  dejarDeVigilar()
  cursor = null
  usuarioActual = null
  db = vacio()
  cola = []
  void borrarLocal('copia')
  void borrarLocal('cola')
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
  const p = db.productos.find((x) => tieneEan(x, ean) && x.activo)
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
    const lotes = new Map(db.lotes.map((l) => [l.id, l]))
    for (const d of venta.detalles ?? []) {
      const l = lotes.get(d.loteId)
      if (l) { const cantidad = Math.max(0, l.cantidad - d.cantidad); lotes.set(l.id, { ...l, cantidad, estado: cantidad <= 0 ? 'agotado' : l.estado }) }
    }
    db = { ...db, lotes: [...lotes.values()], ventas: [venta, ...db.ventas.filter((v) => v.id !== venta.id)] }
    cambio()
    sincronizarDespues()
    return venta
  } catch (e) {
    if (!(e instanceof ApiError) || !(e.codigo === 'SIN_CONEXION' || e.codigo === 'TIEMPO_AGOTADO') || !usuarioActual) throw e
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
  const lotes = new Map(db.lotes.map((l) => [l.id, l]))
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
    usuarioId: usuarioActual!.id,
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
  db = { ...db, lotes: [...lotes.values()], ventas: [venta, ...db.ventas] }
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

function poner(p: Pendiente) {
  cola = [...cola, p]
  guardarCola()
  guardarCopia()
  cambio()
}

/** POST /faltantes */
export async function reportarFaltante(loteId: string): Promise<void> {
  await http.post('/faltantes', { loteId })
  await recargar()
}

// ───────────── Entradas ─────────────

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
    const lote = db.lotes.find((l) => l.id === mov.loteId)
    if (lote) db = { ...db, lotes: db.lotes.map((l) => (l.id === lote.id ? { ...l, cantidad: mov.saldoLote, estado: l.estado === 'agotado' ? 'disponible' : l.estado } : l)) }
    db = { ...db, movimientos: [mov, ...db.movimientos.filter((m) => m.id !== mov.id)] }
    cambio()
    sincronizarDespues()
    return mov
  } catch (e) {
    if (!(e instanceof ApiError) || !(e.codigo === 'SIN_CONEXION' || e.codigo === 'TIEMPO_AGOTADO') || !usuarioActual) throw e
    enviado(firma)
    return encolarEntrada(datos, esAmbigua(e))
  }
}

/** Sin internet: la entrada queda guardada, suma al stock local y se envía sola al volver la señal. */
function encolarEntrada(d: { id: string; productoId: string; codigoLote: string; fechaVencimiento: string; cajas: number; documento?: string }, ambigua: boolean): Movimiento {
  const codigo = d.codigoLote.trim().toUpperCase()
  const existente = db.lotes.find((l) => l.productoId === d.productoId && l.codigo.toUpperCase() === codigo && l.fechaVencimiento === d.fechaVencimiento)
  let lote: Lote
  if (existente) {
    lote = { ...existente, cantidad: existente.cantidad + d.cajas, estado: existente.estado === 'agotado' ? 'disponible' : existente.estado }
    db = { ...db, lotes: db.lotes.map((l) => (l.id === lote.id ? lote : l)) }
  } else {
    lote = { id: `local-${id()}${id()}`, productoId: d.productoId, codigo, fechaVencimiento: d.fechaVencimiento, cantidad: d.cajas, estado: 'disponible', cuarentenaDesde: null, separadoEn: null, separadoPor: null, retenido: false }
    db = { ...db, lotes: [...db.lotes, lote] }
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
    usuarioId: usuarioActual!.id,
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

// ───────────── Envío de lo pendiente ─────────────

let enviando = false

const firmaVenta = (items: { productoId: string; cantidad: number }[]) =>
  items.map((i) => `${i.productoId}:${i.cantidad}`).sort().join('|')

/** ¿El servidor ya registró esta venta? (la red falló justo después de enviarla) */
function yaRegistrada(p: Pendiente): boolean {
  const t = new Date(p.creadaEn).getTime()
  if (p.tipo === 'entrada') {
    const d = p.datos as { productoId: string; codigoLote: string; cajas: number }
    return db.movimientos.some((m) =>
      m.tipo === 'entrada' && !m.id.startsWith('local-') && m.usuarioId === usuarioActual?.id &&
      m.productoId === d.productoId && (m.lote ?? '').toUpperCase() === d.codigoLote.trim().toUpperCase() &&
      m.cantidad === d.cajas && Math.abs(new Date(m.fecha).getTime() - t) <= 120_000)
  }
  const items = p.datos.items as { productoId: string; cantidad: number }[]
  const firma = firmaVenta(items)
  return db.ventas.some((v) => {
    if (v.id.startsWith('local-') || v.usuarioId !== usuarioActual?.id) return false
    if (Math.abs(new Date(v.fecha).getTime() - t) > 120_000) return false
    const porProducto = new Map<string, number>()
    for (const d of v.detalles) porProducto.set(d.productoId, (porProducto.get(d.productoId) ?? 0) + d.cantidad)
    return [...porProducto].map(([k, n]) => `${k}:${n}`).sort().join('|') === firma
  })
}

/** Envía en orden lo guardado sin conexión. Se detiene si vuelve a faltar la señal. */
export async function enviarPendientes(): Promise<void> {
  if (enviando || !hayToken() || !cola.some((p) => p.estado === 'pendiente')) return
  enviando = true
  try {
    for (const p of cola.filter((x) => x.estado === 'pendiente')) {
      try {
        // Lo que lleva identificador se reenvía sin miedo: el servidor no lo repite.
        // La comparación por contenido queda solo para lo guardado con versiones anteriores.
        if (p.ambigua && !p.datos.id) {
          await recargar().catch(() => {})
          if (yaRegistrada(p)) {
            cola = cola.filter((x) => x.id !== p.id)
            continue
          }
        }
        await http.post(p.tipo === 'venta' ? '/ventas' : '/entradas', p.datos)
        cola = cola.filter((x) => x.id !== p.id)
      } catch (e) {
        if (!(e instanceof ApiError) || e.codigo === 'SIN_CONEXION' || e.codigo === 'TIEMPO_AGOTADO' || e.statusCode >= 500 || e.statusCode === 401 || e.codigo === 'CAMBIO_PASSWORD_REQUERIDO') break
        // El servidor la rechazó (p. ej. ya no había cajas): queda a la vista para revisarla
        cola = cola.map((x) => (x.id === p.id ? { ...x, estado: 'rechazada' as const, error: e.message } : x))
      }
    }
  } finally {
    enviando = false
    guardarCola()
    if (cola.some((x) => x.estado === 'pendiente')) {
      // Aún falta señal: se conserva lo provisional hasta poder enviarlo
      cambio()
    } else {
      // Todo resuelto: se quita lo provisional y se vuelve a pedir todo para que el stock local
      // quede igual al del servidor (también deshace el descuento de lo que el servidor rechazó)
      db = { ...db, ventas: db.ventas.filter((v) => !v.id.startsWith('local-')) }
      cambio()
      await recargar(true).catch(() => {})
    }
  }
}

export function descartarPendiente(pid: string) {
  cola = cola.filter((p) => p.id !== pid)
  guardarCola()
  cambio()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void enviarPendientes())
  window.setInterval(() => { if (navigator.onLine) void enviarPendientes() }, 30_000)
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
  const enviar = () => http.patch<Producto>(`/productos/${pid}`, aApi(cambios as Partial<ProductoInput>))
  const antes = db.productos.find((p) => p.id === pid)
  const claves = Object.keys(cambios) as (keyof Producto)[]
  if (!antes || !claves.every((k) => INTERRUPTORES.includes(k))) {
    const p = await enviar()
    await recargar()
    return p
  }

  // Los interruptores se mueven al tocarlos y se guardan por detrás, en el orden en que se tocaron
  const previo = porGuardar.get(pid)
  const guardado = (previo?.turno ?? Promise.resolve()).catch(() => {}).then(enviar)
  const estado = { cambios: { ...previo?.cambios, ...cambios }, turno: guardado as Promise<unknown> }
  porGuardar.set(pid, estado)
  ponerEnProducto(pid, cambios)
  cambio()
  const soltar = () => { if (porGuardar.get(pid) === estado) porGuardar.delete(pid) }
  let p: Producto
  try {
    p = await guardado
  } catch (e) {
    if (porGuardar.get(pid) === estado) {
      porGuardar.delete(pid)
      ponerEnProducto(pid, Object.fromEntries(claves.map((k) => [k, antes[k]])) as Partial<Producto>)
      cambio()
    }
    throw e
  }
  // Se espera la descarga que ya iba en camino y se pide una nueva, que sí trae el cambio
  await (recargaEnCurso ?? Promise.resolve()).catch(() => {})
  await recargar().catch(() => {})
  soltar()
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

/** Quita un aviso de la bandeja de esta persona; para las demás sigue igual. */
export async function descartarNotificacion(nid: string): Promise<void> {
  db.notificaciones = db.notificaciones.filter((n) => n.id !== nid)
  cambio()
  await http.post(`/notificaciones/${nid}/descartar`)
}

/** Quita de la bandeja todos los avisos que esta persona ya leyó. */
export async function descartarLeidas(rol: Rol, uid: string): Promise<void> {
  const ids = new Set(notificacionesDe(rol).filter((n) => n.leidaPor.includes(uid)).map((n) => n.id))
  db.notificaciones = db.notificaciones.filter((n) => !ids.has(n.id))
  cambio()
  await http.post('/notificaciones/descartar-leidas')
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
  return http.post<ZonaAmbiental>('/ambiente/zonas', d).finally(invalidarAmbiente)
}

export function eliminarZona(id: string) {
  return http.delete<{ ok: true }>(`/ambiente/zonas/${id}`).finally(invalidarAmbiente)
}

export function actualizarZona(id: string, d: Partial<Omit<DatosZona, 'tipo'>> & { activa?: boolean }) {
  return http.patch<ZonaAmbiental>(`/ambiente/zonas/${id}`, d).finally(invalidarAmbiente)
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
  const r = await http.post<RegistroAmbiental>('/ambiente', d).finally(invalidarAmbiente)
  // El aviso de fuera de rango llega como notificación
  if (r.fueraRango) void recargar().catch(() => {})
  return r
}

/** Deja en memoria lo que muestra Temperatura, para que abra ya con datos. */
export function precargarAmbiente(): Promise<unknown> {
  const hoy = hoyISO()
  const desde = sumarDias(hoy, -30)
  return Promise.all([
    conCache('zonas:todas', () => zonasAmbientales(true), () => {}),
    conCache(`amb:${desde}:${hoy}`, () => registrosAmbientales(desde, hoy), () => {}),
  ])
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
