import { Navigate } from 'react-router-dom'
import { ListaTareas } from '../components/ListaTareas'
import { useMovil } from '../utils/useMovil'
import { useTareas } from '../utils/useTareas'

/** Sección del celular con lo que falta por hacer hoy. En el computador eso va en Inicio. */
export default function Tareas() {
  const movil = useMovil()
  const tareas = useTareas()
  if (!movil) return <Navigate to="/inicio" replace />
  return (
    <div className="inicio tareas-hoy">
      <section className="pn">
        <ListaTareas tareas={tareas} />
      </section>
    </div>
  )
}
