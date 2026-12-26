/** Lo que dura la animación de cierre (ver .rc-vista.saliendo). */
export const SALIDA = 240

/** Desde dónde sale la ventana: la distancia entre la miniatura y el centro de la pantalla. */
export interface Origen { x: number; y: number }

export function origenDe(el: HTMLElement): Origen {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2 - window.innerWidth / 2, y: r.top + r.height / 2 - window.innerHeight / 2 }
}
