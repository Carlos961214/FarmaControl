import type { DatosExtraidos } from './box-vision.service';
import {
  interpretarProducto,
  type CatalogosParser,
} from './pharma-product-parser';

const catalogos: CatalogosParser = {
  formas: [{ id: 'forma-1', nombre: 'tableta' }],
  presentaciones: [{ id: 'presentacion-1', nombre: 'caja' }],
  principios: [{ id: 'principio-1', nombre: 'Levotiroxina sódica' }],
};

const transcripcionEutirox = [
  'EUTIROX 50 mcg',
  'Tabletas',
  'Caja x 50 tabletas',
  'Levotiroxina sódica 50 mcg',
  'MERCK',
  'Colombia. Reg. San. INVIMA 2019M-00123',
].join('\n');

function datosEutirox(): DatosExtraidos {
  return {
    nombre_comercial: 'Eutirox',
    forma_farmaceutica: 'Tabletas',
    presentacion: 'Caja',
    contenido: 50,
    contenido_unidad: 'und',
    principios_activos: [
      { nombre: 'levotiroxina sodica', concentracion: 50, unidad: 'mcg' },
    ],
    laboratorio: 'Merck',
    registro_invima: 'INVIMA 2019M-0012345',
    ean: null,
  };
}

describe('interpretarProducto', () => {
  it('conserva campos respaldados por la transcripción y descarta el INVIMA completado', () => {
    const resultado = interpretarProducto(
      transcripcionEutirox,
      datosEutirox(),
      catalogos,
    );

    expect(resultado.datos).toEqual({
      nombre_comercial: 'Eutirox',
      forma_farmaceutica: 'Tabletas',
      presentacion: 'Caja',
      contenido: 50,
      contenido_unidad: 'und',
      principios_activos: [
        { nombre: 'levotiroxina sodica', concentracion: 50, unidad: 'mcg' },
      ],
      laboratorio: 'Merck',
      registro_invima: null,
      ean: null,
    });
    expect(resultado.evidencia.registro_invima).toMatchObject({
      valor: null,
      texto_original: null,
      estado: 'no_reconocido',
    });
    expect(
      resultado.relaciones_catalogo.forma_farmaceutica.coincidencias,
    ).toEqual([{ id: 'forma-1', nombre: 'tableta' }]);
    expect(
      resultado.relaciones_catalogo.principios_activos[0].coincidencias,
    ).toEqual([{ id: 'principio-1', nombre: 'Levotiroxina sódica' }]);
  });

  it('descarta nombre de vía oral, campos ausentes y laboratorio del importador', () => {
    const datos = {
      ...datosEutirox(),
      nombre_comercial: 'Vía oral',
      laboratorio: 'Importadora Ejemplo',
      registro_invima: 'Colombia. Reg. San. INVIMA 2019M-00123',
      ean: '4006381333931',
      principios_activos: [
        {
          nombre: 'principio inventado',
          concentracion: 50,
          unidad: 'mcg' as const,
        },
      ],
    };
    const resultado = interpretarProducto(
      `${transcripcionEutirox}\nImportador: Importadora Ejemplo`,
      datos,
      catalogos,
    );

    expect(resultado.datos.nombre_comercial).toBeNull();
    expect(resultado.datos.laboratorio).toBeNull();
    expect(resultado.datos.registro_invima).toBeNull();
    expect(resultado.datos.ean).toBeNull();
    expect(resultado.datos.principios_activos).toEqual([]);
    expect(resultado.evidencia.principios_activos[0]).toMatchObject({
      valor: null,
      estado: 'no_reconocido',
    });
  });

  it('acepta EAN con espacios en la transcripción solo si pasa su dígito de control', () => {
    const respuesta = datosEutirox();
    respuesta.ean = '4006381333931';
    const resultado = interpretarProducto(
      `${transcripcionEutirox}\nEAN 4 006381 333931`,
      respuesta,
      catalogos,
    );

    expect(resultado.datos.ean).toBe('4006381333931');
    expect(resultado.evidencia.ean).toMatchObject({
      valor: '4006381333931',
      estado: 'pendiente_revision',
      fuente: 'ocr',
    });
  });

  it('no asocia una concentración si el número y la unidad no aparecen juntos', () => {
    const respuesta = datosEutirox();
    respuesta.principios_activos = [
      { nombre: 'levotiroxina sodica', concentracion: 75, unidad: 'mcg' },
    ];
    const resultado = interpretarProducto(
      transcripcionEutirox,
      respuesta,
      catalogos,
    );

    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'levotiroxina sodica', concentracion: null, unidad: null },
    ]);
  });

  it('no asocia una concentración de otra línea al principio activo', () => {
    const respuesta = datosEutirox();
    respuesta.principios_activos = [
      { nombre: 'levotiroxina sodica', concentracion: 50, unidad: 'mcg' },
    ];
    const resultado = interpretarProducto(
      'Levotiroxina sódica\n50 mcg',
      respuesta,
      catalogos,
    );

    expect(resultado.datos.principios_activos).toEqual([
      { nombre: 'levotiroxina sodica', concentracion: null, unidad: null },
    ]);
  });

  it('deduplica principios repetidos en varias caras y conserva evidencia pendiente de revisión', () => {
    const respuesta = datosEutirox();
    respuesta.principios_activos.push({
      nombre: 'Levotiroxina sódica',
      concentracion: 50,
      unidad: 'mcg',
    });
    const resultado = interpretarProducto(
      transcripcionEutirox,
      respuesta,
      catalogos,
    );

    expect(resultado.datos.principios_activos).toHaveLength(1);
    expect(resultado.evidencia.principios_activos[0]).toMatchObject({
      estado: 'pendiente_revision',
      fuente: 'ocr',
      confianza: null,
    });
  });

  it('descarta concentraciones incompatibles del mismo principio', () => {
    const respuesta = datosEutirox();
    respuesta.principios_activos.push({
      nombre: 'levotiroxina sódica',
      concentracion: 75,
      unidad: 'mcg',
    });
    const resultado = interpretarProducto(
      transcripcionEutirox,
      respuesta,
      catalogos,
    );

    expect(resultado.datos.principios_activos).toEqual([]);
    expect(resultado.evidencia.principios_activos).toMatchObject([
      { valor: null, estado: 'no_reconocido' },
    ]);
  });

  it('no devuelve valores ni evidencia reconocida si los campos no aparecen', () => {
    const respuesta: DatosExtraidos = {
      nombre_comercial: 'Nombre no impreso',
      forma_farmaceutica: 'Cápsula',
      presentacion: 'Frasco',
      contenido: 20,
      contenido_unidad: 'und',
      principios_activos: [],
      laboratorio: 'Fabricante ficticio',
      registro_invima: 'INVIMA 2020M-123456',
      ean: null,
    };
    const resultado = interpretarProducto(
      'Vía oral\n50 mg',
      respuesta,
      catalogos,
    );

    expect(resultado.datos).toMatchObject({
      nombre_comercial: null,
      forma_farmaceutica: null,
      presentacion: null,
      contenido: null,
      contenido_unidad: null,
      laboratorio: null,
      registro_invima: null,
    });
    expect(resultado.evidencia.nombre_comercial.estado).toBe('no_reconocido');
    expect(resultado.evidencia.contenido.estado).toBe('no_reconocido');
  });
});
