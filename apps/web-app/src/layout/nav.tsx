import type { ReactNode } from 'react'
import {
  IcCaja, IcCatalogo, IcCuarentena, IcDataMatrix, IcEscanear, IcHistorial, IcInicio, IcInventario, IcLibro, IcTermometro, IcUsuarios,
} from '../components/iconos'
import BarChartOutlined from '@mui/icons-material/BarChartOutlined'
import PlaceOutlined from '@mui/icons-material/PlaceOutlined'
import ChecklistRounded from '@mui/icons-material/ChecklistRounded'
import type { Rol } from '../api/types'


export interface ItemNav {
  ruta: string
  etiqueta: string
  icono: ReactNode
  roles: Rol[]
  proximamente?: boolean
  /** En el celular va en «Más», no en la barra inferior. */
  enMas?: boolean
  contador?: 'cuarentena' | 'faltantes'
}

const todos: Rol[] = ['auxiliar', 'regente', 'administrador']

export const itemsNav: ItemNav[] = [
  { ruta: '/inicio', etiqueta: 'Inicio', icono: <IcInicio />, roles: todos },
  { ruta: '/vender', etiqueta: 'Vender', icono: <IcEscanear />, roles: ['auxiliar', 'administrador'] },
  { ruta: '/entrada', etiqueta: 'Registrar entrada', icono: <IcCaja />, roles: ['auxiliar', 'administrador'] },
  { ruta: '/stickers', etiqueta: 'Stickers GS1', icono: <IcDataMatrix />, roles: ['auxiliar', 'administrador'], proximamente: true },
  { ruta: '/inventario', etiqueta: 'Inventario', icono: <IcInventario />, roles: todos },
  { ruta: '/ubicaciones', etiqueta: 'Ubicaciones', icono: <PlaceOutlined />, roles: todos, enMas: true },
  { ruta: '/historial', etiqueta: 'Historial', icono: <IcHistorial />, roles: todos },
  { ruta: '/cuarentena', etiqueta: 'Cuarentena', icono: <IcCuarentena />, roles: ['regente', 'administrador'], contador: 'cuarentena' },
  { ruta: '/conteos', etiqueta: 'Conteos', icono: <ChecklistRounded />, roles: todos, contador: 'faltantes', enMas: true },
  { ruta: '/reportes', etiqueta: 'Reportes', icono: <BarChartOutlined />, roles: ['regente', 'administrador'], enMas: true },
  { ruta: '/control-especial', etiqueta: 'Control especial', icono: <IcLibro />, roles: ['regente', 'administrador'], enMas: true },
  { ruta: '/ambiente', etiqueta: 'Temperatura y humedad', icono: <IcTermometro />, roles: todos, enMas: true },
  { ruta: '/catalogo', etiqueta: 'Catálogo', icono: <IcCatalogo />, roles: ['regente', 'administrador'] },
  { ruta: '/usuarios', etiqueta: 'Usuarios y ajustes', icono: <IcUsuarios />, roles: ['administrador'] },
]

export function rutaInicial(rol: Rol) {
  return rol === 'auxiliar' ? '/modo' : '/inicio'
}
