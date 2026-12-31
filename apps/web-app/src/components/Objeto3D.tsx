const objetos = import.meta.glob<string>('../assets/objetos/*.webp', { eager: true, import: 'default', query: '?url' })

/** Objeto 3D propio (sección u opción), con su sombra incluida. Solo se usa en el celular. */
export function Objeto3D({ de }: { de: string }) {
  return <img className="objeto3d" src={objetos[`../assets/objetos/${de}.webp`]} alt="" width={480} height={480} decoding="async" draggable={false} />
}
