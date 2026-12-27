// Ingreso, sesión guardada y salida.
import { borrarToken, guardarToken, hayToken, http, almacenSesion } from '../client'
import { ApiError, type Usuario } from '../types'
import { borrarLocal, leerLocal } from '../offline'
import { cargarCola, enviarPendientes, reclamarPendientes } from './cola'
import { cambio, cancelarCopia, estado, guardarCopia, type Db, vacio } from './nucleo'
import { dejarDeVigilar, olvidarSincronizacion, recargar, vigilarCambios } from './sincronizacion'
import { olvidarIntentos } from './mostrador'

export async function login(nombreUsuario: string, password: string, recordar = false): Promise<Usuario> {
  const r = await http.post<{ accessToken: string; usuario: Usuario }>('/auth/login', {
    usuario: nombreUsuario.trim().toLowerCase(),
    password,
    recordar,
  })
  await cargarCola()
  guardarToken(r.accessToken, recordar)
  estado.usuarioActual = r.usuario
  // Con contraseña temporal el servidor no entrega datos: primero se cambia
  if (r.usuario.debeCambiarPassword) return r.usuario
  try {
    await recargar(true)
    vigilarCambios()
    void enviarPendientes()
  } catch (e) {
    borrarToken()
    throw e
  }
  return r.usuario
}

const faltaCambiarPassword = (e: unknown) => {
  if (e instanceof ApiError && e.codigo === 'CAMBIO_PASSWORD_REQUERIDO') return
  throw e
}

/** Cambia la contraseña temporal y, ya habilitada la cuenta, carga los datos. */
export async function cambiarPassword(actual: string, nueva: string): Promise<Usuario> {
  const r = await http.post<{ accessToken?: string } | undefined>('/auth/cambiar-password', { actual, nueva })
  if (r?.accessToken) guardarToken(r.accessToken, almacenSesion() === localStorage)
  const u = { ...(estado.usuarioActual ?? (await http.get<Usuario>('/auth/me'))), debeCambiarPassword: false }
  estado.usuarioActual = u
  // Si la carga falla (mala señal) la clave ya quedó cambiada: se reintenta sola
  await recargar(true).catch(() => {})
  vigilarCambios()
  void enviarPendientes()
  return u
}

/** Recupera la sesión guardada en la pestaña (token + foto del servidor). */
export async function restaurarSesion(): Promise<Usuario | null> {
  await cargarCola()
  if (!hayToken()) return null

  // Con una copia guardada en el teléfono la app abre al instante: la sesión se valida
  // y los datos se actualizan por detrás, sin pantalla de carga esperando al servidor.
  const copia = await leerLocal<{ db: Db; cursor: string | null; usuario: Usuario }>('copia')
  if (copia?.usuario) {
    estado.db = { ...vacio(), ...copia.db }
    estado.cursor = copia.cursor
    estado.usuarioActual = copia.usuario
    cambio()
    vigilarCambios()
    void validarEnSegundoPlano()
    return copia.usuario
  }

  // Primera vez en este teléfono (sin copia): hay que esperar al servidor
  try {
    // La sesión y los datos se piden a la vez, no uno detrás del otro
    const [u] = await Promise.all([http.get<Usuario>('/auth/me'), recargar(true).catch(faltaCambiarPassword)])
    estado.usuarioActual = u
    if (u.debeCambiarPassword) return u
    guardarCopia() // los datos llegaron antes de conocer al usuario: se guarda la copia ahora
    vigilarCambios()
    void enviarPendientes()
    return u
  } catch (e) {
    // Solo una sesión vencida o revocada la borra; sin conexión se conserva para reintentar
    if (e instanceof ApiError && e.statusCode === 401) {
      cerrarSesion()
      return null
    }
    return null
  }
}

/** Confirma la sesión y trae lo nuevo sin que la pantalla espere. Si la sesión venció, cierra con aviso. */
async function validarEnSegundoPlano() {
  try {
    const [u] = await Promise.all([http.get<Usuario>('/auth/me'), recargar().catch(faltaCambiarPassword)])
    if (estado.usuarioActual && (u.rol !== estado.usuarioActual.rol || u.nombre !== estado.usuarioActual.nombre || u.debeCambiarPassword !== estado.usuarioActual.debeCambiarPassword)) {
      window.dispatchEvent(new CustomEvent('farmacontrol:usuario', { detail: u }))
    }
    estado.usuarioActual = u
    if (!u.debeCambiarPassword) void enviarPendientes()
  } catch (e) {
    if (e instanceof ApiError && e.statusCode === 401) {
      cerrarSesion()
      window.dispatchEvent(new Event('farmacontrol:sesion-expirada'))
    }
    // sin conexión u otro fallo: se sigue con la copia y se reintenta solo (vigilancia y cola)
    else void enviarPendientes()
  }
}

export function cerrarSesion() {
  borrarToken()
  dejarDeVigilar()
  // Lo que no se ha enviado se queda en el teléfono, marcado con su dueño
  reclamarPendientes()
  olvidarSincronizacion()
  olvidarIntentos()
  cancelarCopia()
  estado.usuarioActual = null
  estado.db = vacio()
  void borrarLocal('copia')
  cambio()
}
