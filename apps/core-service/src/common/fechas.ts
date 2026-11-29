// Fechas sin hora (YYYY-MM-DD) en la zona local del servidor, igual que la web-app.
const DIA = 86_400_000;

export function toISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

export function hoyISO(): string {
  return toISODate(new Date());
}

export function sumarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return toISODate(new Date(y, m - 1, d + dias));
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
  return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}
