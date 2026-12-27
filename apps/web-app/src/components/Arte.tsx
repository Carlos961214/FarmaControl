import { ARTE, FICHAS } from './arte.datos'

/** Ilustración grande de una sección (pegada abajo a la derecha de su tarjeta). */
export function Arte({ de, className }: { de: keyof typeof ARTE; className?: string }) {
  return <svg className={className} viewBox="0 0 400 300" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ARTE[de] }} />
}

/** Dibujo pequeño de cada opción en la portada de una sección. */
export function Ficha({ de }: { de: string }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FICHAS[de] ?? '' }} />
}
