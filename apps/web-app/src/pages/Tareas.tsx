import { Link, Navigate, useParams } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import { ListaTareas } from '../components/ListaTareas'
import { Objeto3D } from '../components/Objeto3D'
import { IcChevronDerecha } from '../components/iconos'
import { GRUPOS } from '../utils/gruposTareas'
import { useMovil } from '../utils/useMovil'
import { useTareas } from '../utils/useTareas'

/** Lo que está pendiente, por secciones (celular). En el computador va en Inicio. */
export default function Tareas() {
  const { grupo } = useParams()
  const movil = useMovil()
  const usuario = useUsuario()
  const tareas = useTareas()
  if (!movil) return <Navigate to="/inicio" replace />

  if (grupo) {
    if (!GRUPOS.some((g) => g.id === grupo)) return <Navigate to="/tareas" replace />
    return (
      <div className="inicio tareas-hoy">
        <section className="pn"><ListaTareas tareas={tareas.filter((t) => t.grupo === grupo)} /></section>
      </div>
    )
  }

  // Los faltantes los cuenta quien no es auxiliar; «otros» solo aparece si hay algo
  const grupos = GRUPOS.filter((g) => !(g.id === 'faltantes' && usuario.rol === 'auxiliar'))
    .map((g) => ({ ...g, cuantas: tareas.filter((t) => t.grupo === g.id).length }))
    .filter((g) => g.id !== 'otros' || g.cuantas > 0)

  return (
    <nav className="inicio tareas-hoy" aria-label="Secciones de tareas">
      {grupos.map((g) => g.cuantas === 0 ? (
        <div key={g.id} className="grupo grupo-cab al-dia">
          <Objeto3D de={g.icono} />
          <div><strong>{g.nombre}</strong><span>Al día</span></div>
        </div>
      ) : (
        <Link key={g.id} to={`/tareas/${g.id}`} className="grupo grupo-cab">
          <Objeto3D de={g.icono} />
          <div><strong>{g.nombre}</strong><span>{g.cuantas} {g.cuantas === 1 ? 'pendiente' : 'pendientes'}</span></div>
          <b className="cuenta">{g.cuantas}</b>
          <IcChevronDerecha size={18} />
        </Link>
      ))}
    </nav>
  )
}
