import { describe, expect, it } from 'vitest'
import { distancia, normalizar, puntaje, puntajePalabra } from './busqueda'

const item = (id: string, textos: string[], codigos: string[] = []) => ({ id, textos, codigos })

describe('busqueda', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizar('  Acetaminofén ')).toBe('acetaminofen')
  })

  it('distancia cuenta transposiciones como un solo error', () => {
    expect(distancia('amoxidal', 'amoxidla')).toBe(1)
    expect(distancia('ibufen', 'ibuprofeno')).toBeGreaterThan(2)
  })

  it('perdona errores de tipeo en palabras largas', () => {
    expect(puntajePalabra('amoxicilna', 'amoxicilina')).toBeGreaterThan(0)
    expect(puntajePalabra('amoxidla', 'amoxidal')).toBeGreaterThan(0)
  })

  it('no inventa coincidencias en palabras cortas', () => {
    expect(puntajePalabra('abc', 'xyz')).toBe(0)
    expect(puntajePalabra('ibu', 'amox')).toBe(0)
  })

  it('exige que aparezcan todas las palabras buscadas', () => {
    const p = item('1', ['Amoxidal 500', 'amoxicilina 500mg'])
    expect(puntaje('amoxidal 500', p)).toBeGreaterThan(0)
    expect(puntaje('amoxidal gastrol', p)).toBe(0)
  })

  it('el nombre exacto gana al nombre parecido', () => {
    const exacto = item('1', ['Ibufen 400', 'ibuprofeno'])
    const parecido = item('2', ['Ibufeno forte', 'otro'])
    expect(puntaje('ibufen', exacto)).toBeGreaterThan(puntaje('ibufen', parecido))
  })

  it('encuentra por código de lote y de barras', () => {
    const p = item('1', ['Gastrol 20'], ['G077', '7705678901231'])
    expect(puntaje('g077', p)).toBeGreaterThan(0)
    expect(puntaje('7705678', p)).toBeGreaterThan(0)
  })
})
