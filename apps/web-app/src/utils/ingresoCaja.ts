// Ingreso de una caja con varios productos: la lista se arma en el teléfono y se registra al final.

export interface LineaIngreso {
  /** Identificador del envío: si se reintenta, el servidor no la registra dos veces. */
  id: string
  productoId: string
  lote: string
  /** AAAA-MM-DD */
  vence: string
  cajas: number
  error?: string
}

export interface BorradorIngreso {
  documento: string
  lineas: LineaIngreso[]
}

/** Las cajas que solo traen mes y año vencen el último día de ese mes. */
export function finDeMes(mes: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes)
  if (!m) return ''
  return `${mes}-${new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()}`
}

/** Mismo lote del mismo producto con otra fecha dentro de la lista: es un error de digitación. */
export function fechaEnLista(lineas: LineaIngreso[], productoId: string, lote: string, sinId?: string): string | undefined {
  return lineas.find((l) => l.id !== sinId && l.productoId === productoId && l.lote === lote)?.vence
}

/** Agrega o corrige una línea; el mismo producto, lote y fecha se suman en una sola. */
export function ponerLinea(lineas: LineaIngreso[], nueva: LineaIngreso, reemplaza?: string): LineaIngreso[] {
  const igual = lineas.find((l) => l.id !== reemplaza && l.productoId === nueva.productoId && l.lote === nueva.lote && l.vence === nueva.vence)
  if (igual) {
    return lineas
      .filter((l) => l.id !== reemplaza)
      .map((l) => (l === igual ? { ...nueva, cajas: l.cajas + nueva.cajas } : l))
  }
  return reemplaza ? lineas.map((l) => (l.id === reemplaza ? nueva : l)) : [...lineas, nueva]
}

const clave = (usuarioId: string) => `fc-ingreso-caja:${usuarioId}`

export function leerBorrador(usuarioId: string): BorradorIngreso {
  try {
    const b = JSON.parse(localStorage.getItem(clave(usuarioId)) ?? 'null') as BorradorIngreso | null
    if (b && Array.isArray(b.lineas)) return { documento: b.documento ?? '', lineas: b.lineas }
  } catch {
    // Borrador dañado o almacenamiento bloqueado: se empieza de cero
  }
  return { documento: '', lineas: [] }
}

export function guardarBorrador(usuarioId: string, b: BorradorIngreso): void {
  try {
    if (b.lineas.length === 0 && !b.documento) localStorage.removeItem(clave(usuarioId))
    else localStorage.setItem(clave(usuarioId), JSON.stringify(b))
  } catch {
    // Sin almacenamiento la lista sigue en memoria
  }
}
