// Estantes y puesto de cada producto.
import { http } from '../client'
import type { Producto, Ubicacion } from '../types'
import { entrepano } from '../../utils/etiquetas'
import { estado } from './nucleo'
import { recargar } from './sincronizacion'

export async function crearEstante(d: { nombre: string; niveles: number; puestos: number }): Promise<void> {
  await http.post('/estantes', d)
  await recargar()
}

export async function eliminarEstante(id: string): Promise<void> {
  await http.delete(`/estantes/${id}`)
  await recargar()
}

/** Con `null` el producto queda sin ubicación. */
export async function ubicarProducto(productoId: string, ubicacion: Ubicacion | null): Promise<void> {
  await http.patch(`/productos/${productoId}/ubicacion`, ubicacion ?? { estanteId: null })
  await recargar()
}

/** «Estante 1 · Entrepaño A», o vacío si el producto no tiene ubicación. */
export function textoUbicacion(p: Producto): string {
  const u = p.ubicacion
  const e = u && estado.db.estantes?.find((x) => x.id === u.estanteId)
  return u && e ? `${e.nombre} · Entrepaño ${entrepano(e, u.nivel).parte}` : ''
}
