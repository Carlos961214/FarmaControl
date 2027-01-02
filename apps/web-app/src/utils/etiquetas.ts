// Etiquetas de los entrepaños: su código, cómo se llaman y el PDF para imprimir.
import type { Estante } from '../api/types'

/** Estante «A» → entrepaños 1, 2, 3; estante «1» → entrepaños A, B, C. Siempre de arriba hacia abajo. */
export function entrepano(estante: Pick<Estante, 'nombre'>, nivel: number) {
  const base = estante.nombre.replace(/^\s*estante\s*/i, '').trim() || estante.nombre.trim()
  const conNumeros = /^[a-zñ]{1,2}$/i.test(base)
  const parte = conNumeros ? String(nivel) : String.fromCharCode(64 + nivel)
  return { parte, corto: conNumeros ? `${base.toUpperCase()}${parte}` : `${base}-${parte}` }
}

const clave = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase()

/** Lo que lleva el código de barras: corto para que se lea bien en una etiqueta pequeña. */
export const codigoEntrepano = (estanteId: string, nivel: number) => `EN-${clave(estanteId)}-${nivel}`

export const esCodigoEntrepano = (codigo: string) => /^EN-[0-9A-F]{8}-\d$/.test(codigo)

export function leerEntrepano(codigo: string, estantes: Estante[]) {
  if (!esCodigoEntrepano(codigo)) return null
  const [, id, n] = codigo.split('-')
  const estante = estantes.find((e) => clave(e.id) === id)
  const nivel = Number(n)
  return estante && nivel >= 1 && nivel <= estante.niveles ? { estante, nivel } : null
}

/** Hoja tamaño carta, dos etiquetas por fila, con líneas para recortar. */
export async function pdfEtiquetas(estantes: Estante[]): Promise<File> {
  const [{ jsPDF }, { default: JsBarcode }] = await Promise.all([import('jspdf'), import('jsbarcode')])
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = 95
  const alto = 50
  const x0 = (doc.internal.pageSize.getWidth() - ancho * 2) / 2
  const y0 = (doc.internal.pageSize.getHeight() - alto * 5) / 2
  const todas = estantes.flatMap((e) => Array.from({ length: e.niveles }, (_, i) => ({ e, nivel: i + 1 })))

  todas.forEach(({ e, nivel }, i) => {
    if (i && i % 10 === 0) doc.addPage()
    const x = x0 + (i % 2) * ancho
    const y = y0 + Math.floor((i % 10) / 2) * alto
    const nombre = entrepano(e, nivel)
    doc.setDrawColor(190).setLineDashPattern([1.5, 1.5], 0).rect(x, y, ancho, alto)
    doc.setFont('helvetica', 'bold').setTextColor(0).setFontSize(nombre.corto.length > 9 ? 20 : 34)
    doc.text(nombre.corto, x + ancho / 2, y + 15, { align: 'center', maxWidth: ancho - 8 })
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90)
    doc.text(`${e.nombre} · Entrepaño ${nombre.parte}`, x + ancho / 2, y + 22, { align: 'center', maxWidth: ancho - 8 })

    const destino: { encodings?: { data: string }[] } = {}
    JsBarcode(destino, codigoEntrepano(e.id, nivel), { format: 'CODE128' })
    const barras = destino.encodings!.map((b) => b.data).join('')
    const paso = Math.min(0.5, (ancho - 16) / barras.length)
    const inicio = x + (ancho - paso * barras.length) / 2
    doc.setFillColor(0, 0, 0)
    // Las barras seguidas van como una sola para que no queden rayas blancas al imprimir
    for (const m of barras.matchAll(/1+/g)) doc.rect(inicio + m.index * paso, y + 27, m[0].length * paso, 17, 'F')
  })

  return new File([doc.output('blob')], 'etiquetas-entrepanos.pdf', { type: 'application/pdf' })
}
