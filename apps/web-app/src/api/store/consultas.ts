// Lecturas sobre la caché: no llaman al servidor ni cambian nada.
import { ApiError, type Lote, type MotivoApagado, type Producto, type Rol, type Stock, type TipoMovimiento, type UnidadContenido, type Usuario } from '../types'
import { diasRestantes, hoyISO, signo, sumarDias } from '../../utils/formato'
import { leerUsos, normalizar, palabrasDe, preparar, puntajePreparado, type BuscablePreparado } from '../../utils/busqueda'
import { estado } from './nucleo'

export function producto(pid: string): Producto {
  const p = estado.db.productos.find((x) => x.id === pid)
  if (!p) throw new ApiError(404, 'PRODUCTO_NO_ENCONTRADO', 'El producto no existe')
  return p
}

export function lote(lid: string): Lote {
  const l = estado.db.lotes.find((x) => x.id === lid)
  if (!l) throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe')
  return l
}

export function usuario(uid: string): Usuario | undefined {
  return estado.db.usuarios.find((u) => u.id === uid)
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
  if (!indiceLotes || indiceLotes.ref !== estado.db.lotes) {
    const mapa = new Map<string, Lote[]>()
    for (const l of estado.db.lotes) {
      const a = mapa.get(l.productoId)
      if (a) a.push(l); else mapa.set(l.productoId, [l])
    }
    indiceLotes = { ref: estado.db.lotes, mapa }
  }
  return indiceLotes.mapa.get(pid) ?? SIN_LOTES
}

export function lotesFefo(pid: string, incluirTodos = false): Lote[] {
  const limite = sumarDias(hoyISO(), estado.db.configuracion.diasCuarentena)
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
  return l.estado === 'disponible' && diasRestantes(l.fechaVencimiento) <= estado.db.configuracion.diasAvisoVencimiento
}

export function fechaCuarentena(l: Lote): string {
  return sumarDias(l.fechaVencimiento, -estado.db.configuracion.diasCuarentena)
}

export function devolverAMasTardar(l: Lote): string {
  return sumarDias(l.fechaVencimiento, -estado.db.configuracion.diasEscalarAdmin)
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
  if (!indiceBusqueda || indiceBusqueda.productos !== estado.db.productos || indiceBusqueda.lotes !== estado.db.lotes) {
    const mapa = new Map<string, BuscablePreparado>()
    for (const p of estado.db.productos) {
      mapa.set(p.id, preparar({
        id: p.id,
        textos: [p.nombreComercial, p.laboratorio, ...p.principios.map((x) => x.nombre)],
        codigos: [...codigosDe(p), ...lotesDe(p.id).map((l) => l.codigo)],
      }))
    }
    indiceBusqueda = { productos: estado.db.productos, lotes: estado.db.lotes, mapa }
  }
  return indiceBusqueda.mapa
}

export function buscarProductos(q: string): Producto[] {
  const t = q.trim()
  if (!t) return estado.db.productos
  const indice = buscables()
  const palabras = palabrasDe(t)
  const bruto = normalizar(t)
  const usos = leerUsos()
  return estado.db.productos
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
  return estado.db.notificaciones.filter((n) => n.rolDestino === rol).sort((a, b) => b.creadaEn.localeCompare(a.creadaEn))
}

export function nombreForma(p: Producto): string {
  return estado.db.formas.find((x) => x.id === p.formaId)?.nombre ?? '—'
}

/** "Caja x10", "Frasco x120 ml" */
export function textoPresentacion(p: Producto): string {
  const e = estado.db.presentaciones.find((x) => x.id === p.presentacionId)?.nombre ?? '—'
  const UNIDADES_CONTENIDO: Record<UnidadContenido, string> = { und: '', ml: ' ml', g: ' g' }
  return `${e} x${p.contenido}${UNIDADES_CONTENIDO[p.contenidoUnidad]}`
}

export const MOTIVOS_APAGADO: Record<MotivoApagado, string> = {
  retiro_laboratorio: 'Retiro preventivo del laboratorio',
  alerta_sanitaria: 'Alerta sanitaria INVIMA',
  revision_calidad: 'Revisión de calidad',
  otro: 'Otro',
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
