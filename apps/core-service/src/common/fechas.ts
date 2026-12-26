// Fechas sin hora (YYYY-MM-DD) en la hora de Colombia (UTC−5, sin horario de verano),
// sin importar la zona del servidor (Vercel corre en UTC: a las 7 p. m. de Bogotá ya
// sería «mañana»).
const DIA = 86_400_000;
const DESFASE_COLOMBIA_MS = -5 * 60 * 60 * 1000;
export const ZONA_COLOMBIA = '-05:00';

function formatoUTC(d: Date): string {
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}-${dd}`;
}

/** Día calendario en Colombia de un instante. */
export function toISODate(d: Date): string {
  return formatoUTC(new Date(d.getTime() + DESFASE_COLOMBIA_MS));
}

export function hoyISO(): string {
  return toISODate(new Date());
}

/** Hora (0-23) en Colombia de un instante. */
export function horaColombia(d: Date = new Date()): number {
  return new Date(d.getTime() + DESFASE_COLOMBIA_MS).getUTCHours();
}

/** ¿Es un día que existe? (rechaza 2026-02-31 y textos sueltos). */
export function esFecha(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  return formatoUTC(new Date(Date.UTC(y, m - 1, d))) === iso;
}

export function sumarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return formatoUTC(new Date(Date.UTC(y, m - 1, d + dias)));
}

/** Instante en que empieza un día en Colombia, para filtrar `timestamptz`. */
export function inicioDia(iso: string): string {
  return `${iso}T00:00:00${ZONA_COLOMBIA}`;
}

export function diasEntre(desdeISO: string, hastaISO: string): number {
  const [y1, m1, d1] = desdeISO.split('-').map(Number);
  const [y2, m2, d2] = hastaISO.split('-').map(Number);
  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DIA,
  );
}

export function diasRestantes(vence: string): number {
  return diasEntre(hoyISO(), vence);
}

/** Fecha ISO completa de un `timestamptz` que devuelve Hasura. */
export function isoCompleto(valor: string | Date): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}
