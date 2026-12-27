// Ventas y entradas hechas sin internet: esperan en el teléfono y se envían solas.
import { hayToken, http } from '../client'
import { ApiError } from '../types'
import { guardarLocal, leerLocal } from '../offline'
import { cambio, estado, guardarCopia, useDb } from './nucleo'
import { recargar } from './sincronizacion'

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
  /** Quién la hizo: solo se envía con su sesión y sobrevive a que venza o se cierre */
  usuarioId?: string
}

/** Todo lo que espera en este teléfono, de cualquier persona */
let cola: Pendiente[] = []

let colaLeida: Promise<void> | null = null

/** Lee la cola guardada una sola vez, antes de que algo pueda escribir encima. */
export function cargarCola(): Promise<void> {
  colaLeida ??= leerLocal<Pendiente[]>('cola').then((guardada) => {
    if (guardada?.length) cola = [...guardada, ...cola.filter((p) => !guardada.some((g) => g.id === p.id))]
  })
  return colaLeida
}

const esMia = (p: Pendiente) => !!estado.usuarioActual && (!p.usuarioId || p.usuarioId === estado.usuarioActual.id)

function guardarCola() {
  void guardarLocal('cola', cola)
}

export function usePendientes(): Pendiente[] {
  useDb()
  return cola.filter(esMia)
}

export function reclamarPendientes() {
  if (!estado.usuarioActual) return
  const uid = estado.usuarioActual.id
  cola = cola.map((p) => (p.usuarioId ? p : { ...p, usuarioId: uid }))
  void cargarCola().then(guardarCola)
}

export function poner(p: Pendiente) {
  cola = [...cola, { ...p, usuarioId: estado.usuarioActual?.id }]
  guardarCola()
  guardarCopia()
  cambio()
}

let enviando = false

const firmaVenta = (items: { productoId: string; cantidad: number }[]) =>
  items.map((i) => `${i.productoId}:${i.cantidad}`).sort().join('|')

/** ¿El servidor ya registró esta venta? (la red falló justo después de enviarla) */
function yaRegistrada(p: Pendiente): boolean {
  const t = new Date(p.creadaEn).getTime()
  if (p.tipo === 'entrada') {
    const d = p.datos as { productoId: string; codigoLote: string; cajas: number }
    return estado.db.movimientos.some((m) =>
      m.tipo === 'entrada' && !m.id.startsWith('local-') && m.usuarioId === estado.usuarioActual?.id &&
      m.productoId === d.productoId && (m.lote ?? '').toUpperCase() === d.codigoLote.trim().toUpperCase() &&
      m.cantidad === d.cajas && Math.abs(new Date(m.fecha).getTime() - t) <= 120_000)
  }
  const items = p.datos.items as { productoId: string; cantidad: number }[]
  const firma = firmaVenta(items)
  return estado.db.ventas.some((v) => {
    if (v.id.startsWith('local-') || v.usuarioId !== estado.usuarioActual?.id) return false
    if (Math.abs(new Date(v.fecha).getTime() - t) > 120_000) return false
    const porProducto = new Map<string, number>()
    for (const d of v.detalles) porProducto.set(d.productoId, (porProducto.get(d.productoId) ?? 0) + d.cantidad)
    return [...porProducto].map(([k, n]) => `${k}:${n}`).sort().join('|') === firma
  })
}

/** Envía en orden lo guardado sin conexión. Se detiene si vuelve a faltar la señal. */
export async function enviarPendientes(): Promise<void> {
  const porEnviar = () => cola.filter((p) => esMia(p) && p.estado === 'pendiente')
  if (enviando || !hayToken() || !porEnviar().length) return
  enviando = true
  const mia = estado.sesion
  try {
    for (const p of porEnviar()) {
      if (mia !== estado.sesion) break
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
    if (mia !== estado.sesion) {
      // La sesión cambió mientras se enviaba: no hay nada de esta persona que repintar
    } else if (porEnviar().length) {
      // Aún falta señal: se conserva lo provisional hasta poder enviarlo
      cambio()
    } else {
      // Todo resuelto: se quita lo provisional y se vuelve a pedir todo para que el stock local
      // quede igual al del servidor (también deshace el descuento de lo que el servidor rechazó)
      estado.db = { ...estado.db, ventas: estado.db.ventas.filter((v) => !v.id.startsWith('local-')) }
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
