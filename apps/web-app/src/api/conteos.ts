// Conteos de inventario. Van siempre al servidor: el conteo es ciego y las cantidades del sistema no viajan aquí.
import { http } from './client'

export type TipoConteo = 'ciclico' | 'general' | 'libre'

export interface ConteoPendiente {
  id: string
  tipo: TipoConteo
  estado: 'pendiente' | 'recontar'
  loteId: string
  lote: string
  vence: string
  productoId: string
  rotacion: 'alta' | 'media' | 'baja'
}
export interface Avance { hechos: number; total: number }
export type Grupo = 'alta' | 'media' | 'baja' | 'general'
export interface ResumenConteos { pendientes: ConteoPendiente[]; porAprobar: number; puedeAprobar: boolean; avance?: Record<Grupo, Avance> }
export interface PorAprobar {
  id: string
  tipo: TipoConteo
  lote: string
  productoId: string
  contadoPor: string | null
  contadoEn: string | null
  propio: boolean
  sistema: number | null
  primero: number | null
  segundo: number | null
}
export type ResultadoConteo = 'correcto' | 'recontar' | 'por_aprobar'

export const listar = () => http.get<ResumenConteos>('/conteos')
export const iniciarGeneral = () => http.post('/conteos/general')
export const iniciarLibre = (productoId: string) => http.post('/conteos/libre', { productoId })
export const contar = (id: string, cantidad: number, ean: string) => http.post<{ resultado: ResultadoConteo }>(`/conteos/${id}/contar`, { cantidad, ean })
export const bandeja = () => http.get<PorAprobar[]>('/conteos/aprobaciones')
export const resolver = (id: string, accion: 'aprobar' | 'recontar') => http.post(`/conteos/${id}/resolver`, { accion })
export const aprobadores = () => http.get<string[]>('/conteos/aprobadores')
export const fijarAprobador = (usuarioId: string, activo: boolean) => http.post<string[]>('/conteos/aprobadores', { usuarioId, activo })
