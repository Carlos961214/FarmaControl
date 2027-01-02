import postcss from 'postcss'
import { describe, expect, it } from 'vitest'
import { escalaLetra, tamanoCelular } from '../../escala-letra'

const pasar = (css: string) => postcss([escalaLetra]).process(css, { from: undefined }).css.replace(/\s+/g, ' ')

describe('escala de letra del celular', () => {
  it('reduce a pocos tamaños y respeta las cifras enormes', () => {
    expect([9.5, 12, 13, 15, 16, 18, 22, 24, 34, 64].map(tamanoCelular)).toEqual([11, 11.5, 12.5, 14, 14, 15.5, 18, 21, 28, 64])
  })

  it('agrega la versión de celular sin cambiar la original', () => {
    const css = pasar('.a { font: 600 16px/1.4 var(--t) }')
    expect(css).toContain('.a { font: 600 16px/1.4 var(--t) }')
    expect(css).toContain('@media screen and (max-width: 900px) { .a { font: 600 14px/1.4 var(--t) } }')
  })

  it('no toca lo que se imprime ni los tamaños relativos', () => {
    for (const css of ['@media print { .a { font-size: 16px } }', '.a { font-size: clamp(17px, 2vw, 24px) }', '.a { font-size: inherit }']) expect(pasar(css)).not.toContain('max-width')
  })
})
