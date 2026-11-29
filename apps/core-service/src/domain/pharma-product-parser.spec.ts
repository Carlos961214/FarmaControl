import type { DatosExtraidos } from './box-vision.service';
import {
  evidenciaDesdeDatos,
  interpretarProducto,
  type CatalogosParser,
} from './pharma-product-parser';
import type { OcrResultadoFoto } from './ocr-result.types';

const catalogos: CatalogosParser = {
  formas: [{ id: 'forma-1', nombre: 'Tableta' }],
  presentaciones: [{ id: 'presentacion-1', nombre: 'Caja' }],
  principios: [{ id: 'principio-1', nombre: 'Ácido acetilsalicílico' }],
};

function linea(texto: string, confianza = 0.9, y = 10) {
  return {
    words: [
      {
        confidence: confianza,
        boundingBox: {
          vertices: [
            { x: 1, y },
            { x: 90, y: y + 20 },
          ],
        },
        symbols: Array.from(texto).map((text) => ({ text })),
      },
    ],
  };
}

function foto(lineas: ReturnType<typeof linea>[]): OcrResultadoFoto {
  return {
    texto: lineas
      .map((item) =>
        item.words[0].symbols.map((symbol) => symbol.text).join(''),
      )
      .join('\n'),
    anotacion: {
      pages: [{ blocks: [{ paragraphs: lineas }] }],
    },
  };
}

