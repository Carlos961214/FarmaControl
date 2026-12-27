// Lecturas sueltas del servidor con memoria, para abrir pantallas al instante.

interface Lectura { tiene: boolean; dato: unknown; en: number; pendiente?: Promise<unknown> }

export const lecturas = new Map<string, Lectura>()

/** Muestra al instante lo último que se leyó y avisa de nuevo solo si el servidor trae algo distinto. */
export function conCache<T>(clave: string, pedir: () => Promise<T>, alDato: (d: T) => void): Promise<void> {
  const previo = lecturas.get(clave)
  if (previo?.tiene) alDato(previo.dato as T)
  return pedir().then((d) => {
    const antes = lecturas.get(clave)
    lecturas.set(clave, { tiene: true, dato: d, en: Date.now() })
    if (!antes?.tiene || JSON.stringify(antes.dato) !== JSON.stringify(d)) alDato(d)
  })
}

/** Tras guardar una lectura o editar una zona, las copias guardadas dejan de valer. */
export function invalidarAmbiente() {
  for (const k of [...lecturas.keys()]) if (k.startsWith('amb:') || k.startsWith('zonas:')) lecturas.delete(k)
}

/** Evita repetir una lectura reciente (y las que se piden a la vez comparten una sola llamada). */
export function conTTL<T>(clave: string, ttlMs: number, pedir: () => Promise<T>): Promise<T> {
  const g = lecturas.get(clave)
  if (g?.pendiente) return g.pendiente as Promise<T>
  if (g?.tiene && Date.now() - g.en < ttlMs) return Promise.resolve(g.dato as T)
  const p = pedir().then(
    (d) => { lecturas.set(clave, { tiene: true, dato: d, en: Date.now() }); return d },
    (e: unknown) => { const a = lecturas.get(clave); if (a) delete a.pendiente; throw e },
  )
  lecturas.set(clave, { tiene: g?.tiene ?? false, dato: g?.dato, en: g?.en ?? 0, pendiente: p })
  return p
}
