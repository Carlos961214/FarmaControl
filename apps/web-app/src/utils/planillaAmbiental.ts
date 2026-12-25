// Planilla mensual de control de temperatura y humedad relativa (formato usado en las
// droguerías de Colombia): una hoja horizontal por área, con el mes en columnas (día,
// jornada AM/PM), gráfica de puntos y la fila "Tomado por". Se arma sola con las lecturas.
import type { jsPDF } from 'jspdf'
import type { RegistroAmbiental, ZonaAmbiental } from '../api/types'
import { jornadaDe, jornadasDe } from './jornadas'

/** Datos del encabezado del formato. Ajústalos si tu regente maneja otro código o versión. */
export const FORMATO = { codigo: 'FR-TH-01', version: '1' }

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const ROJO: [number, number, number] = [200, 30, 30]
const AZUL: [number, number, number] = [20, 70, 160]

export interface OpcionesPlanilla {
  /** Mes en formato YYYY-MM */
  mes: string
  /** Una hoja por zona */
  zonas: ZonaAmbiental[]
  /** Lecturas del mes de todas las zonas */
  registros: RegistroAmbiental[]
  nombreDrogueria: string
  /** Droguería 24 h: tres columnas por día (mañana, tarde y noche) */
  opera24h: boolean
}

interface Celda { r: RegistroAmbiental }

/** Última lectura de cada día y jornada (índice 0-based del día × 2 + jornada). */
function porColumna(registros: RegistroAmbiental[], y: number, m: number, opera24h: boolean): Map<number, Celda> {
  const nj = opera24h ? 3 : 2
  const out = new Map<number, Celda>()
  const orden = [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha))
  for (const r of orden) {
    const f = new Date(r.fecha)
    if (f.getFullYear() !== y || f.getMonth() !== m) continue
    out.set((f.getDate() - 1) * nj + jornadasDe(opera24h).indexOf(jornadaDe(r.fecha, opera24h)), { r })
  }
  return out
}

function iniciales(nombre: string | null): string {
  if (!nombre) return ''
  const p = nombre.trim().split(/\s+/)
  return p.length === 1 ? p[0].slice(0, 9) : `${p[0].slice(0, 7)} ${p[1][0]}.`
}

