import type { ReactNode } from 'react'
import {
  IcAjustes, IcCaja, IcCatalogo, IcCuarentena, IcDataMatrix, IcEscanear, IcHistorial, IcInicio, IcInventario, IcLibro, IcTermometro, IcUsuarios,
} from '../components/iconos'
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined'
import BarChartOutlined from '@mui/icons-material/BarChartOutlined'
import ChecklistRounded from '@mui/icons-material/ChecklistRounded'
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined'
import type { Rol } from '../api/types'

export type GrupoId = 'inicio' | 'operacion' | 'inventario' | 'normativa' | 'administracion'

/** Bloques del menú lateral: cada uno se puede abrir y cerrar. «inicio» va suelto, sin encabezado. */
export const grupos: { id: GrupoId; etiqueta: string; icono?: ReactNode }[] = [
  { id: 'inicio', etiqueta: 'Inicio' },
  { id: 'operacion', etiqueta: 'Ventas e ingresos', icono: <StorefrontOutlined /> },
  { id: 'inventario', etiqueta: 'Inventario', icono: <Inventory2Outlined /> },
  { id: 'normativa', etiqueta: 'Documentación reglamentaria', icono: <VerifiedUserOutlined /> },
  { id: 'administracion', etiqueta: 'Administración', icono: <AdminPanelSettingsOutlined /> },
]

export interface ItemNav {
  ruta: string
  etiqueta: string
  icono: ReactNode
  roles: Rol[]
  /** Bloque del menú lateral al que pertenece (también es el nivel intermedio de las migas). */
  grupo: GrupoId
  proximamente?: boolean
  /** En el celular va en «Más», no en la barra inferior. */
  enMas?: boolean
  contador?: 'cuarentena' | 'faltantes'
}

export const iconoGrupo = (id: GrupoId) => grupos.find((g) => g.id === id)?.icono
export const etiquetaGrupo = (id: GrupoId) => grupos.find((g) => g.id === id)?.etiqueta ?? ''

const todos: Rol[] = ['auxiliar', 'regente', 'administrador']

export const itemsNav: ItemNav[] = [
  { ruta: '/inicio', etiqueta: 'Inicio', icono: <IcInicio />, roles: todos, grupo: 'inicio' },
  { ruta: '/vender', etiqueta: 'Vender', icono: <IcEscanear />, roles: ['auxiliar', 'administrador'], grupo: 'operacion' },
  { ruta: '/entrada', etiqueta: 'Registrar entrada', icono: <IcCaja />, roles: ['auxiliar', 'administrador'], grupo: 'operacion' },
  { ruta: '/stickers', etiqueta: 'Stickers GS1', icono: <IcDataMatrix />, roles: ['auxiliar', 'administrador'], grupo: 'operacion', proximamente: true },
  { ruta: '/inventario', etiqueta: 'Inventario', icono: <IcInventario />, roles: todos, grupo: 'inventario' },
  { ruta: '/historial', etiqueta: 'Historial', icono: <IcHistorial />, roles: todos, grupo: 'inventario' },
  { ruta: '/cuarentena', etiqueta: 'Cuarentena', icono: <IcCuarentena />, roles: ['regente', 'administrador'], grupo: 'inventario', contador: 'cuarentena' },
  { ruta: '/conteos', etiqueta: 'Conteos', icono: <ChecklistRounded />, roles: todos, grupo: 'inventario', enMas: true },
  { ruta: '/ajustes', etiqueta: 'Ajustes y conteo', icono: <IcAjustes />, roles: ['regente', 'administrador'], grupo: 'inventario', contador: 'faltantes' },
  { ruta: '/reportes', etiqueta: 'Reportes', icono: <BarChartOutlined />, roles: ['regente', 'administrador'], grupo: 'inventario', enMas: true },
  { ruta: '/control-especial', etiqueta: 'Control especial', icono: <IcLibro />, roles: ['regente', 'administrador'], grupo: 'normativa', enMas: true },
  { ruta: '/ambiente', etiqueta: 'Temperatura y humedad', icono: <IcTermometro />, roles: todos, grupo: 'normativa', enMas: true },
  { ruta: '/catalogo', etiqueta: 'Catálogo', icono: <IcCatalogo />, roles: ['regente', 'administrador'], grupo: 'administracion' },
  { ruta: '/usuarios', etiqueta: 'Usuarios y ajustes', icono: <IcUsuarios />, roles: ['administrador'], grupo: 'administracion' },
]

export function rutaInicial(rol: Rol) {
  return rol === 'auxiliar' ? '/modo' : '/inicio'
}

/** Secciones que van como botones en la barra inferior del celular (las demás quedan en «Más» y en Inicio). */
export function itemsBarra(permitidos: ItemNav[]): ItemNav[] {
  return permitidos.length > 5 ? permitidos.filter((i) => !i.proximamente && !i.enMas).slice(0, 4) : permitidos.slice(0, 5)
}
