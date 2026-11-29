import { describe, expect, it } from 'vitest'
import type { DatosProductoAnalizado } from '../api/types'
import {
  cambiosFormularioOCR,
  puedeGuardarTrasOCR,
  principiosFormularioOCR,
  type CamposProductoOCR,
} from './producto-ocr-state'

const datosVacios: DatosProductoAnalizado = {
  nombre_comercial: null,
  forma_farmaceutica: null,
  presentacion: null,
  contenido: null,
  contenido_unidad: null,
  principios_activos: [],
  laboratorio: null,
  registro_invima: null,
  ean: null,
  relaciones_catalogo: {
    forma_farmaceutica: { coincidencias: [], sugerencia: null },
    presentacion: { coincidencias: [], sugerencia: null },
    principios_activos: [],
  },
  evidencia_campos: {
    nombre_comercial: evidenciaNula(),
    forma_farmaceutica: evidenciaNula(),
    presentacion: evidenciaNula(),
    contenido: evidenciaNula(),
    contenido_unidad: evidenciaNula(),
    principios_activos: [],
    laboratorio: evidenciaNula(),
    registro_invima: evidenciaNula(),
    ean: evidenciaNula(),
  },
  ocr: { proveedor: 'gemini', fotos: [] },
}

function evidenciaNula() {
  return {
    valor: null,
    texto_original: null,
    fuente: null,
    confianza: null,
    estado: 'no_reconocido' as const,
    bounding_box: null,
  }
}

const formulario: CamposProductoOCR = {
  nombreComercial: 'Producto existente',
  formaId: 'forma-existente',
  presentacionId: 'presentacion-existente',
  contenido: '30',
  contenidoUnidad: 'und',
  laboratorio: 'Laboratorio existente',
  registroInvima: '2020M-123456',
  invimaVigente: true,
  ean: '4006381333931',
}

describe('producto OCR form state', () => {
  it('requires explicit review before saving after OCR', () => {
    expect(puedeGuardarTrasOCR(true, true, false)).toBe(false)
    expect(puedeGuardarTrasOCR(true, true, true)).toBe(true)
    expect(puedeGuardarTrasOCR(true, false, false)).toBe(true)
  })

  it('keeps existing fields and active principles when OCR provides no evidence in edit mode', () => {
    const principios = [
      { nombre: 'compuesto existente', concentracion: 10, unidad: 'mg' },
    ]
    expect(cambiosFormularioOCR(formulario, datosVacios, true)).toEqual({})
    expect(
      principiosFormularioOCR(principios, datosVacios, true),
    ).toBe(principios)
  })

  it('updates only fields with OCR evidence in edit mode and preserves active principles', () => {
    const resultado: DatosProductoAnalizado = {
      ...datosVacios,
      nombre_comercial: 'Nombre reconocido',
      principios_activos: [
        { nombre: 'Otro compuesto', concentracion: 25, unidad: 'mg' },
      ],
    }
    const principios = [
      { nombre: 'compuesto existente', concentracion: 10, unidad: 'mg' },
    ]

    expect(cambiosFormularioOCR(formulario, resultado, true)).toEqual({
      nombreComercial: 'Nombre reconocido',
    })
    expect(
      principiosFormularioOCR(principios, resultado, true),
    ).toBe(principios)
  })

  it('clears unrecognized fields for a new product and requires manual INVIMA status', () => {
    const cambios = cambiosFormularioOCR(formulario, datosVacios, false)
    expect(cambios.nombreComercial).toBe('')
    expect(cambios.formaId).toBe('')
    expect(cambios.registroInvima).toBe('')
    expect(cambios.invimaVigente).toBeNull()
    expect(
      principiosFormularioOCR([], datosVacios, false),
    ).toEqual([{ nombre: '', concentracion: 0, unidad: 'mg' }])
  })

  it('does not carry the old INVIMA status to a different recognized registration', () => {
    const resultado: DatosProductoAnalizado = {
      ...datosVacios,
      registro_invima: '2022M-654321',
    }
    expect(cambiosFormularioOCR(formulario, resultado, true)).toMatchObject({
      registroInvima: '2022M-654321',
      invimaVigente: null,
    })
  })
})
