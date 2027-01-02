// Estado compartido: la caché en memoria, quién está dentro y la copia guardada en el teléfono.
import { useSyncExternalStore } from 'react'
import { type Configuracion, type Devolucion, type Estante, type Faltante, type Incidente, type ItemCatalogo, type Lote, type Movimiento, type Notificacion, type Producto, type Usuario, type Venta } from '../types'
import { guardarLocal } from '../offline'

export interface Db {
  usuarios: Usuario[]
  formas: ItemCatalogo[]
  presentaciones: ItemCatalogo[]
  productos: Producto[]
  lotes: Lote[]
  movimientos: Movimiento[]
  ventas: Venta[]
  devoluciones: Devolucion[]
  faltantes: Faltante[]
  incidentes: Incidente[]
  notificaciones: Notificacion[]
  configuracion: Configuracion
  /** Puede faltar en una copia guardada por una versión anterior. */
  estantes?: Estante[]
}

export const CONFIG_BASE: Configuracion = {
  nombreDrogueria: '',
  diasAvisoVencimiento: 90,
  diasCuarentena: 30,
  diasPlazoSeparacion: 1,
  diasEscalarAdmin: 15,
  stockMinimoDefecto: 10,
  tempAmbienteMin: 15,
  tempAmbienteMax: 30,
  humedadMin: 35,
  humedadMax: 70,
  usaNevera: true,
  opera24h: false,
  tempNeveraMin: 2,
  tempNeveraMax: 8,
}

export const vacio = (): Db => ({
  usuarios: [],
  formas: [],
  presentaciones: [],
  productos: [],
  lotes: [],
  movimientos: [],
  ventas: [],
  devoluciones: [],
  faltantes: [],
  incidentes: [],
  notificaciones: [],
  configuracion: { ...CONFIG_BASE },
  estantes: [],
})

export const estado = {
  db: vacio(),
  /** Hasta dónde se ha sincronizado */
  cursor: null as string | null,
  usuarioActual: null as Usuario | null,
  /** Cambia al cerrar sesión */
  sesion: 0,
}

let version = 0

const listeners = new Set<() => void>()

export function cambio() {
  version++
  listeners.forEach((l) => l())
}

function suscribir(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

const verVersion = () => version

export function useDb(): Db {
  useSyncExternalStore(suscribir, verVersion)
  return estado.db
}

let temporizadorCopia = 0

/** Guarda en el teléfono lo último que se vio, para poder abrir la app sin internet. */
export function guardarCopia() {
  if (typeof window === 'undefined' || !estado.usuarioActual) return
  window.clearTimeout(temporizadorCopia)
  temporizadorCopia = window.setTimeout(() => {
    void guardarLocal('copia', { db: estado.db, cursor: estado.cursor, usuario: estado.usuarioActual, guardadaEn: ahora() })
  }, 800)
}

export const id = () => Math.random().toString(36).slice(2, 10)

export const ahora = () => new Date().toISOString()

export function cancelarCopia() {
  window.clearTimeout(temporizadorCopia)
}
