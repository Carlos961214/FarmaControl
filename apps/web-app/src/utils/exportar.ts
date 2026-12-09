// Exportar tablas a Excel (CSV que Excel abre directo) y a PDF. Sin servidor: todo se arma en el teléfono o el computador.
type Celda = string | number | null | undefined

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const texto = (c: Celda) => (c === null || c === undefined ? '' : String(c))

/** CSV con «;» y BOM UTF-8: Excel en español lo abre en columnas y con las tildes bien. */
export function descargarCSV(nombre: string, encabezados: string[], filas: Celda[][]) {
  const esc = (c: Celda) => {
    const t = texto(c).replace(/\r?\n/g, ' ')
    // Evita que Excel interprete un texto como fórmula
    const seguro = /^[=+\-@]/.test(t) && Number.isNaN(Number(t)) ? `'${t}` : t
    return /[";]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
  }
  const cuerpo = [encabezados, ...filas].map((f) => f.map(esc).join(';')).join('\r\n')
  descargar(new Blob(['﻿', cuerpo], { type: 'text/csv;charset=utf-8' }), nombre.endsWith('.csv') ? nombre : `${nombre}.csv`)
}

/** PDF horizontal con una tabla simple que continúa en varias hojas. */
export async function descargarPDF(
  nombre: string,
  opciones: { titulo: string; subtitulo?: string; encabezados: string[]; filas: Celda[][]; anchos?: number[] },
) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 36
  const util = W - 2 * M
  const n = opciones.encabezados.length
  const pesos = opciones.anchos ?? opciones.encabezados.map(() => 1)
  const suma = pesos.reduce((s, p) => s + p, 0)
  const cols = pesos.map((p) => (p / suma) * util)
  const alto = 18
  let y = M

  const cabecera = () => {
    y = M
    doc.setFont('helvetica', 'bold').setFontSize(15).text(opciones.titulo, M, y + 12)
    y += 22
    if (opciones.subtitulo) {
      doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(100).text(opciones.subtitulo, M, y + 8)
      doc.setTextColor(0)
      y += 18
    }
    y += 6
  }
  const encabezadoTabla = () => {
    doc.setFillColor(240, 238, 231).rect(M, y, util, alto, 'F')
    doc.setFont('helvetica', 'bold').setFontSize(8.5)
    let x = M
    opciones.encabezados.forEach((e, i) => { doc.text(e, x + 4, y + 12, { maxWidth: cols[i] - 8 }); x += cols[i] })
    y += alto
  }

  cabecera()
  encabezadoTabla()
  doc.setFont('helvetica', 'normal').setFontSize(8.5)
  opciones.filas.forEach((fila, k) => {
    if (y + alto > H - M) {
      doc.addPage()
      cabecera()
      encabezadoTabla()
      doc.setFont('helvetica', 'normal').setFontSize(8.5)
    }
    if (k % 2) doc.setFillColor(250, 249, 246).rect(M, y, util, alto, 'F')
    let x = M
    for (let i = 0; i < n; i++) {
      doc.text(texto(fila[i]), x + 4, y + 12, { maxWidth: cols[i] - 8 })
      x += cols[i]
    }
    y += alto
  })
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p).setFontSize(8).setTextColor(130).text(`Página ${p} de ${paginas}`, W - M, H - 18, { align: 'right' })
  }
  doc.save(nombre.endsWith('.pdf') ? nombre : `${nombre}.pdf`)
}
