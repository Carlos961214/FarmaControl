// El frontend solo habla con el core-service (NestJS), nunca con Hasura.
import { ApiError } from './types'
import { haptica } from '../utils/haptica'

const BASE_URL = import.meta.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api'
const TOKEN_KEY = 'farmacontrol.token'

let token = leerTokenGuardado()

/**
 * «Recordarme» guarda la sesión en localStorage (sobrevive a cerrar la pestaña o el
 * navegador, 7 días); si no, en sessionStorage (solo mientras la pestaña esté abierta).
 */
export function almacenSesion(): Storage | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage
  } catch {
    return null
  }
}

function leerTokenGuardado(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function guardarToken(nuevo: string, recordar = false) {
  token = nuevo
  try {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
    ;(recordar ? localStorage : sessionStorage).setItem(TOKEN_KEY, nuevo)
  } catch {
    // sin almacenamiento: la sesión dura mientras la pestaña esté abierta
  }
}

export function borrarToken() {
  token = ''
  try {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // nada que borrar
  }
}

export function hayToken(): boolean {
  return !!token
}

async function pedir<T>(metodo: 'GET' | 'POST' | 'PATCH' | 'PUT', path: string, cuerpo?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const formData = typeof FormData !== 'undefined' && cuerpo instanceof FormData
  if (cuerpo !== undefined && !formData) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: metodo,
      headers,
      body: cuerpo === undefined ? undefined : formData ? cuerpo : JSON.stringify(cuerpo),
    })
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor. Revisa tu conexión.')
  }

  if (res.status === 204) {
    if (metodo !== 'GET') haptica.exito()
    return undefined as T
  }

  let datos: unknown = null
  try {
    datos = await res.json()
  } catch {
    // respuesta sin cuerpo
  }

  if (!res.ok) {
    const error = datos as { codigo?: string; mensaje?: string; message?: string; detalles?: string[] } | null
    if (res.status === 401 && path !== '/auth/login') {
      borrarToken()
      window.dispatchEvent(new Event('farmacontrol:sesion-expirada'))
    }
    if (metodo !== 'GET' && res.status !== 401) haptica.error()
    throw new ApiError(
      res.status,
      error?.codigo ?? 'ERROR_SERVIDOR',
      error?.mensaje ?? error?.message ?? `El servidor respondió ${res.status}.`,
    )
  }
  if (metodo !== 'GET' && !path.startsWith('/auth/') && !path.startsWith('/notificaciones') && !path.includes('leer-lote') && !path.includes('analizar')) haptica.exito()
  return datos as T
}

export const http = {
  get: <T>(path: string) => pedir<T>('GET', path),
  post: <T>(path: string, cuerpo?: unknown) => pedir<T>('POST', path, cuerpo),
  postForm: <T>(path: string, cuerpo: FormData) => pedir<T>('POST', path, cuerpo),
  patch: <T>(path: string, cuerpo?: unknown) => pedir<T>('PATCH', path, cuerpo),
  put: <T>(path: string, cuerpo?: unknown) => pedir<T>('PUT', path, cuerpo),
}