function fechaCorta(d: Date): string {
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

function hoja(doc: jsPDF, zona: ZonaAmbiental, o: OpcionesPlanilla, anio: number, mes0: number) {
  const nevera = zona.tipo === 'nevera'
  const [tMin, tMax] = [zona.tempMin, zona.tempMax]
  const hMinZ = zona.humedadMin ?? 0
  const hMaxZ = zona.humedadMax ?? 100
  const celdas = porColumna(o.registros.filter((r) => r.zonaId === zona.id), anio, mes0, o.opera24h)
  const nj = o.opera24h ? 3 : 2
  const NC = 31 * nj
  const diasMes = new Date(anio, mes0 + 1, 0).getDate()

  // ---- Geometría (mm, carta horizontal 279,4 × 215,9)
  const X0 = 8, X1 = 271.4, Y0 = 8, Y1 = 207.9
  const hEnc = 17, hArea = 7
  const gx = 23 // inicio de la cuadrícula
  const cw = (X1 - gx) / NC // ancho de cada jornada
  const yDia = Y0 + hEnc + hArea
  const yTurno = yDia + 5
  const yPlot = yTurno + 4
  const hEsp = 9, hTom = 15
  const yTom = Y1 - hEsp - hTom
  const yFinPlot = yTom

  doc.setLineWidth(0.3)
  doc.setDrawColor(0)
  doc.setTextColor(0)
  doc.rect(X0, Y0, X1 - X0, Y1 - Y0)

  // ---- Encabezado
  const xLogo = X0 + 38, xVer = X1 - 80, xCod = X1 - 44, xExtra = X1 - 14
  doc.line(X0, Y0 + hEnc, X1, Y0 + hEnc)
  ;[xLogo, xVer, xCod, xExtra].forEach((x) => doc.line(x, Y0, x, Y0 + hEnc))
  doc.line(xVer, Y0 + hEnc / 2, xExtra, Y0 + hEnc / 2)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('FarmaControl', X0 + 19, Y0 + hEnc / 2 + 1.5, { align: 'center' })
  doc.setFontSize(10)
  doc.text(o.nombreDrogueria.toUpperCase(), (xLogo + xVer) / 2, Y0 + 6, { align: 'center', maxWidth: xVer - xLogo - 4 })
  doc.setFontSize(9)
  doc.text(
    nevera ? 'FORMATO REGISTRO CONTROL DE TEMPERATURA - CADENA DE FRÍO' : 'FORMATO REGISTRO CONTROL DE TEMPERATURA Y HUMEDAD RELATIVA',
    (xLogo + xVer) / 2, Y0 + 13, { align: 'center', maxWidth: xVer - xLogo - 4 },
  )
  doc.setFontSize(5.5)
  doc.text(`VERSION ${FORMATO.version}`, (xVer + xCod) / 2, Y0 + 5, { align: 'center' })
  doc.text(['GENERADO', fechaCorta(new Date())], (xVer + xCod) / 2, Y0 + hEnc / 2 + 3.5, { align: 'center', lineHeightFactor: 1.15 })
  doc.text(`CODIGO ${FORMATO.codigo}`, (xCod + xExtra) / 2, Y0 + 5, { align: 'center' })
  doc.text(['DOCUMENTO', 'CONTROLADO'], (xCod + xExtra) / 2, Y0 + hEnc / 2 + 3.5, { align: 'center', lineHeightFactor: 1.15 })

  // ---- Área / mes / año
  doc.line(X0, Y0 + hEnc + hArea, X1, Y0 + hEnc + hArea)
  doc.setFontSize(9)
  const yA = Y0 + hEnc + 5
  doc.setFont('helvetica', 'normal')
  doc.text('AREA:', X0 + 8, yA)
  doc.setFont('helvetica', 'bold')
  doc.text(zona.nombre, X0 + 22, yA, { maxWidth: 118 })
  doc.line(X0 + 21, yA + 0.8, X0 + 140, yA + 0.8)
  doc.setFont('helvetica', 'normal')
  doc.text('MES:', 150, yA)
  doc.setFont('helvetica', 'bold')
  doc.text(MESES[mes0].toUpperCase(), 160, yA)
  doc.line(159, yA + 0.8, 195, yA + 0.8)
  doc.setFont('helvetica', 'normal')
  doc.text('AÑO:', 205, yA)
  doc.setFont('helvetica', 'bold')
  doc.text(String(anio), 214, yA)
  doc.line(213, yA + 0.8, 232, yA + 0.8)

  // ---- Cabecera de días y jornadas
  doc.setLineWidth(0.2)
  doc.line(X0, yDia, X1, yDia)
  doc.line(X0, yTurno, X1, yTurno)
  doc.line(X0, yPlot, X1, yPlot)
  doc.setFontSize(6)
  doc.setFont('helvetica', 'bold')
  doc.text('DIA', gx - 7, yDia + 3.6, { align: 'center' })
  doc.setFontSize(4.5)
  doc.text('TURNO', gx - 7, yTurno + 2.9, { align: 'center' })
  for (let d = 0; d < 31; d++) {
    const x = gx + d * nj * cw
    const existe = d < diasMes
    doc.setFontSize(6.5)
    doc.setTextColor(existe ? 0 : 150)
    doc.text(String(d + 1), x + (nj * cw) / 2, yDia + 3.6, { align: 'center' })
    doc.setFontSize(nj === 3 ? 3.4 : 4.2)
    ;(nj === 3 ? ['AM', 'PM', 'NO'] : ['AM', 'PM']).forEach((t, k) => doc.text(t, x + cw * (k + 0.5), yTurno + 2.9, { align: 'center' }))
    doc.setTextColor(0)
  }
  doc.setLineWidth(0.15)
  doc.line(gx - 14, yDia, gx - 14, yTurno) // separa «DIA» del resto
  for (let i = 0; i <= NC; i++) {
    const x = gx + i * cw
    const par = i % nj === 0
    doc.setLineWidth(par ? 0.3 : 0.12)
    doc.line(x, par ? yDia : yTurno, x, Y1 - hEsp)
  }

  // ---- Bloques de la gráfica
  type Bloque = { y: number; h: number; min: number; max: number; paso: number; etiqueta: string; valor: (r: RegistroAmbiental) => number | null; lo: number; hi: number; fuera: (r: RegistroAmbiental) => boolean }
  const techo = (v: number) => Math.ceil(v / 5) * 5
  const piso = (v: number) => Math.floor(v / 5) * 5
  const tAxMin = nevera ? (tMin - 2 < 0 ? piso(tMin - 2) : 0) : Math.min(5, piso(tMin - 5))
  const tAxMax = nevera ? Math.max(15, techo(tMax + 5)) : Math.max(35, techo(tMax + 5))
  const bloques: Bloque[] = []
  const altoTotal = yFinPlot - yPlot
  const hTemp = nevera ? altoTotal : altoTotal * 0.49
  bloques.push({
    y: yPlot, h: hTemp, min: tAxMin, max: tAxMax, paso: 5, etiqueta: 'TEMPERATURA ( °C )',
    valor: (r) => r.temperatura, lo: tMin, hi: tMax,
    fuera: (r) => r.temperatura < tMin || r.temperatura > tMax,
  })
  if (!nevera) {
    bloques.push({
      y: yPlot + hTemp, h: altoTotal - hTemp, min: Math.min(30, piso(hMinZ - 5)), max: Math.max(75, techo(hMaxZ + 5)), paso: 5,
      etiqueta: 'HUMEDAD ( %H )', valor: (r) => r.humedad, lo: hMinZ, hi: hMaxZ,
      fuera: (r) => r.humedad !== null && (r.humedad < hMinZ || r.humedad > hMaxZ),
    })
  }

  for (const b of bloques) {
    const yv = (v: number) => b.y + b.h - ((Math.min(Math.max(v, b.min), b.max) - b.min) / (b.max - b.min)) * b.h
    // franja de valores aceptables
    doc.setFillColor(226, 245, 232)
    doc.rect(gx, yv(b.hi), NC * cw, yv(b.lo) - yv(b.hi), 'F')
    // líneas horizontales (1 unidad finas, cada 5 gruesas)
    for (let v = b.min; v <= b.max; v++) {
      const y = yv(v)
      const mayor = v % b.paso === 0
      doc.setLineWidth(mayor ? 0.25 : 0.08)
      doc.setDrawColor(mayor ? 90 : 170)
      doc.line(gx, y, gx + NC * cw, y)
      if (mayor) {
        doc.setFontSize(5.5)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(0)
        doc.text(String(v), gx - 1, y + 0.7, { align: 'right' })
      }
    }
    doc.setDrawColor(0)
    // líneas verticales por encima de la franja
    for (let i = 0; i <= NC; i++) {
      const x = gx + i * cw
      doc.setLineWidth(i % nj === 0 ? 0.3 : 0.12)
      doc.setDrawColor(i % nj === 0 ? 0 : 120)
      doc.line(x, b.y, x, b.y + b.h)
    }
    doc.setDrawColor(0)
    // etiqueta vertical del bloque
    doc.setLineWidth(0.3)
    doc.line(X0 + 6, b.y, X0 + 6, b.y + b.h)
    doc.line(X0, b.y + b.h, X1, b.y + b.h)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.text(b.etiqueta, X0 + 4, b.y + b.h / 2 + doc.getTextWidth(b.etiqueta) / 2, { angle: 90 })

    // puntos y línea de tendencia
    const pts: { x: number; y: number; fuera: boolean }[] = []
    for (let i = 0; i < diasMes * nj; i++) {
      const cel = celdas.get(i)
      if (!cel) continue
      const v = b.valor(cel.r)
      if (v === null) continue
      pts.push({ x: gx + (i + 0.5) * cw, y: yv(v), fuera: b.fuera(cel.r) })
    }
    doc.setLineWidth(0.25)
    doc.setDrawColor(...AZUL)
    for (let i = 1; i < pts.length; i++) doc.line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y)
    for (const p of pts) {
      doc.setFillColor(...(p.fuera ? ROJO : AZUL))
      doc.setDrawColor(...(p.fuera ? ROJO : AZUL))
      doc.circle(p.x, p.y, 0.75, 'F')
    }
    doc.setDrawColor(0)
  }
  doc.setLineWidth(0.3)
  doc.line(gx, yPlot, gx, yFinPlot)

  // ---- Tomado por
  doc.line(X0, yTom, X1, yTom)
  doc.line(X0 + 6, yTom, X0 + 6, Y1 - hEsp)
  doc.setFontSize(6.5)
  doc.setFont('helvetica', 'bold')
  doc.text(['TOMADO', 'POR'], X0 + 3.1, yTom + hTom - 1.2, { angle: 90, lineHeightFactor: 1.05 })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(nj === 3 ? 4 : 5)
  for (let i = 0; i < diasMes * nj; i++) {
    const cel = celdas.get(i)
    if (!cel) continue
    doc.text(iniciales(cel.r.responsable), gx + (i + 0.5) * cw + 0.8, yTom + hTom - 1.2, { angle: 90 })
  }
  doc.setLineWidth(0.3)
  doc.line(X0, Y1 - hEsp, X1, Y1 - hEsp)

  // ---- Especificaciones
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text('ESPECIFICACIONES:', X0 + 3, Y1 - hEsp + 4)
  doc.setFont('helvetica', 'normal')
  const u = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })
  const rango = nevera
    ? `Rango de temperatura de la zona: ${u(tMin)}°C a ${u(tMax)}°C`
    : `Rango de Temperatura ambiental: ${u(tMin)}°C a ${u(tMax)}°C;   Rango de Humedad: ${u(hMinZ)}% a ${u(hMaxZ)}%`
  doc.text(rango, (X0 + X1) / 2 + 20, Y1 - hEsp + 4, { align: 'center' })
  doc.setFontSize(7.5)
  doc.text('Si los datos registrados se encuentran fuera de especificación por dos o más días seguidos informar al jefe inmediato.', (X0 + X1) / 2 + 20, Y1 - hEsp + 7.6, { align: 'center' })
}

