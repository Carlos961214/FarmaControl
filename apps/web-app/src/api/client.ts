// El frontend solo habla con el core-service (NestJS), nunca con Hasura.
import { registrarLlamada } from '../utils/diagnostico'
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

/** Mensaje que se muestra cuando el servidor no manda uno propio: dice qué pasó y qué hacer, sin términos técnicos. */
function mensajePorEstado(status: number): string {
  if (status === 400 || status === 422) return 'Hay datos que no son válidos. Revisa el formulario e intenta de nuevo.'
  if (status === 403) return 'No tienes permiso para hacer esto. Pídele al administrador que lo haga o que te lo habilite.'
  if (status === 404) return 'No se encontró lo que buscabas. Es posible que ya no exista; actualiza la pantalla.'
  if (status === 409) return 'Esto ya cambió desde otro equipo. Actualiza la pantalla e intenta de nuevo.'
  if (status === 413) return 'El archivo es muy pesado. Prueba con una foto más pequeña.'
  if (status === 429) return 'Hiciste muchas solicitudes seguidas. Espera un momento e intenta de nuevo.'
  if (status >= 500) return 'El servidor tuvo un problema. No se perdió nada; intenta de nuevo en unos segundos.'
  return 'Algo salió mal. Intenta de nuevo.'
}

/** Lecturas con foto tardan más; el resto se corta pronto para no dejar la pantalla esperando. */
const ESPERA_MS = 25_000
const ESPERA_FOTO_MS = 45_000

async function pedir<T>(metodo: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, cuerpo?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const formData = typeof FormData !== 'undefined' && cuerpo instanceof FormData
  if (cuerpo !== undefined && !formData) headers['Content-Type'] = 'application/json'
  const enviado = token
  if (enviado) headers.Authorization = `Bearer ${enviado}`

  let res: Response
  const t0 = performance.now()
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: metodo,
      headers,
      body: cuerpo === undefined ? undefined : formData ? cuerpo : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(formData ? ESPERA_FOTO_MS : ESPERA_MS),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'TimeoutError') {
      throw new ApiError(0, 'TIEMPO_AGOTADO', 'La conexión está muy lenta y no respondió a tiempo. Intenta de nuevo cuando mejore la señal.')
    }
    throw new ApiError(0, 'SIN_CONEXION', 'Sin conexión a internet. Revisa tu señal e intenta de nuevo.')
  }

  if (res.status === 204) {
    registrarLlamada(metodo, path, performance.now() - t0, res.status, 0)
    if (metodo !== 'GET') haptica.exito()
    return undefined as T
  }

  let datos: unknown = null
  try {
    datos = await res.json()
  } catch {
    // respuesta sin cuerpo
  }

  registrarLlamada(metodo, path, performance.now() - t0, res.status, Number(res.headers.get('content-length')) || 0)
  if (!res.ok) {
    const error = datos as { codigo?: string; mensaje?: string; message?: string; detalles?: string[] } | null
    // Si mientras tanto llegó una sesión nueva (cambio de contraseña), este rechazo es de la vieja
    if (res.status === 401 && path !== '/auth/login' && enviado === token) {
      borrarToken()
      window.dispatchEvent(new Event('farmacontrol:sesion-expirada'))
    }
    if (error?.codigo === 'CAMBIO_PASSWORD_REQUERIDO') {
      window.dispatchEvent(new Event('farmacontrol:cambiar-password'))
    }
    if (metodo !== 'GET' && res.status !== 401) haptica.error()
    throw new ApiError(
      res.status,
      error?.codigo ?? 'ERROR_SERVIDOR',
      error?.mensaje ?? mensajePorEstado(res.status),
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
  delete: <T>(path: string) => pedir<T>('DELETE', path),
}
