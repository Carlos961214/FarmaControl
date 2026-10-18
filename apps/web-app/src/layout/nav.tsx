import type { ReactNode } from 'react'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import PointOfSaleOutlined from '@mui/icons-material/PointOfSaleOutlined'
import MoveToInboxOutlined from '@mui/icons-material/MoveToInboxOutlined'
import QrCode2Outlined from '@mui/icons-material/QrCode2Outlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import HistoryOutlined from '@mui/icons-material/HistoryOutlined'
import ReportGmailerrorredOutlined from '@mui/icons-material/ReportGmailerrorredOutlined'
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined'
import MedicationOutlined from '@mui/icons-material/MedicationOutlined'
import ManageAccountsOutlined from '@mui/icons-material/ManageAccountsOutlined'
import type { Rol } from '../api/types'

export interface ItemNav {
  ruta: string
  etiqueta: string
  icono: ReactNode
  roles: Rol[]
  seccion: string
  proximamente?: boolean
  contador?: 'cuarentena' | 'faltantes'
}

const todos: Rol[] = ['auxiliar', 'regente', 'administrador']

export const itemsNav: ItemNav[] = [
  { ruta: '/inicio', etiqueta: 'Inicio', icono: <HomeOutlined fontSize="small" />, roles: todos, seccion: 'Inicio' },
  { ruta: '/vender', etiqueta: 'Vender', icono: <PointOfSaleOutlined fontSize="small" />, roles: ['auxiliar', 'administrador'], seccion: 'Operación' },
  { ruta: '/entrada', etiqueta: 'Registrar entrada', icono: <MoveToInboxOutlined fontSize="small" />, roles: ['auxiliar', 'administrador'], seccion: 'Operación' },
  { ruta: '/stickers', etiqueta: 'Stickers GS1', icono: <QrCode2Outlined fontSize="small" />, roles: ['auxiliar', 'administrador'], seccion: 'Operación', proximamente: true },
  { ruta: '/inventario', etiqueta: 'Inventario', icono: <Inventory2Outlined fontSize="small" />, roles: todos, seccion: 'Consulta' },
  { ruta: '/historial', etiqueta: 'Historial', icono: <HistoryOutlined fontSize="small" />, roles: todos, seccion: 'Consulta' },
  { ruta: '/cuarentena', etiqueta: 'Cuarentena', icono: <ReportGmailerrorredOutlined fontSize="small" />, roles: ['regente', 'administrador'], seccion: 'Regente', contador: 'cuarentena' },
  { ruta: '/ajustes', etiqueta: 'Ajustes y conteo', icono: <FactCheckOutlined fontSize="small" />, roles: ['regente', 'administrador'], seccion: 'Regente', contador: 'faltantes' },
  { ruta: '/catalogo', etiqueta: 'Catálogo', icono: <MedicationOutlined fontSize="small" />, roles: ['regente', 'administrador'], seccion: 'Regente' },
  { ruta: '/usuarios', etiqueta: 'Usuarios y ajustes', icono: <ManageAccountsOutlined fontSize="small" />, roles: ['administrador'], seccion: 'Administrador' },
]

export function rutaInicial(rol: Rol) {
  return rol === 'auxiliar' ? '/modo' : '/inicio'
}
