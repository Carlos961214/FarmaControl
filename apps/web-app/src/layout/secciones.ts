import { itemsNav } from './nav'
import type { Rol } from '../api/types'
import type { ARTE } from '../components/arte.datos'

export type SeccionId = keyof typeof ARTE

export interface Opcion {
  /** A dónde lleva. */
  a: string
  etiqueta: string
  /** Nombre corto en el menú lateral. */
  corta?: string
  detalle: string
  /** Ilustración pequeña de la portada. */
  ficha: string
  /** Objeto 3D del celular, si no se llama como la ilustración. */
  objeto?: string
}

export interface Seccion {
  id: SeccionId
  etiqueta: string
  detalle: string
  /** Color propio de la sección y su fondo suave. */
  color: string
  suave: string
  /** Pantalla a la que va el menú: la portada de la sección, o directo cuando solo tiene una. */
  a: string
  opciones: Opcion[]
}

const BASE: Seccion[] = [
  { id: 'vender', etiqueta: 'Vender', detalle: 'Escanear y cobrar', color: '#1F5F67', suave: '#E4F0F1', a: '/vender', opciones: [] },
  {
    id: 'recibir', etiqueta: 'Recibir', detalle: 'Entradas de mercancía', color: '#7F5A1E', suave: '#F7EFE0', a: '/seccion/recibir',
    opciones: [
      { a: '/entrada', etiqueta: 'Un producto', detalle: 'Escanea la caja, lee el lote y registra', ficha: 'Entrada' },
      { a: '/entrada?caja=1', etiqueta: 'Caja con varios productos', corta: 'Caja con varios', detalle: 'Agrégalos todos y ciérrala al final', ficha: 'Caja' },
      { a: '/stickers', etiqueta: 'Stickers GS1', detalle: 'Un código por lote para cada caja', ficha: 'Stickers' },
    ],
  },
  {
    id: 'inventario', etiqueta: 'Inventario', detalle: 'Existencias y conteos', color: '#2B5474', suave: '#E4EDF4', a: '/seccion/inventario',
    opciones: [
      { a: '/inventario', etiqueta: 'Existencias', detalle: 'Por lote, con fotos y vencimiento', ficha: 'Existencias' },
      { a: '/ubicaciones', etiqueta: 'Ubicaciones', detalle: 'En qué estante está cada producto', ficha: 'Ubicaciones', objeto: 'tienda' },
      { a: '/conteos', etiqueta: 'Conteos', detalle: 'Metas, misiones y diferencias', ficha: 'Conteos' },
      { a: '/cuarentena', etiqueta: 'Cuarentena', detalle: 'Lotes separados y devoluciones', ficha: 'Cuarentena' },
      { a: '/historial', etiqueta: 'Historial', detalle: 'Todo lo que entró y salió', ficha: 'Historial' },
      { a: '/reportes', etiqueta: 'Reportes', detalle: 'Ventas, vencimientos y descargas', ficha: 'Reportes' },
    ],
  },
  {
    id: 'normativa', etiqueta: 'Normativa', detalle: 'Temperatura y control', color: '#4F477C', suave: '#ECEAF6', a: '/seccion/normativa',
    opciones: [
      { a: '/ambiente', etiqueta: 'Temperatura y humedad', detalle: 'Lecturas, planilla mensual y zonas', ficha: 'Ambiente' },
      { a: '/control-especial', etiqueta: 'Control especial', detalle: 'Libro oficial e informe mensual', ficha: 'Control' },
    ],
  },
  {
    id: 'administracion', etiqueta: 'Administración', detalle: 'Catálogo y equipo', color: '#365F4C', suave: '#E3F0E9', a: '/seccion/administracion',
    opciones: [
      { a: '/catalogo', etiqueta: 'Catálogo', detalle: 'Precios, fotos, INVIMA y venta', ficha: 'Catalogo' },
      { a: '/usuarios', etiqueta: 'Usuarios y ajustes', detalle: 'Equipo, vencimientos y avisos', ficha: 'Usuarios' },
    ],
  },
]

const ruta = (a: string) => a.split('?')[0]
const permite = (a: string, rol: Rol) => itemsNav.some((i) => i.ruta === ruta(a) && i.roles.includes(rol))

/** Las secciones que ese rol puede abrir, solo con sus opciones permitidas. */
export function seccionesDe(rol: Rol): Seccion[] {
  return BASE.map((s) => ({ ...s, opciones: s.opciones.filter((o) => permite(o.a, rol)) }))
    .filter((s) => (s.id === 'vender' ? permite(s.a, rol) : s.opciones.length > 0))
}

/** La sección a la que pertenece la pantalla actual. */
export function seccionDe(pathname: string): SeccionId | undefined {
  return BASE.find((s) => pathname === s.a || s.opciones.some((o) => pathname.startsWith(ruta(o.a))))?.id
}