/** Segunda hoja: acciones correctivas de las lecturas fuera de rango. */
function hojaAcciones(doc: jsPDF, o: OpcionesPlanilla) {
  const filas = o.registros
    .filter((r) => r.fueraRango || r.tardio)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (filas.length === 0) return
  doc.addPage('letter', 'l')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Lecturas fuera de rango, acciones correctivas y registros tardíos', 14, 18)
  doc.setFontSize(8)
  const cols = [14, 48, 82, 108, 130, 215]
  const enc = ['Fecha y hora', 'Zona', 'Temperatura', 'Humedad', 'Acción correctiva', 'Responsable']
  let y = 26
  const cabecera = () => {
    doc.setFont('helvetica', 'bold')
    enc.forEach((t, i) => doc.text(t, cols[i], y))
    doc.line(14, y + 1.5, 265, y + 1.5)
    y += 6
    doc.setFont('helvetica', 'normal')
  }
  cabecera()
  for (const r of filas) {
    const reg = new Date(r.registradoEn)
    const tardio = r.tardio ? `Registro tardío (${r.motivoTardio ?? ''}); registrado el ${String(reg.getDate()).padStart(2, '0')}/${String(reg.getMonth() + 1).padStart(2, '0')}/${reg.getFullYear()} ${String(reg.getHours()).padStart(2, '0')}:${String(reg.getMinutes()).padStart(2, '0')}. ` : ''
    const accion = doc.splitTextToSize(`${tardio}${r.accionCorrectiva ?? (r.fueraRango ? '—' : '')}`.trim() || '—', 80) as string[]
    if (y + accion.length * 3.8 > 200) { doc.addPage('letter', 'l'); y = 18; cabecera() }
    const f = new Date(r.fecha)
    doc.text(`${String(f.getDate()).padStart(2, '0')}/${String(f.getMonth() + 1).padStart(2, '0')}/${f.getFullYear()} ${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`, cols[0], y)
    doc.text(r.zona ?? (r.area === 'nevera' ? 'Nevera' : 'Ambiente'), cols[1], y, { maxWidth: 32 })
    doc.text(`${r.temperatura} °C`, cols[2], y)
    doc.text(r.humedad === null ? '—' : `${r.humedad} %`, cols[3], y)
    doc.text(accion, cols[4], y)
    doc.text(r.responsable ?? '—', cols[5], y, { maxWidth: 50 })
    y += Math.max(1, accion.length) * 3.8 + 1.5
  }
}

/** Genera el PDF sin descargarlo: así el navegador no saca su propio aviso de «Archivo descargado».
 * `alAvanzar` recibe de 0 a 1 y deja pintar la pantalla entre hojas, que se dibujan sin soltar el hilo. */
export async function descargarPlanilla(o: OpcionesPlanilla, alAvanzar?: (parte: number) => void): Promise<File> {
  const avanzar = async (parte: number) => {
    alAvanzar?.(parte)
    await new Promise((ok) => setTimeout(ok, 60))
  }
  const { jsPDF } = await import('jspdf')
  const [anio, mes] = o.mes.split('-').map(Number)
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  for (const [i, z] of o.zonas.entries()) {
    await avanzar(i / (o.zonas.length + 1))
    if (i > 0) doc.addPage('letter', 'l')
    hoja(doc, z, o, anio, mes - 1)
  }
  await avanzar(o.zonas.length / (o.zonas.length + 1))
  hojaAcciones(doc, o)
  return new File([doc.output('blob')], `Registro-temperatura-humedad-${o.mes}.pdf`, { type: 'application/pdf' })
}
