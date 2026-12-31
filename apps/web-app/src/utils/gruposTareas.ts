import type { Grupo } from './useTareas'

/** Las secciones de «Tareas para hoy», en el orden en que se muestran. */
export const GRUPOS: { id: Grupo; nombre: string; icono: string }[] = [
  { id: 'cuarentena', nombre: 'Cuarentena', icono: 'op-cuarentena' },
  { id: 'vencido', nombre: 'Vencidos', icono: 'tarea-vencido' },
  { id: 'porvencer', nombre: 'Por vencer', icono: 'tarea-porvencer' },
  { id: 'agotado', nombre: 'Agotado', icono: 'tarea-agotado' },
  { id: 'poragotarse', nombre: 'Por agotarse', icono: 'tarea-poragotarse' },
  { id: 'temperatura', nombre: 'Temperatura', icono: 'op-ambiente' },
  { id: 'faltantes', nombre: 'Faltantes por contar', icono: 'op-conteos' },
  { id: 'otros', nombre: 'Otros avisos', icono: 'tareas' },
]
