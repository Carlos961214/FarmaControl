// Interpreta el texto que lee el OCR del teléfono (respaldo cuando el servidor o Gemini no responden) y lo
// convierte en las mismas opciones de lote y vencimiento que devuelve el servidor. Nunca se marcan como
// «alta»: lo leído aquí siempre se muestra para que la persona confirme.
import type { LecturaLote } from '../api/types'

const MESES: Record<string, number> = {
  ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12,
  JAN: 1, APR: 4, AUG: 8, DEC: 12,
}

const p2 = (n: number) => String(n).padStart(2, '0')

function ultimoDia(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate()
}

function anioCompleto(a: number): number {
  return a < 100 ? 2000 + a : a
}

/** Año razonable para un vencimiento: entre hace un año y 15 años adelante. */
function anioPlausible(a: number): boolean {
  const hoy = new Date().getFullYear()
  return a >= hoy - 1 && a <= hoy + 15
}

type Vencimiento = LecturaLote['vencimientos'][number]

function nuevo(texto: string, anio: number, mes: number, dia: number | null, confianza: Vencimiento['confianza']): Vencimiento | null {
  if (mes < 1 || mes > 12 || !anioPlausible(anio)) return null
  if (dia !== null && (dia < 1 || dia > ultimoDia(anio, mes))) return null
  const d = dia ?? ultimoDia(anio, mes)
  return { texto: texto.trim().slice(0, 60), fecha: `${anio}-${p2(mes)}-${p2(d)}`, solo_mes: dia === null, confianza }
}

/** Corrige confusiones típicas del OCR dentro de grupos que deben ser números. */
const aDigitos = (t: string) => t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8')

export function interpretarTexto(textoCrudo: string): LecturaLote {
  const texto = textoCrudo.replace(/\r/g, '').trim()
  const lineas = texto.split('\n').map((l) => l.trim()).filter(Boolean)
  const mayus = texto.toUpperCase()

  // ── Lotes: el código que sigue a un rótulo («LOTE», «LOT», «L:», «BATCH», «B.N.»)
  const lotes: LecturaLote['lotes'] = []
  const reLote = /(?:\bLOTE|\bLOT\b|\bBATCH|\bB\.?\s?N\.?|\bL)\s*(?:N[O°º.]*)?\s*[:.#-]?\s*([A-Z0-9][A-Z0-9/-]{2,19})/g
  for (const m of mayus.matchAll(reLote)) {
    const valor = m[1].replace(/^[-/]+|[-/]+$/g, '')
    // Un «código» que es solo una palabra (VENCE, EXP…) no es lote
    if (valor.length < 3 || /^(VENCE|VENC|EXP|FECHA|FAB|MFG|VTO)/.test(valor)) continue
    if (!/\d/.test(valor)) continue
    if (!lotes.some((l) => l.valor === valor)) lotes.push({ valor, confianza: 'media' })
    // Letras que el OCR confunde con números cuando tienen un dígito al lado (L/I → 1, O → 0): se ofrece también esa lectura
    const alterno = valor.replace(/[IL](?=\d)|(?<=\d)[IL]/g, '1').replace(/O(?=\d)|(?<=\d)O/g, '0')
    if (alterno !== valor && !lotes.some((l) => l.valor === alterno)) lotes.push({ valor: alterno, confianza: 'baja' })
  }

  // ── Fechas
  const vencimientos: Vencimiento[] = []
  const agregar = (v: Vencimiento | null) => {
    if (v && !vencimientos.some((x) => x.fecha === v.fecha)) vencimientos.push(v)
  }
  const reRotulo = /(?:VENCE|VENC|VTO|F\.?\s?V\.?|EXP(?:\.|IRY)?(?:\s?DATE)?|CADUCIDAD|USE BEFORE)[\s:.]*([0-9OIl|SB]{1,2})?\s*[/.\- ]\s*([0-9OIl|SB]{2,4})(?:\s*[/.\- ]\s*([0-9OIl|SB]{2,4}))?/g
  for (const m of mayus.matchAll(reRotulo)) {
    const a = m[1] ? Number(aDigitos(m[1])) : NaN
    const b = Number(aDigitos(m[2]))
    const c = m[3] ? Number(aDigitos(m[3])) : NaN
    if (!Number.isNaN(c)) {
      // dd/mm/aaaa (formato colombiano) o aaaa/mm/dd
      if (m[2].length === 4) agregar(nuevo(m[0], b, a, c, 'media'))
      else agregar(nuevo(m[0], anioCompleto(c), b, a, 'media'))
    } else if (!Number.isNaN(a)) {
      agregar(nuevo(m[0], anioCompleto(b), a, null, 'media')) // mm/aaaa
    }
  }
  // Mes escrito: «MAR 2027», «03-MAR-2027»
  const reMes = /(?:(\d{1,2})[\s/.-]*)?\b(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SET|OCT|NOV|DIC|JAN|APR|AUG|DEC)[A-Z]*[\s/.-]*(\d{2,4})\b/g
  for (const m of mayus.matchAll(reMes)) agregar(nuevo(m[0], anioCompleto(Number(m[3])), MESES[m[2]], m[1] ? Number(m[1]) : null, 'media'))
  // Sin rótulo: «03/2027», «12/03/2027»
  if (!vencimientos.length) {
    for (const m of mayus.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) agregar(nuevo(m[0], Number(m[3]), Number(m[2]), Number(m[1]), 'baja'))
    for (const m of mayus.matchAll(/\b(\d{1,2})[/.-](\d{4})\b/g)) agregar(nuevo(m[0], Number(m[2]), Number(m[1]), null, 'baja'))
  }
  // La fecha de vencimiento es la posterior: se ofrece primero
  vencimientos.sort((x, y) => y.fecha.localeCompare(x.fecha))

  return { transcripcion: lineas.join(' · ').slice(0, 2000), lotes: lotes.slice(0, 4), vencimientos: vencimientos.slice(0, 4) }
}
