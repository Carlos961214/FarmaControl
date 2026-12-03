import { hoyISO, sumarDias } from '../common/fechas';
import type { LoteRow } from '../common/types';

type LoteFefo = Pick<
  LoteRow,
  'codigo' | 'fecha_vencimiento' | 'cantidad' | 'estado' | 'retenido'
>;

/**
 * Lotes que se pueden vender de un producto, en orden FEFO: primero el que vence antes.
 *
 * Un lote es vendible si está disponible, no está retenido por un faltante, tiene cajas
 * y todavía no llega a su fecha de cuarentena (vence en más de `diasCuarentena` días).
 * La fecha se revisa aquí también, aunque el mantenimiento ya mueva esos lotes a
 * cuarentena, para que nunca se venda un lote que debió apartarse.
 * Con la misma fecha de vencimiento se ordena por código de lote, para que el orden
 * sea siempre el mismo.
 */
export function lotesVendiblesFefo<T extends LoteFefo>(
  lotes: readonly T[],
  diasCuarentena: number,
  hoy = hoyISO(),
): T[] {
  const limite = sumarDias(hoy, diasCuarentena);
  return lotes
    .filter(
      (l) =>
        l.estado === 'disponible' &&
        !l.retenido &&
        l.cantidad > 0 &&
        l.fecha_vencimiento > limite,
    )
    .sort(
      (a, b) =>
        a.fecha_vencimiento.localeCompare(b.fecha_vencimiento) ||
        a.codigo.localeCompare(b.codigo),
    );
}

/** Reparte `cantidad` cajas entre los lotes vendibles en orden FEFO. */
export function asignarFefo<T extends LoteFefo>(
  vendibles: readonly T[],
  cantidad: number,
): { lote: T; cantidad: number }[] | null {
  const asignaciones: { lote: T; cantidad: number }[] = [];
  let falta = cantidad;
  for (const lote of vendibles) {
    if (falta <= 0) break;
    const toma = Math.min(falta, lote.cantidad);
    asignaciones.push({ lote, cantidad: toma });
    falta -= toma;
  }
  return falta > 0 ? null : asignaciones;
}