describe('interpretarProducto', () => {
  it('reconoce valores apoyados por texto y coincidencias exactas de catálogo sin validar INVIMA', () => {
    const resultado = interpretarProducto(
      [
        foto([
          linea('ANALGESIL'),
          linea('Tableta Caja'),
          linea('Cada tableta contiene Acido acetilsalicilico 100 mg'),
          linea('Laboratorio Ejemplo Pharma'),
          linea('Registro INVIMA 2020M-123456'),
        ]),
      ],
      catalogos,
    );

    expect(resultado.datos).toMatchObject({
      nombre_comercial: 'ANALGESIL',
      forma_farmaceutica: 'Tableta',
      presentacion: 'Caja',
      principios_activos: [
        { nombre: 'Ácido acetilsalicílico', concentracion: 100, unidad: 'mg' },
      ],
      laboratorio: 'Ejemplo Pharma',
      registro_invima: '2020M-123456',
      ean: null,
    });
    expect(resultado.evidencia.registro_invima.estado).toBe(
      'pendiente_revision',
    );
    expect(resultado.evidencia.principios_activos[0].confianza).toBe(0.9);
    expect(resultado.datos.contenido).toBeNull();
    expect(
      resultado.relaciones_catalogo.forma_farmaceutica.coincidencias,
    ).toEqual([{ id: 'forma-1', nombre: 'Tableta' }]);
  });

  it('mantiene campos nulos ante foto sin texto y no crea coincidencias aproximadas', () => {
    const resultado = interpretarProducto(
      [{ texto: '', anotacion: { pages: [] } }],
      catalogos,
    );
    expect(resultado.datos.nombre_comercial).toBeNull();
    expect(resultado.datos.principios_activos).toEqual([]);
    expect(resultado.evidencia.contenido.estado).toBe('no_reconocido');
    expect(resultado.relaciones_catalogo.presentacion.coincidencias).toEqual(
      [],
    );
  });

  it('interpreta unidades y números decimales solo en composición explícita', () => {
    const resultado = interpretarProducto(
      [
        foto([
          linea('Composición: cada ml contiene Ácido acetilsalicílico 0,5 mcg'),
        ]),
      ],
      catalogos,
    );
    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'Ácido acetilsalicílico', concentracion: 0.5, unidad: 'mcg' },
    ]);
    expect(resultado.evidencia.principios_activos[0].estado).toBe(
      'pendiente_revision',
    );
  });

  it('reconoce el encabezado Composición con tilde sin perder la concentración', () => {
    const resultado = interpretarProducto(
      [foto([linea('Composición: Ácido acetilsalicílico 100 mg')])],
      catalogos,
    );
    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'Ácido acetilsalicílico', concentracion: 100, unidad: 'mg' },
    ]);
  });

  it('asocia concentraciones a cada principio solo cuando cada componente queda delimitado', () => {
    const catalogosCombinados: CatalogosParser = {
      ...catalogos,
      principios: [
        { id: 'a', nombre: 'Paracetamol' },
        { id: 'b', nombre: 'Cafeína' },
      ],
    };
    const resultado = interpretarProducto(
      [
        foto([
          linea('Cada tableta contiene Paracetamol 500 mg + Cafeína 65 mg'),
        ]),
      ],
      catalogosCombinados,
    );
    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'Paracetamol', concentracion: 500, unidad: 'mg' },
      { nombre: 'Cafeína', concentracion: 65, unidad: 'mg' },
    ]);
  });

  it('deja sin determinar los principios cuando comparten una concentración ambigua', () => {
    const catalogosCombinados: CatalogosParser = {
      ...catalogos,
      principios: [
        { id: 'a', nombre: 'Paracetamol' },
        { id: 'b', nombre: 'Cafeína' },
      ],
    };
    const resultado = interpretarProducto(
      [foto([linea('Cada tableta contiene Paracetamol y Cafeína 500 mg')])],
      catalogosCombinados,
    );
    expect(resultado.datos.principios_activos).toEqual([]);
    expect(resultado.evidencia.principios_activos).toEqual([]);

    const separadosPorComa = interpretarProducto(
      [foto([linea('Composición: Compuesto A, Compuesto B 500 mg')])],
      { ...catalogos, principios: [] },
    );
    expect(separadosPorComa.datos.principios_activos).toEqual([]);
  });

  it('no usa una coincidencia de subcadena como coincidencia de catálogo', () => {
    const resultado = interpretarProducto(
      [foto([linea('Cada tableta contiene Metildopa 250 mg')])],
      {
        ...catalogos,
        principios: [{ id: 'prefijo', nombre: 'Metil' }],
      },
    );
    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'Metildopa', concentracion: 250, unidad: 'mg' },
    ]);
    expect(resultado.evidencia.principios_activos[0].fuente).toBe('ocr');
    expect(resultado.relaciones_catalogo.principios_activos[0]).toEqual({
      coincidencias: [],
      sugerencia: 'Metildopa',
    });
  });

  it('devuelve sugerencias de texto no coincidentes sin aproximarlas al catálogo', () => {
    const resultado = interpretarProducto(
      [
        foto([
          linea('ANALGESIL'),
          linea('Suspensión'),
          linea('Blíster'),
          linea('Cada tableta contiene Compuesto Zeta 12 mg'),
        ]),
      ],
      catalogos,
    );

    expect(resultado.datos.forma_farmaceutica).toBe('Suspensión');
    expect(resultado.relaciones_catalogo.forma_farmaceutica).toEqual({
      coincidencias: [],
      sugerencia: 'Suspensión',
    });
    expect(resultado.relaciones_catalogo.presentacion).toEqual({
      coincidencias: [],
      sugerencia: 'Blíster',
    });
    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'Compuesto Zeta', concentracion: 12, unidad: 'mg' },
    ]);
    expect(resultado.relaciones_catalogo.principios_activos[0].sugerencia).toBe(
      'Compuesto Zeta',
    );
    expect(resultado.evidencia.principios_activos[0].fuente).toBe('ocr');
  });

  it('preserva coordenadas omitidas sin convertirlas a cero y deja evidencia pendiente con baja confianza', () => {
    const resultado = interpretarProducto(
      [
        {
          texto: 'ANALGESIL',
          anotacion: {
            pages: [
              {
                blocks: [
                  {
                    paragraphs: [
                      {
                        boundingBox: { vertices: [{ x: 4 }, { y: 30 }] },
                        words: [
                          {
                            confidence: 0.2,
                            symbols: Array.from('ANALGESIL').map((text) => ({
                              text,
                            })),
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
      catalogos,
    );
    expect(resultado.evidencia.nombre_comercial.bounding_box).toEqual([
      { x: 4 },
      { y: 30 },
    ]);
    expect(resultado.evidencia.nombre_comercial.confianza).toBe(0.2);
    expect(resultado.evidencia.nombre_comercial.estado).toBe(
      'pendiente_revision',
    );
  });

  it('conserva evidencia del código leído por separado y agrega fotos sin completar campos desconocidos', () => {
    const datosNulos: DatosExtraidos = {
      nombre_comercial: null,
      forma_farmaceutica: null,
      presentacion: null,
      contenido: null,
      contenido_unidad: null,
      principios_activos: [],
      laboratorio: null,
      registro_invima: null,
      ean: null,
    };
    expect(evidenciaDesdeDatos(datosNulos).ean.estado).toBe('no_reconocido');
    const resultado = interpretarProducto(
      [foto([linea('ANALGESIL')]), foto([linea('Caja 10 tabletas')])],
      catalogos,
      '4006381333931',
    );
    expect(resultado.datos.ean).toBe('4006381333931');
    expect(resultado.evidencia.ean.fuente).toBe('codigo_barras');
    expect(resultado.evidencia.nombre_comercial.valor).toBe('ANALGESIL');
  });

  it('solo interpreta códigos OCR etiquetados o líneas numéricas aisladas con checksum válido', () => {
    const mezclado = interpretarProducto(
      [foto([linea('Lote 4006381333931')])],
      catalogos,
    );
    const etiquetado = interpretarProducto(
      [foto([linea('EAN: 4006381333931')])],
      catalogos,
    );
    expect(mezclado.datos.ean).toBeNull();
    expect(etiquetado.datos.ean).toBe('4006381333931');
  });
});
