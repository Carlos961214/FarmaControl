// Pila de avisos al estilo Sonner: cualquier parte de la app apila uno sin necesidad de contexto.
export interface AvisoPila {
  id: number
  texto: string
  tono: 'ok' | 'mal' | 'info'
  deshacer?: () => unknown
}

let avisos: AvisoPila[] = []
let ultimo = 0
const oyentes = new Set<() => void>()
const cambiar = (nuevos: AvisoPila[]) => { avisos = nuevos; oyentes.forEach((f) => f()) }

export function apilar(texto: string, { tono = 'ok', deshacer }: { tono?: AvisoPila['tono']; deshacer?: () => unknown } = {}) {
  cambiar([{ id: ++ultimo, texto, tono, deshacer }, ...avisos].slice(0, 6))
}
export const quitar = (id: number) => cambiar(avisos.filter((a) => a.id !== id))
export const leerPila = () => avisos
export function oirPila(f: () => void) {
  oyentes.add(f)
  return () => { oyentes.delete(f) }
}
