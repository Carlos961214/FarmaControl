// Dictado por voz con el reconocimiento del propio navegador (Chrome en Android, Safari en
// iPhone). Convierte lo dictado en un número de lote o una fecha de vencimiento.

// ───────────────────────── Números en palabras ─────────────────────────

const UNIDADES: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
}
const ESPECIALES: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
}
const DECENAS: Record<string, number> = {
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
}
const CENTENAS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
}

type Clase = 'unidad' | 'especial' | 'decena' | 'centena' | 'mil'

function clase(p: string): { clase: Clase; valor: number } | null {
  if (p in UNIDADES) return { clase: 'unidad', valor: UNIDADES[p] }
  if (p in ESPECIALES) return { clase: 'especial', valor: ESPECIALES[p] }
  if (p in DECENAS) return { clase: 'decena', valor: DECENAS[p] }
  if (p in CENTENAS) return { clase: 'centena', valor: CENTENAS[p] }
  if (p === 'mil') return { clase: 'mil', valor: 1000 }
  return null
}

export function sinTildes(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/**
 * Agrupa palabras numéricas en números: «dos mil veintisiete» → [2027],
 * «uno dos tres» → [1, 2, 3], «cuarenta y cinco» → [45].
 */
function agruparNumeros(palabras: string[]): (number | string)[] {
  const salida: (number | string)[] = []
  let actual: number | null = null
  let ultima: Clase | null = null
  let esperaUnidad = false // vino «y» tras una decena
  const cerrar = () => {
    if (actual !== null) salida.push(actual)
    actual = null
    ultima = null
    esperaUnidad = false
  }
  for (let i = 0; i < palabras.length; i++) {
    const p = palabras[i]
    if (p === 'y' && ultima === 'decena' && actual !== null && clase(palabras[i + 1] ?? '')?.clase === 'unidad') {
      esperaUnidad = true
      continue
    }
    const c = clase(p)
    if (!c) {
      cerrar()
      salida.push(p)
      continue
    }
    const resto = actual === null ? 0 : actual % 1000
    const puede = actual !== null && (
      (esperaUnidad && c.clase === 'unidad') ||
      (c.clase === 'mil' && actual < 1000) ||
      (ultima === 'mil' && c.clase !== 'mil') ||
      (ultima === 'centena' && resto % 100 === 0 && c.clase !== 'centena' && c.clase !== 'mil')
    )
    if (puede && actual !== null) {
      actual = c.clase === 'mil' ? actual * 1000 : actual + c.valor
    } else {
      cerrar()
      actual = c.valor
    }
    ultima = c.clase
    esperaUnidad = false
  }
  cerrar()
  return salida
}

// ───────────────────────── Lote ─────────────────────────

const LETRAS: Record<string, string> = {
  a: 'A', be: 'B', ce: 'C', se: 'C', de: 'D', e: 'E', efe: 'F', ge: 'G', je: 'G', hache: 'H', ache: 'H', i: 'I',
  jota: 'J', ka: 'K', ca: 'K', ele: 'L', eme: 'M', ene: 'N', o: 'O', pe: 'P', cu: 'Q', erre: 'R', ere: 'R',
  ese: 'S', te: 'T', u: 'U', ve: 'V', uve: 'V', equis: 'X', ye: 'Y', zeta: 'Z', seta: 'Z', zeda: 'Z',
}
const FRASES_LETRA: [RegExp, string][] = [
  [/\b(doble ve|doble u|doble uve|uve doble|ve doble)\b/g, ' W '],
  [/\bi griega\b/g, ' Y '],
  [/\b(be|ve) (larga|grande|alta|de burro|de bueno)\b/g, ' B '],
  [/\b(be|ve) (corta|chica|pequena|baja|de vaca)\b/g, ' V '],
]
const SIMBOLOS: Record<string, string> = { guion: '-', raya: '-', menos: '-', punto: '.', barra: '/', slash: '/' }
const RELLENO = new Set(['lote', 'el', 'la', 'numero', 'letra', 'mayuscula', 'es', 'con', 'n', 'no', 'num'])

/** Interpreta un dictado como número de lote. Devuelve null si no hay nada utilizable. */
export function loteDeVoz(dicho: string): string | null {
  let t = ` ${sinTildes(dicho.toLowerCase())} `
  for (const [re, letra] of FRASES_LETRA) t = t.replace(re, letra)
  t = t.replace(/([a-z])\.(?=\s|$)/g, '$1') // «a. b. c.»
  t = t.replace(/[-/]/g, (s) => ` ${s} `)
  const palabras = t.split(/[\s,;:]+/).filter(Boolean)
  let codigo = ''
  for (const p of agruparNumeros(palabras)) {
    if (typeof p === 'number') { codigo += String(p); continue }
    if (/^[A-Z]$/.test(p)) { codigo += p; continue } // letras de las frases (W, Y, B, V)
    if (p === '-' || p === '/') { codigo += p; continue }
    if (p in SIMBOLOS) { codigo += SIMBOLOS[p]; continue }
    if (RELLENO.has(p)) continue
    if (p in LETRAS) { codigo += LETRAS[p]; continue }
    if (p === 'y') { codigo += 'Y'; continue }
    // Lo que el teclado de voz ya escribió como código («ab123», «4f9»)
    if (/^[a-z0-9.]+$/.test(p) && /\d/.test(p)) { codigo += p.toUpperCase().replace(/\./g, ''); continue }
    if (/^[a-z]{1,3}$/.test(p)) { codigo += p.toUpperCase(); continue }
    // Palabra desconocida: se ignora
  }
  codigo = codigo.replace(/^[-/.]+|[-/.]+$/g, '')
  return codigo.length >= 2 ? codigo.slice(0, 40) : null
}

/** En español «be» y «ve» suenan igual: se ofrece la otra opción. */
function variantesBV(codigo: string): string[] {
  if (!/[BV]/.test(codigo)) return []
  const cambiado = codigo.replace(/[BV]/g, (c) => (c === 'B' ? 'V' : 'B'))
  return cambiado === codigo ? [] : [cambiado]
}

export function opcionesLoteDeVoz(alternativas: string[]): string[] {
  const vistas: string[] = []
  const agregar = (c: string | null) => { if (c && !vistas.includes(c)) vistas.push(c) }
  for (const a of alternativas) agregar(loteDeVoz(a))
  for (const c of [...vistas]) variantesBV(c).forEach(agregar)
  return vistas.slice(0, 4)
}

// ───────────────────────── Fecha ─────────────────────────

const MESES: Record<string, number> = {
  enero: 1, ene: 1, febrero: 2, feb: 2, marzo: 3, mar: 3, abril: 4, abr: 4, mayo: 5, may: 5, junio: 6, jun: 6,
  julio: 7, jul: 7, agosto: 8, ago: 8, septiembre: 9, setiembre: 9, sep: 9, set: 9, octubre: 10, oct: 10,
  noviembre: 11, nov: 11, diciembre: 12, dic: 12,
}

export interface FechaDictada {
  fecha: string
  soloMes: boolean
}

function armar(anio: number, mes: number, dia: number | null): FechaDictada | null {
  if (anio < 100) anio += 2000
  if (anio < 2000 || anio > 2099 || mes < 1 || mes > 12) return null
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  if (dia !== null && (dia < 1 || dia > ultimo)) return null
  const d = dia ?? ultimo
  const dos = (n: number) => String(n).padStart(2, '0')
  return { fecha: `${anio}-${dos(mes)}-${dos(d)}`, soloMes: dia === null }
}

/** Opciones de fecha de vencimiento para un dictado («marzo de 2027», «15 03 27», «3 del 28»). */
export function fechasDeVoz(dicho: string): FechaDictada[] {
  const t = sinTildes(dicho.toLowerCase()).replace(/[/.-]/g, ' ')
  const palabras = t.split(/[\s,]+/).filter(Boolean)
  const piezas: { n?: number; mes?: number }[] = []
  for (const p of agruparNumeros(palabras)) {
    if (typeof p === 'number') piezas.push({ n: p })
    else if (/^\d+$/.test(p)) {
      // «032027» o «15032027» dichos de corrido
      if (p.length === 6 && Number(p.slice(0, 2)) <= 12) piezas.push({ n: Number(p.slice(0, 2)) }, { n: Number(p.slice(2)) })
      else if (p.length === 8) piezas.push({ n: Number(p.slice(0, 2)) }, { n: Number(p.slice(2, 4)) }, { n: Number(p.slice(4)) })
      else piezas.push({ n: Number(p) })
    } else if (p in MESES) piezas.push({ mes: MESES[p] })
    // «de», «del», «vence», «el»… se ignoran
  }
  // «dos mil veinte siete» o «20 27»: se juntan en un año
  for (let i = 0; i < piezas.length - 1; i++) {
    const a = piezas[i].n, b = piezas[i + 1].n
    if ((a === 2000 || a === 20) && b !== undefined && b < 100 && piezas.length > 2) {
      piezas.splice(i, 2, { n: 2000 + b })
    }
  }
  const opciones: FechaDictada[] = []
  const agregar = (f: FechaDictada | null) => { if (f && !opciones.some((o) => o.fecha === f.fecha)) opciones.push(f) }
  const iMes = piezas.findIndex((x) => x.mes !== undefined)
  if (iMes >= 0) {
    const mes = piezas[iMes].mes!
    const antes = piezas.slice(0, iMes).filter((x) => x.n !== undefined).map((x) => x.n!)
    const despues = piezas.slice(iMes + 1).filter((x) => x.n !== undefined).map((x) => x.n!)
    const anio = despues[0] ?? (antes.length === 2 ? antes[1] : undefined)
    const dia = antes.length >= 1 ? antes[0] : null
    if (anio !== undefined) agregar(armar(anio, mes, dia !== null && dia <= 31 && dia !== anio ? dia : null))
    if (anio !== undefined && dia !== null) agregar(armar(anio, mes, null))
    return opciones.slice(0, 3)
  }
  const n = piezas.filter((x) => x.n !== undefined).map((x) => x.n!)
  if (n.length >= 3) {
    const [a, b, c] = n
    if (a > 31) { agregar(armar(a, b, c)) } // año primero
    else {
      agregar(armar(c, b, a)) // día/mes/año (Colombia)
      if (a <= 12 && b <= 12 && a !== b) agregar(armar(c, a, b))
    }
  } else if (n.length === 2) {
    const [a, b] = n
    if (a > 12 && b <= 12) agregar(armar(a, b, null)) // 2027 03
    else agregar(armar(b, a, null)) // 03 2027
  }
  return opciones.slice(0, 3)
}

// ───────────────────────── Reconocimiento ─────────────────────────

interface Alternativa { transcript: string }
interface ResultadoVoz { isFinal: boolean; length: number; [i: number]: Alternativa }
interface EventoVoz { resultIndex: number; results: { length: number; [i: number]: ResultadoVoz } }
interface Reconocedor {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  onresult: ((e: EventoVoz) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type ConstructorVoz = new () => Reconocedor

function constructorVoz(): ConstructorVoz | null {
  const w = window as unknown as { SpeechRecognition?: ConstructorVoz; webkitSpeechRecognition?: ConstructorVoz }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function vozDisponible(): boolean {
  return typeof window !== 'undefined' && !!constructorVoz()
}

export interface Escucha { detener: () => void; cancelar: () => void }

/** Escucha una frase. Entrega lo que va oyendo y, al terminar, todas las alternativas. */
export function escuchar(eventos: {
  alOir: (parcial: string) => void
  alTerminar: (alternativas: string[]) => void
  alFallar: (mensaje: string) => void
}): Escucha {
  const C = constructorVoz()
  if (!C) {
    eventos.alFallar('Este navegador no permite dictar por voz. Usa Chrome en Android o Safari en iPhone.')
    return { detener: () => {}, cancelar: () => {} }
  }
  const r = new C()
  r.lang = 'es-CO'
  r.interimResults = true
  r.maxAlternatives = 5
  r.continuous = false
  let finales: string[] = []
  let parcial = ''
  let fallo = false
  r.onresult = (e) => {
    const alternativas: string[] = []
    let texto = ''
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i]
      texto += res[0]?.transcript ?? ''
      if (res.isFinal) for (let k = 0; k < res.length; k++) alternativas.push(res[k].transcript)
    }
    parcial = texto
    if (alternativas.length) finales = alternativas
    eventos.alOir(texto)
  }
  r.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return
    fallo = true
    eventos.alFallar(
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'No diste permiso para usar el micrófono. Actívalo en los ajustes del navegador para este sitio.'
        : e.error === 'network'
          ? 'El dictado necesita internet. Revisa la conexión o escribe el dato.'
          : 'No se pudo usar el micrófono. Intenta de nuevo.',
    )
  }
  r.onend = () => {
    if (fallo) return
    eventos.alTerminar(finales.length ? finales : parcial ? [parcial] : [])
  }
  try {
    r.start()
  } catch {
    eventos.alFallar('No se pudo iniciar el dictado. Intenta de nuevo.')
  }
  return {
    detener: () => { try { r.stop() } catch { /* ya detenido */ } },
    cancelar: () => { fallo = true; try { r.abort() } catch { /* ya detenido */ } },
  }
}
