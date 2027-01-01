import { http } from './client'
import type { Usuario } from './types'

/** Personas con los datos que solo ve el administrador (correo y foto). */
export const listarEquipo = () => http.get<Usuario[]>('/usuarios')
