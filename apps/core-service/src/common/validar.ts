import { HttpStatus } from '@nestjs/common';
import { ApiError } from './api-error';
import { esFecha } from './fechas';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const vacio = (v: unknown) => v === undefined || v === null || v === '';

/** Un identificador que llega del teléfono: si viene, debe tener forma de UUID. */
export function exigirId(valor: unknown): void {
  if (vacio(valor) || (typeof valor === 'string' && UUID.test(valor))) return;
  throw new ApiError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'DATO_INVALIDO',
    'El elemento elegido no es válido. Actualiza la pantalla e intenta de nuevo.',
  );
}

/** Una fecha de filtro: si viene, debe ser un día real (YYYY-MM-DD). */
export function exigirFecha(valor: unknown): void {
  if (
    vacio(valor) ||
    (typeof valor === 'string' && esFecha(valor.slice(0, 10)))
  )
    return;
  throw new ApiError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'FECHA_INVALIDA',
    'Revisa la fecha.',
  );
}
