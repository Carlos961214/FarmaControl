// Sedes de la droguería y quién puede trabajar en cada una (solo el administrador).
import { http } from './client'

export interface Sede {
  id: string
  nombre: string
  activa: boolean
  /** ids de las personas que pueden trabajar en ella */
  usuarios: string[]
}

export const listarSedes = () => http.get<Sede[]>('/sedes')
export const crearSede = (nombre: string) => http.post<Sede[]>('/sedes', { nombre })
export const editarSede = (id: string, cambios: { nombre?: string; activa?: boolean }) => http.patch<Sede[]>(`/sedes/${id}`, cambios)
export const asignarSedes = (usuarioId: string, sedes: string[]) => http.put<Sede[]>(`/usuarios/${usuarioId}/sedes`, { sedes })
