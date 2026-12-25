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
  mio?: boolean
  sistema: number | null
  primero: number | null
  segundo: number | null
  ultimoCorrecto?: string | null
  cruzados?: { lote: string; diferencia: number }[]
  movimientos?: MovimientoRevision[]
}
export interface MovimientoRevision { id: string; tipo: string; cantidad: number; fecha: string; documento: string | null; motivo: string | null; usuario: string | null; despues: boolean }
export type Causa = 'facturacion' | 'ingreso' | 'sin_explicacion'
export interface Diferencia { id: string; causa: Causa; cantidad: number; fecha: string; nota: string | null; aprobo: string | null; producto: string; lote: string }
export type ResultadoConteo = 'correcto' | 'recontar' | 'por_aprobar'

export const listar = () => http.get<ResumenConteos>('/conteos')
export const iniciarGeneral = () => http.post('/conteos/general')
export const contar = (id: string, cantidad: number, ean: string) => http.post<{ resultado: ResultadoConteo }>(`/conteos/${id}/contar`, { cantidad, ean })
export const bandeja = () => http.get<PorAprobar[]>('/conteos/aprobaciones')
export const resolver = (id: string, accion: 'aprobar' | 'recontar', causa?: Causa, nota?: string) => http.post(`/conteos/${id}/resolver`, { accion, causa, nota })
export const diferencias = () => http.get<Diferencia[]>('/conteos/diferencias')
export const aprobadores = () => http.get<string[]>('/conteos/aprobadores')
export const fijarAprobador = (usuarioId: string, activo: boolean) => http.post<string[]>('/conteos/aprobadores', { usuarioId, activo })
