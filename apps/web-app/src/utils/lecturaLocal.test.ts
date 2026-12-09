import { describe, expect, it } from 'vitest'
import { interpretarTexto } from './lecturaLocal'

const anio = new Date().getFullYear() + 2

describe('interpretarTexto', () => {
  it('lee lote y vencimiento con rótulos', () => {
    const r = interpretarTexto(`LOTE: A1234B\nVENCE: 03/${anio}`)
    expect(r.lotes[0]).toEqual({ valor: 'A1234B', confianza: 'media' })
    expect(r.vencimientos[0].fecha).toBe(`${anio}-03-31`)
    expect(r.vencimientos[0].solo_mes).toBe(true)
  })

  it('lee día/mes/año colombiano y descarta fechas imposibles', () => {
    const r = interpretarTexto(`Lot L2301\nVTO 15/08/${anio}\nVTO 31/02/${anio}`)
    expect(r.lotes[0].valor).toBe('L2301')
    expect(r.vencimientos.map((v) => v.fecha)).toEqual([`${anio}-08-15`])
  })

  it('entiende el mes escrito y prefiere la fecha posterior', () => {
    const r = interpretarTexto(`FAB 01/${anio - 2}\nEXP MAR ${anio}`)
    expect(r.vencimientos[0].fecha).toBe(`${anio}-03-31`)
  })

  it('corrige letras que el OCR confunde con números dentro de la fecha', () => {
    const r = interpretarTexto(`VENCE O3/${anio}`)
    expect(r.vencimientos[0].fecha).toBe(`${anio}-03-31`)
  })

  it('no inventa un lote si el texto no trae código con números', () => {
    const r = interpretarTexto('LOTE VENCE EXP')
    expect(r.lotes).toEqual([])
  })

  it('ofrece también la lectura con L/I como 1 cuando están junto a un número', () => {
    const r = interpretarTexto('LOTE: AL234B')
    expect(r.lotes.map((l) => l.valor)).toEqual(['AL234B', 'A1234B'])
  })

  it('nunca marca una lectura como segura', () => {
    const r = interpretarTexto(`LOTE: ZX99\nVENCE 12/${anio}`)
    expect([...r.lotes, ...r.vencimientos].every((x) => x.confianza !== 'alta')).toBe(true)
  })
})
