import { describe, expect, it } from 'vitest'
import { fechaEnLista, finDeMes, ponerLinea, type LineaIngreso } from './ingresoCaja'

const linea = (id: string, cajas: number, otra: Partial<LineaIngreso> = {}): LineaIngreso => ({ id, productoId: 'p', lote: 'A1', vence: '2028-06-14', cajas, ...otra })

describe('ingreso de caja', () => {
  it('mes y año vencen el último día del mes', () => {
    expect(finDeMes('2028-02')).toBe('2028-02-29')
    expect(finDeMes('2027-02')).toBe('2027-02-28')
    expect(finDeMes('2027-11')).toBe('2027-11-30')
    expect(finDeMes('')).toBe('')
    expect(finDeMes('2027-13')).toBe('')
  })
  it('suma el mismo lote y fecha, separa fechas distintas', () => {
    const una = ponerLinea([], linea('1', 3))
    expect(ponerLinea(una, linea('2', 2))).toEqual([linea('2', 5)])
    expect(ponerLinea(una, linea('2', 2, { lote: 'B2' }))).toHaveLength(2)
  })
  it('corregir una línea no la suma consigo misma', () => {
    expect(ponerLinea([linea('1', 3)], linea('2', 7), '1')).toEqual([linea('2', 7)])
  })
  it('detecta el mismo lote con otra fecha', () => {
    expect(fechaEnLista([linea('1', 3)], 'p', 'A1')).toBe('2028-06-14')
    expect(fechaEnLista([linea('1', 3)], 'p', 'A1', '1')).toBeUndefined()
  })
})
