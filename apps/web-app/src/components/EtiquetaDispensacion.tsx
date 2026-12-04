import type { Producto } from '../api/types'

/** Fórmula médica o control especial: visible en el catálogo y al vender. */
export function EtiquetaDispensacion({ p }: { p: Pick<Producto, 'requiereFormula' | 'controlEspecial'> }) {
  if (p.controlEspecial) return <span className="t ba" title="Fórmula completa y libro oficial">Control especial</span>
  if (p.requiereFormula) return <span className="t in" title="Pedir la fórmula médica al vender">Fórmula médica</span>
  return null
}
