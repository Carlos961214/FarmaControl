import { iniciales } from '../utils/formato'

/** Foto de la persona; sin foto, sus iniciales. */
export function Avatar({ nombre, foto }: { nombre: string; foto?: string | null }) {
  return <span className="av" aria-hidden="true">{foto ? <img src={foto} alt="" /> : iniciales(nombre)}</span>
}
