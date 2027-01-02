import { ApiError } from './api-error';

/** Datos del carnet. Todos son opcionales. */
export const CAMPOS_FICHA = [
  'cedula',
  'nacimiento',
  'rh',
  'celular',
  'eps',
  'arl',
  'ingreso',
  'emergenciaNombre',
  'emergenciaCelular',
] as const;

export type Ficha = Partial<Record<(typeof CAMPOS_FICHA)[number], string>>;

const RH = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

const invalida = (que: string) =>
  new ApiError(422, 'FICHA_INVALIDA', `Revisa ${que}.`);

const esFecha = (t: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(t) &&
  !Number.isNaN(Date.parse(t)) &&
  new Date(t).toISOString().startsWith(t);

/** Deja solo los campos conocidos y con algo escrito; devuelve null si no queda ninguno. */
export function limpiarFicha(datos: unknown): Ficha | null {
  if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
    throw invalida('los datos del carnet');
  }
  const ficha: Ficha = {};
  for (const campo of CAMPOS_FICHA) {
    const valor = (datos as Record<string, unknown>)[campo];
    if (valor === undefined || valor === null) continue;
    if (typeof valor !== 'string' || valor.length > 80) {
      throw invalida('los datos del carnet');
    }
    const texto = valor.trim();
    if (texto) ficha[campo] = texto;
  }
  if (ficha.rh && !RH.includes(ficha.rh)) throw invalida('el tipo de sangre');
  if (ficha.nacimiento && !esFecha(ficha.nacimiento)) {
    throw invalida('la fecha de nacimiento');
  }
  if (ficha.ingreso && !esFecha(ficha.ingreso)) {
    throw invalida('la fecha de ingreso');
  }
  return Object.keys(ficha).length ? ficha : null;
}
