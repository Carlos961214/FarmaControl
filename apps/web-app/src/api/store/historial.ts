// Historial completo y kardex (paginados en el servidor).
import { http } from '../client'
import { type Movimiento, type TipoMovimiento } from '../types'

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
