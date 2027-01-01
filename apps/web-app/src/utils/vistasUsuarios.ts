export type VistaUsuarios = 'equipo' | 'crear' | 'ajustes'

/** Las secciones de «Usuarios y ajustes». */
export const VISTAS_USUARIOS: { id: VistaUsuarios; nombre: string; detalle: string; icono: string }[] = [
  { id: 'equipo', nombre: 'Equipo', detalle: 'Activar o desactivar usuarios', icono: 'usr-equipo' },
  { id: 'crear', nombre: 'Crear usuario', detalle: 'Auxiliar o regente nuevo', icono: 'usr-crear' },
  { id: 'ajustes', nombre: 'Vencimientos y avisos', detalle: 'Días de aviso, cuarentena y stock mínimo', icono: 'usr-ajustes' },
]
