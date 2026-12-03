import { describe, expect, it } from 'vitest'
import { fechasDeVoz, loteDeVoz, opcionesLoteDeVoz } from './voz'

describe('loteDeVoz', () => {
  it.each([
    ['a be ce uno dos tres', 'ABC123'],
    ['AB 1234', 'AB1234'],
    ['lote a b c 4 5 6', 'ABC456'],
    ['ele a dos tres cuatro cinco', 'LA2345'],
    ['equis jota cuarenta y cinco guion be', 'XJ45-B'],
    ['doble ve ka cero cero siete', 'WK007'],
    ['i griega ocho ocho', 'Y88'],
    ['ce de mil doscientos treinta y cuatro', 'CD1234'],
    ['4F9K2', '4F9K2'],
    ['be larga erre ese 21', 'BRS21'],
  ])('«%s» → %s', (dicho, esperado) => {
    expect(loteDeVoz(dicho)).toBe(esperado)
  })

  it('sin contenido útil devuelve null', () => {
    expect(loteDeVoz('el lote es')).toBeNull()
  })

  it('ofrece B y V cuando suenan igual', () => {
    expect(opcionesLoteDeVoz(['ve tres cuatro'])).toEqual(['V34', 'B34'])
    expect(opcionesLoteDeVoz(['AB12', 'ab 12', 'a ve 12'])).toEqual(['AB12', 'AV12'])
  })
})

describe('fechasDeVoz', () => {
  it.each([
    ['marzo de 2027', '2027-03-31'],
    ['marzo del 27', '2027-03-31'],
    ['15 de marzo de 2027', '2027-03-15'],
    ['quince de marzo de dos mil veintisiete', '2027-03-15'],
    ['febrero 2028', '2028-02-29'],
    ['03 2027', '2027-03-31'],
    ['tres del veintiocho', '2028-03-31'],
    ['15/03/2027', '2027-03-15'],
    ['2027 11', '2027-11-30'],
    ['vence 31 12 26', '2026-12-31'],
    ['032027', '2027-03-31'],
  ])('«%s» → %s', (dicho, esperado) => {
    expect(fechasDeVoz(dicho)[0]?.fecha).toBe(esperado)
  })

  it('con día y mes ambiguos ofrece las dos lecturas, primero día/mes', () => {
    expect(fechasDeVoz('05 06 2027').map((f) => f.fecha)).toEqual(['2027-06-05', '2027-05-06'])
  })

  it('marca cuando solo se dijo mes y año', () => {
    expect(fechasDeVoz('junio 2027')[0]).toEqual({ fecha: '2027-06-30', soloMes: true })
  })

  it('fechas imposibles no se aceptan', () => {
    expect(fechasDeVoz('treinta y uno de febrero de 2027').map((f) => f.fecha)).toEqual(['2027-02-28'])
    expect(fechasDeVoz('hola')).toEqual([])
  })
})
