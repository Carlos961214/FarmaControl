// Pantallas largas del celular partidas en secciones: primero un menú de botones y cada botón abre solo su parte.
// La sección abierta vive en la dirección (?s=equipo), así «atrás» del teléfono vuelve al menú.
import { type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { IcChevronDerecha, IcChevronIzquierda } from './iconos'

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

export interface ItemHub { id: string; titulo: string; detalle?: ReactNode; icono: ReactNode; aviso?: ReactNode }

/** Menú de botones grandes: cada uno abre una sección. */
export function MenuSecciones({ items, onElegir }: { items: ItemHub[]; onElegir: (id: string) => void }) {
  return (
    <div className="hub-lista">
      {items.map((it) => (
        <button key={it.id} type="button" className="hub-item" onClick={() => onElegir(it.id)}>
          <span className="hub-ic">{it.icono}</span>
          <span className="hub-tx"><b>{it.titulo}</b>{it.detalle && <small>{it.detalle}</small>}</span>
          {it.aviso}
          <IcChevronDerecha size={18} />
        </button>
      ))}
    </div>
  )
}

/** Encabezado de una sección abierta, con «volver al menú». */
export function CabeceraSeccion({ titulo, detalle, volver, children }: { titulo: string; detalle?: ReactNode; volver: () => void; children?: ReactNode }) {
  return (
    <div className="hub-cab">
      <button type="button" className="hub-volver" aria-label="Volver" onClick={volver}><IcChevronIzquierda size={20} /></button>
      <div><h1>{titulo}</h1>{detalle && <p>{detalle}</p>}</div>
      {children}
    </div>
  )
}
