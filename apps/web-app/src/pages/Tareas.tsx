import { Navigate } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import { ListaTareas } from '../components/ListaTareas'
import { Objeto3D } from '../components/Objeto3D'
import { IcChevronDerecha } from '../components/iconos'
import { useMovil } from '../utils/useMovil'
import { useTareas, type Grupo } from '../utils/useTareas'

const GRUPOS: { id: Grupo; nombre: string; icono: string }[] = [
  { id: 'cuarentena', nombre: 'Cuarentena', icono: 'op-cuarentena' },
  { id: 'vencido', nombre: 'Vencidos', icono: 'tarea-vencido' },
  { id: 'porvencer', nombre: 'Por vencer', icono: 'tarea-porvencer' },
  { id: 'agotado', nombre: 'Agotado', icono: 'tarea-agotado' },
  { id: 'poragotarse', nombre: 'Por agotarse', icono: 'tarea-poragotarse' },
  { id: 'temperatura', nombre: 'Temperatura', icono: 'op-ambiente' },
  { id: 'faltantes', nombre: 'Faltantes por contar', icono: 'op-conteos' },
  { id: 'otros', nombre: 'Otros avisos', icono: 'tareas' },
]

/** Sección del celular con lo que está pendiente, por grupos. En el computador va en Inicio. */
export default function Tareas() {
  const movil = useMovil()
  const usuario = useUsuario()
  const tareas = useTareas()
  if (!movil) return <Navigate to="/inicio" replace />
  // Los faltantes los cuenta quien no es auxiliar; «otros» solo aparece si hay algo
  const grupos = GRUPOS.filter((g) => !(g.id === 'faltantes' && usuario.rol === 'auxiliar'))
    .map((g) => ({ ...g, lista: tareas.filter((t) => t.grupo === g.id) }))
    .filter((g) => g.id !== 'otros' || g.lista.length > 0)

  return (
    <div className="inicio tareas-hoy">
      {grupos.map((g) => g.lista.length === 0 ? (
        <div key={g.id} className="grupo al-dia">
          <div className="grupo-cab">
            <Objeto3D de={g.icono} />
            <div><strong>{g.nombre}</strong><span>Al día</span></div>
          </div>
        </div>
      ) : (
        <details key={g.id} className="grupo">
          <summary className="grupo-cab">
            <Objeto3D de={g.icono} />
            <div><strong>{g.nombre}</strong><span>{g.lista.length} {g.lista.length === 1 ? 'pendiente' : 'pendientes'}</span></div>
            <b className="cuenta">{g.lista.length}</b>
            <IcChevronDerecha size={18} />
          </summary>
          <section className="pn"><ListaTareas tareas={g.lista} /></section>
        </details>
      ))}
    </div>
  )
}
