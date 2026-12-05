// Jornadas de toma de temperatura. Una droguería normal toma mañana y tarde; la que atiende
// las 24 horas toma además la de la noche.
export type Jornada = 'manana' | 'tarde' | 'noche'

export const JORNADAS_NORMAL: Jornada[] = ['manana', 'tarde']
export const JORNADAS_24H: Jornada[] = ['manana', 'tarde', 'noche']

export const jornadasDe = (opera24h: boolean): Jornada[] => (opera24h ? JORNADAS_24H : JORNADAS_NORMAL)

/** Mañana antes del mediodía; con 24 h: tarde de 12:00 a 19:59 y noche de 20:00 a 04:59. */
export function jornadaDe(iso: string, opera24h: boolean): Jornada {
  const h = new Date(iso).getHours()
  if (!opera24h) return h < 12 ? 'manana' : 'tarde'
  if (h >= 5 && h < 12) return 'manana'
  if (h >= 12 && h < 20) return 'tarde'
  return 'noche'
}

/** Hora desde la que ya corresponde registrar cada jornada (24 h). */
export const horaInicio: Record<Jornada, number> = { manana: 5, tarde: 12, noche: 20 }

export const etiquetaJornada: Record<Jornada, string> = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' }
