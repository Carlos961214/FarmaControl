// Cuarentena, administración y avisos.
import { http } from '../client'
import { type Configuracion, type Devolucion, type Ficha, type Notificacion, type Rol } from '../types'
import { recargar } from './sincronizacion'
import { cambio, estado } from './nucleo'
import { notificacionesDe } from './consultas'

export async function confirmarSeparacion(loteId: string): Promise<void> {
  await http.post(`/lotes/${loteId}/separacion`)
  await recargar()
}

export async function registrarDevolucion(
  d: { loteId: string; destino: 'proveedor' | 'bodega'; documentoSoporte: string; cajas: number },
): Promise<Devolucion> {
  const dev = await http.post<Devolucion>('/devoluciones', d)
  await recargar()
  return dev
}

export async function cerrarIncidente(incidenteId: string, acta: string): Promise<void> {
  await http.post(`/incidentes/${incidenteId}/cierre`, { acta })
  await recargar()
}

export async function crearUsuario(d: { nombre: string; usuario: string; rol: Rol; passwordTemporal: string }): Promise<void> {
  await http.post('/usuarios', d)
  await recargar()
}

/** Cambios del administrador sobre una persona: rol, correo y contraseña temporal. */
export async function editarUsuario(uid: string, cambios: { rol?: Rol; correo?: string; foto?: string; ficha?: Ficha; passwordTemporal?: string }): Promise<void> {
  await http.patch(`/usuarios/${uid}`, cambios)
  await recargar()
}

export async function cambiarActivo(uid: string, activo: boolean): Promise<void> {
  await http.patch(`/usuarios/${uid}`, { activo })
  await recargar()
}

/** Cambia un ajuste al instante en pantalla y lo guarda en segundo plano; si falla, lo devuelve. */
export async function guardarConfiguracionRapido(c: Partial<Configuracion>): Promise<void> {
  const antes = estado.db.configuracion
  estado.db = { ...estado.db, configuracion: { ...antes, ...c } }
  cambio()
  try {
    await http.put('/configuracion', c)
  } catch (e) {
    estado.db = { ...estado.db, configuracion: antes }
    cambio()
    throw e
  }
}

export async function guardarConfiguracion(c: Partial<Configuracion>): Promise<void> {
  await http.put('/configuracion', c)
  await recargar()
}

function ponerNotificaciones(cambiar: (n: Notificacion[]) => Notificacion[]) {
  estado.db = { ...estado.db, notificaciones: cambiar(estado.db.notificaciones) }
  cambio()
}

const conLectura = (ids: Set<string>, uid: string) => (todas: Notificacion[]) =>
  todas.map((n) => (ids.has(n.id) && !n.leidaPor.includes(uid) ? { ...n, leidaPor: [...n.leidaPor, uid] } : n))

export async function marcarLeida(nid: string, uid: string): Promise<void> {
  await http.post(`/notificaciones/${nid}/leida`)
  ponerNotificaciones(conLectura(new Set([nid]), uid))
}

/** Quita un aviso de la bandeja de esta persona; para las demás sigue igual. */
export async function descartarNotificacion(nid: string): Promise<void> {
  ponerNotificaciones((todas) => todas.filter((n) => n.id !== nid))
  await http.post(`/notificaciones/${nid}/descartar`)
}

/** Quita de la bandeja todos los avisos que esta persona ya leyó. */
export async function descartarLeidas(rol: Rol, uid: string): Promise<void> {
  const ids = new Set(notificacionesDe(rol).filter((n) => n.leidaPor.includes(uid)).map((n) => n.id))
  ponerNotificaciones((todas) => todas.filter((n) => !ids.has(n.id)))
  await http.post('/notificaciones/descartar-leidas')
}

export async function marcarTodasLeidas(rol: Rol, uid: string): Promise<void> {
  await http.post('/notificaciones/leidas')
  ponerNotificaciones(conLectura(new Set(notificacionesDe(rol).map((n) => n.id)), uid))
}
