import type { ReactNode } from 'react'
import {
  IcAjustes, IcCaja, IcCatalogo, IcCuarentena, IcDataMatrix, IcEscanear, IcHistorial, IcInicio, IcInventario, IcLibro, IcTermometro, IcUsuarios,
} from '../components/iconos'
import type { Rol } from '../api/types'

export interface ItemNav {
  ruta: string
  etiqueta: string
  icono: ReactNode
  roles: Rol[]
  /** Nivel intermedio de la ruta de migas. */
  seccion: string
  /** Bloque del riel: entre bloques va una línea divisoria. */
  grupo: number
  proximamente?: boolean
  /** En el celular va en «Más», no en la barra inferior. */
  enMas?: boolean
  contador?: 'cuarentena' | 'faltantes'
}

const todos: Rol[] = ['auxiliar', 'regente', 'administrador']

export const itemsNav: ItemNav[] = [
  { ruta: '/inicio', etiqueta: 'Inicio', icono: <IcInicio />, roles: todos, seccion: 'Inicio', grupo: 1 },
  { ruta: '/vender', etiqueta: 'Vender', icono: <IcEscanear />, roles: ['auxiliar', 'administrador'], seccion: 'Operación', grupo: 1 },
  { ruta: '/entrada', etiqueta: 'Registrar entrada', icono: <IcCaja />, roles: ['auxiliar', 'administrador'], seccion: 'Operación', grupo: 1 },
  { ruta: '/stickers', etiqueta: 'Stickers GS1', icono: <IcDataMatrix />, roles: ['auxiliar', 'administrador'], seccion: 'Operación', grupo: 1, proximamente: true },
  { ruta: '/inventario', etiqueta: 'Inventario', icono: <IcInventario />, roles: todos, seccion: 'Consulta', grupo: 2 },
  { ruta: '/historial', etiqueta: 'Historial', icono: <IcHistorial />, roles: todos, seccion: 'Consulta', grupo: 2 },
  { ruta: '/ambiente', etiqueta: 'Temperatura y humedad', icono: <IcTermometro />, roles: todos, seccion: 'Consulta', grupo: 2, enMas: true },
  { ruta: '/cuarentena', etiqueta: 'Cuarentena', icono: <IcCuarentena />, roles: ['regente', 'administrador'], seccion: 'Regente', grupo: 3, contador: 'cuarentena' },
  { ruta: '/ajustes', etiqueta: 'Ajustes y conteo', icono: <IcAjustes />, roles: ['regente', 'administrador'], seccion: 'Regente', grupo: 3, contador: 'faltantes' },
  { ruta: '/control-especial', etiqueta: 'Control especial', icono: <IcLibro />, roles: ['regente', 'administrador'], seccion: 'Regente', grupo: 3, enMas: true },
  { ruta: '/catalogo', etiqueta: 'Catálogo', icono: <IcCatalogo />, roles: ['regente', 'administrador'], seccion: 'Regente', grupo: 3 },
  { ruta: '/usuarios', etiqueta: 'Usuarios y ajustes', icono: <IcUsuarios />, roles: ['administrador'], seccion: 'Administrador', grupo: 4 },
]

export function rutaInicial(rol: Rol) {
  return rol === 'auxiliar' ? '/modo' : '/inicio'
}
