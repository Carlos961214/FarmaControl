// Búsqueda de productos tolerante: ignora tildes y mayúsculas, perdona errores de tipeo
// («amoxidal» → «Amoxidal 500», «ibuprofeno» mal escrito) y pone primero lo que más se usa.

export const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Distancia de edición (con transposición) entre dos palabras cortas. */
export function distancia(a: string, b: string): number {
  if (a === b) return 0
  const n = a.length
  const m = b.length
  if (!n || !m) return Math.max(n, m)
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)])
  for (let j = 1; j <= m; j++) d[0][j] = j
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[n][m]
}

/** Qué tan bien coincide una palabra buscada con una palabra del producto (0 = no coincide). */
export function puntajePalabra(consulta: string, palabra: string): number {
  if (palabra === consulta) return 100
  if (palabra.startsWith(consulta)) return 80
  if (consulta.length >= 3 && palabra.includes(consulta)) return 55
  // Errores de tipeo: solo en palabras de 4 letras o más para no inventar coincidencias
  if (consulta.length >= 4) {
    const tolerancia = consulta.length <= 5 ? 1 : 2
    const cabeza = palabra.slice(0, consulta.length)
    const dist = Math.min(distancia(consulta, palabra), distancia(consulta, cabeza))
    if (dist <= tolerancia) return 40 - dist * 5
  }
  return 0
}

const palabras = (t: string) => normalizar(t).split(/[^a-z0-9]+/).filter(Boolean)

export interface Buscable {
  id: string
  textos: string[]
  codigos: string[]
}

/** Lo que se calcula una sola vez por producto: así cada letra escrita no vuelve a normalizar todo el catálogo. */
export interface BuscablePreparado {
  id: string
  /** Palabras de todos los textos, ya normalizadas. */
  candidatas: string[]
  /** Cada texto completo, normalizado (para la frase seguida). */
  textosNorm: string[]
  codigosNorm: string[]
}

export function preparar(item: Buscable): BuscablePreparado {
  return {
    id: item.id,
    candidatas: item.textos.flatMap(palabras),
    textosNorm: item.textos.map(normalizar),
    codigosNorm: item.codigos.map(normalizar),
  }
}

/** Puntaje de un producto para la consulta; 0 si alguna palabra buscada no aparece. */
export function puntaje(consulta: string, item: Buscable | BuscablePreparado): number {
  const listo = 'candidatas' in item ? item : preparar(item)
  return puntajePreparado(palabras(consulta), normalizar(consulta), listo)
}

/** Igual que `puntaje`, con la consulta ya separada en palabras: se calcula una vez para todo el catálogo. */
export function puntajePreparado(q: string[], bruto: string, item: BuscablePreparado): number {
  if (!q.length) return 1
  let total = 0
  for (const palabra of q) {
    let mejor = 0
    for (const c of item.candidatas) mejor = Math.max(mejor, puntajePalabra(palabra, c))
    for (const c of item.codigosNorm) {
      if (c === palabra) mejor = Math.max(mejor, 100)
      else if (c.includes(palabra) && palabra.length >= 3) mejor = Math.max(mejor, 70)
    }
    if (!mejor) return 0
    total += mejor
  }
  // La frase completa seguida (p. ej. «amoxidal 500») vale más que palabras sueltas
  if (q.length > 1 && item.textosNorm.some((t) => t.includes(bruto))) total += 40
  return total / q.length
}

export const palabrasDe = palabras

// ── Lo que más se usa sube en la lista ──
const CLAVE = 'farmacontrol.uso'
type Uso = Record<string, number>

function leerUso(): Uso {
  try { return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Uso } catch { return {} }
}

export function recordarUso(productoId: string) {
  try {
    const u = leerUso()
    u[productoId] = Math.min(30, (u[productoId] ?? 0) + 1)
    // Solo se guardan los 60 más usados
    const claves = Object.keys(u)
    if (claves.length > 60) claves.sort((a, b) => u[a] - u[b]).slice(0, claves.length - 60).forEach((k) => delete u[k])
    localStorage.setItem(CLAVE, JSON.stringify(u))
  } catch { /* sin almacenamiento */ }
}

export const usoDe = (productoId: string) => leerUso()[productoId] ?? 0

/** El uso se lee del teléfono una sola vez por búsqueda, no una vez por producto. */
export const leerUsos = leerUso
