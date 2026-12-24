// Filtros aplicados, a la vista: cada uno es una pastilla que se quita con un toque.
import { IcCerrar } from './iconos'

export interface FiltroActivo { id: string; etiqueta: string; quitar: () => void }

export function FiltrosActivos({ filtros, limpiar }: { filtros: FiltroActivo[]; limpiar?: () => void }) {
  if (filtros.length === 0) return null
  return (
    <div className="fa-chips" role="group" aria-label="Filtros aplicados">
      {filtros.map((f) => (
        <button key={f.id} type="button" onClick={f.quitar} aria-label={`Quitar filtro ${f.etiqueta}`}>
          {f.etiqueta}<IcCerrar size={13} />
        </button>
      ))}
      {limpiar && filtros.length > 1 && <button type="button" className="fa-todo" onClick={limpiar}>Quitar todos</button>}
    </div>
  )
}
