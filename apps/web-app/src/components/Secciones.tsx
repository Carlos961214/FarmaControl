// Pantallas partidas en secciones: cada opción abre solo su parte.
// La sección abierta vive en la dirección (?s=equipo), así «atrás» del teléfono vuelve al menú.
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

export function useSeccion() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const loc = useLocation()
  const actual = params.get('s')
  const hacia = (id: string | null, reemplazar: boolean) => nav({ pathname: loc.pathname, search: id ? `?s=${id}` : '' }, { replace: reemplazar, state: { hub: true } })
  return {
    actual,
    abrir: (id: string, opciones?: { reemplazar?: boolean }) => hacia(id, !!opciones?.reemplazar),
    // Si se llegó desde el menú, «volver» retrocede una entrada; si se abrió el enlace directo, reemplaza por el menú
    volver: () => ((loc.state as { hub?: boolean } | null)?.hub ? nav(-1) : hacia(null, true)),
  }
}
