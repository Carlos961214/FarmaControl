import administracion from '../assets/objetos/administracion.webp'
import inventario from '../assets/objetos/inventario.webp'
import normativa from '../assets/objetos/normativa.webp'
import recibir from '../assets/objetos/recibir.webp'
import vender from '../assets/objetos/vender.webp'

const objetos: Record<string, string> = { vender, recibir, inventario, normativa, administracion }

/** Objeto 3D propio de cada sección, con su sombra incluida. Solo se usa en el celular. */
export function Objeto3D({ de }: { de: string }) {
  return <img className="objeto3d" src={objetos[de]} alt="" width={480} height={480} decoding="async" draggable={false} />
}
