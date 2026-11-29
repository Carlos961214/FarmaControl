// Fechas en hora local de Colombia; los vencimientos son fechas sin hora (YYYY-MM-DD).

const DIA = 86_400_000

export function hoyISO(): string {
  const d = new Date()
  return toISODate(d)
}

export function toISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dd}`
}

export function sumarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return toISODate(new Date(y, m - 1, d + dias))
}

export function diasEntre(desdeISO: string, hastaISO: string): number {
  const [y1, m1, d1] = desdeISO.split('-').map(Number)
  const [y2, m2, d2] = hastaISO.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DIA)
}

export function diasRestantes(vence: string): number {
  return diasEntre(hoyISO(), vence)
}

export function fecha(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export function fechaHora(iso: string): string {
  const d = new Date(iso)
  return `${fecha(toISODate(d))} · ${hora(iso)}`
}

export function hora(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function haceCuanto(iso: string): string {
  const d = new Date(iso)
  const dias = diasEntre(toISODate(d), hoyISO())
  if (dias === 0) return `Hoy · ${hora(iso)}`
  if (dias === 1) return `Ayer · ${hora(iso)}`
  return `Desde el ${fecha(toISODate(d)).slice(0, 5)}`
}

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export function cop(valor: number): string {
  return pesos.format(valor).replace(/\s/g, '')
}

export function fechaLarga(d = new Date()): string {
  const s = d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function iniciales(nombre: string): string {
  const p = nombre.split(' ').filter(Boolean)
  return ((p[0]?.[0] ?? '') + (p.length > 2 ? p[2][0] : (p[1]?.[0] ?? ''))).toUpperCase()
}

export function signo(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0'
}

/** Pone punto de miles a una cifra mientras se escribe: "1234567" → "1.234.567". */
export function miles(digitos: string): string {
  const limpio = digitos.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  return limpio.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
