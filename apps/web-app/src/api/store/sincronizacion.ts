// La primera carga trae lo vigente y lo reciente; después solo se piden los cambios (cursor),
// así el volumen no crece con los años de historia.
import { hayToken, http } from '../client'
import { type Configuracion, type Devolucion, type Estante, type Faltante, type Incidente, type ItemCatalogo, type Lote, type Movimiento, type Notificacion, type Producto, type Usuario, type Venta } from '../types'
import { CONFIG_BASE, cambio, estado, guardarCopia } from './nucleo'
import { lecturas } from './cache'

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
  estantes?: Estante[]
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
    if (!hay && igual(s.formas, estado.db.formas) && igual(s.presentaciones, estado.db.presentaciones) && igual(s.notificaciones, estado.db.notificaciones) && igual(s.configuracion, estado.db.configuracion) && igual(s.estantes, estado.db.estantes)) {
      estado.cursor = s.cursor ?? estado.cursor
      return
    }
    const movimientos = unir(estado.db.movimientos, s.movimientos)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, MAX_MOVIMIENTOS)
    const ventas = unir(estado.db.ventas, s.ventas)
      .sort((a, b) => b.numero - a.numero)
      .slice(0, MAX_VENTAS)
    estado.db = {
      usuarios: unir(estado.db.usuarios, s.usuarios),
      formas: s.formas ?? estado.db.formas,
      presentaciones: s.presentaciones ?? estado.db.presentaciones,
      productos: unir(estado.db.productos, (s.productos ?? []).map(normalizarProducto)),
      lotes: unir(estado.db.lotes, s.lotes),
      movimientos,
      ventas,
      devoluciones: unir(estado.db.devoluciones, s.devoluciones),
      faltantes: unir(estado.db.faltantes, s.faltantes),
      incidentes: unir(estado.db.incidentes, s.incidentes),
      notificaciones: s.notificaciones ?? estado.db.notificaciones,
      configuracion: s.configuracion ?? estado.db.configuracion,
      estantes: s.estantes ?? estado.db.estantes,
    }
  } else {
    estado.db = {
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
      estantes: s.estantes ?? [],
    }
  }
  estado.cursor = s.cursor ?? null
  // Una descarga que salió antes del guardado no devuelve el interruptor a como estaba
  for (const [pid, e] of porGuardar) ponerEnProducto(pid, e.cambios)
  cambio()
  guardarCopia()
}

/** Interruptores ya movidos en pantalla que el servidor todavía no ha confirmado. */
export const porGuardar = new Map<string, { cambios: Partial<Producto>; turno: Promise<unknown> }>()

export const INTERRUPTORES: (keyof Producto)[] = ['aLaVenta', 'invimaVigente', 'motivoApagado']

export function ponerEnProducto(pid: string, cambios: Partial<Producto>) {
  estado.db = { ...estado.db, productos: estado.db.productos.map((p) => (p.id === pid ? { ...p, ...cambios } : p)) }
}

export let recargaEnCurso: Promise<void> | null = null

/**
 * Trae del core-service lo que cambió desde la última consulta (o todo, la primera
 * vez o con `completa`).
 */
export function recargar(completa = false): Promise<void> {
  if (!hayToken()) return Promise.resolve()
  if (!recargaEnCurso) {
    const ruta = !completa && estado.cursor ? `/sync?desde=${encodeURIComponent(estado.cursor)}` : '/sync'
    const mia = estado.sesion
    const tarea: Promise<void> = http
      .get<Snapshot>(ruta)
      .then((s) => { if (mia === estado.sesion) aplicar(s) })
      .finally(() => {
        if (recargaEnCurso === tarea) recargaEnCurso = null
      })
    recargaEnCurso = tarea
  }
  return recargaEnCurso
}

/** Confirma en segundo plano lo que el servidor ya aceptó, sin hacer esperar a la persona (y sin pisar una consulta en curso). */
/**
 * Confirma con el servidor después de un cambio. Si el mostrador cobra varias ventas seguidas,
 * se junta todo en una sola sincronización: la pantalla ya cambió al instante y el servidor
 * no recibe una descarga por cada venta.
 */
let esperaSync: ReturnType<typeof setTimeout> | undefined

export function sincronizarDespues() {
  clearTimeout(esperaSync)
  esperaSync = setTimeout(() => {
    void (recargaEnCurso ?? Promise.resolve()).catch(() => {}).then(() => recargar()).catch(() => {})
  }, 1500)
}

/** Mantiene los datos al día entre varios equipos (otra caja, el regente) sin recargar todo. */
let vigilancia = 0

export function vigilarCambios() {
  if (vigilancia || typeof window === 'undefined') return
  const alVolver = () => { if (document.visibilityState === 'visible') void recargar().catch(() => {}) }
  document.addEventListener('visibilitychange', alVolver)
  vigilancia = window.setInterval(() => {
    if (document.visibilityState === 'visible') void recargar().catch(() => {})
  }, 60_000)
}

export function dejarDeVigilar() {
  lecturas.clear()
  window.clearInterval(vigilancia)
  vigilancia = 0
}

/** Una descarga que venía en camino ya no se aplica. */
export function olvidarSincronizacion() {
  estado.sesion++
  recargaEnCurso = null
  estado.cursor = null
  porGuardar.clear()
}
