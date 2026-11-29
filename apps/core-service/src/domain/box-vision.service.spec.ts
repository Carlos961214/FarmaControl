import { ConfigService } from '@nestjs/config';
import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { CatalogService } from './catalog.service';
import {
  BoxVisionService,
  FotoSubida,
  MAX_FOTO_BYTES,
} from './box-vision.service';
import { GeminiOcrService } from './gemini-ocr.service';

const transcripcionBase = [
  'ANALGESIL',
  'Tableta Caja',
  'Cada tableta contiene Acido acetilsalicilico 100 mg',
  'Laboratorio Ejemplo Pharma',
  'Registro INVIMA 2020M-123456',
].join('\n');

const datosBase = {
  nombre_comercial: 'ANALGESIL',
  forma_farmaceutica: 'Tableta',
  presentacion: 'Caja',
  contenido: null,
  contenido_unidad: null,
  principios_activos: [
    { nombre: 'Acido acetilsalicilico', concentracion: 100, unidad: 'mg' },
  ],
  laboratorio: 'Ejemplo Pharma',
  registro_invima: '2020M-123456',
  ean: null,
};

const catalogosFijos = {
  formas: [{ id: 'forma-1', nombre: 'Tableta', activo: true }],
  presentaciones: [{ id: 'presentacion-1', nombre: 'Caja', activo: true }],
  principios: [{ id: 'principio-1', nombre: 'Ácido acetilsalicílico' }],
};

function fotoJpeg(bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9])): FotoSubida {
  return { buffer: bytes };
}

function servicio(
  texto = transcripcionBase,
  datos: Record<string, unknown> = datosBase,
  variables: Record<string, string> = { GEMINI_API_KEY: 'test-gemini-key' },
) {
  const catalogosParaAsistencia = jest.fn().mockResolvedValue(catalogosFijos);
  const catalog = {
    catalogosParaAsistencia,
  } as unknown as CatalogService;
  const gemini = {
    reconocer: jest.fn().mockResolvedValue({ transcripcion: texto, datos }),
  };
  const rateLimit = { consumir: jest.fn().mockResolvedValue(undefined) };
  return {
    service: new BoxVisionService(
      new ConfigService(variables),
      catalog,
      gemini as never,
      rateLimit as never,
    ),
    catalog,
    catalogosParaAsistencia,
    gemini,
    rateLimit,
  };
}

function respuestaGemini(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue({
      candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }],
    }),
  } as unknown as Response;
}

describe('BoxVisionService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('usa Gemini, limita un análisis para el conjunto de fotos y entrega campos estructurados', async () => {
    const { service, catalogosParaAsistencia, gemini, rateLimit } = servicio();
    const fotos = [fotoJpeg(), fotoJpeg(), fotoJpeg(), fotoJpeg()];
    const result = await service.analizar('usuario-1', fotos);

    expect(gemini.reconocer).toHaveBeenCalledTimes(1);
    expect(gemini.reconocer).toHaveBeenCalledWith(fotos);
    expect(result.nombre_comercial).toBe('ANALGESIL');
    expect(result.relaciones_catalogo.forma_farmaceutica.coincidencias).toEqual(
      [{ id: 'forma-1', nombre: 'Tableta' }],
    );
    expect(result.relaciones_catalogo.presentacion.coincidencias).toEqual([
      { id: 'presentacion-1', nombre: 'Caja' },
    ]);
    expect(
      result.relaciones_catalogo.principios_activos[0].coincidencias,
    ).toEqual([{ id: 'principio-1', nombre: 'Ácido acetilsalicílico' }]);
    expect(result.ocr.fotos).toEqual([
      { texto: transcripcionBase, anotacion: null },
    ]);
    expect(catalogosParaAsistencia).toHaveBeenCalledTimes(1);
    expect(rateLimit.consumir).toHaveBeenCalledTimes(1);
    expect(rateLimit.consumir).toHaveBeenCalledWith('usuario-1', 10_000);
  });

  it('con una foto válida realiza el análisis normalmente', async () => {
    const { service, gemini, rateLimit } = servicio();

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).resolves.toMatchObject({
      nombre_comercial: 'ANALGESIL',
    });

    expect(gemini.reconocer).toHaveBeenCalledTimes(1);
    expect(rateLimit.consumir).toHaveBeenCalledTimes(1);
  });

  it('analiza la caja Eutirox con una llamada y deja nulo el INVIMA cortado', async () => {
    const transcripcion = [
      'EUTIROX 50 mcg',
      'Tabletas',
      'Caja x 50 tabletas',
      'Levotiroxina sódica 50 mcg',
      'MERCK',
      'Colombia. Reg. San. INVIMA 2019M-00123',
    ].join('\n');
    const data = {
      transcripcion,
      nombre_comercial: 'Eutirox',
      forma_farmaceutica: 'Tableta',
      presentacion: 'Caja',
      contenido: 50,
      contenido_unidad: 'und',
      principios_activos: [
        { nombre: 'levotiroxina sódica', concentracion: 50, unidad: 'mcg' },
      ],
      laboratorio: 'Merck',
      registro_invima: 'INVIMA 2019M-0012345',
      ean: null,
    };
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaGemini(data));
    const catalog = {
      catalogosParaAsistencia: jest.fn().mockResolvedValue(catalogosFijos),
    } as unknown as CatalogService;
    const rateLimit = { consumir: jest.fn().mockResolvedValue(undefined) };
    const gemini = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-gemini-key' }),
    );
    const service = new BoxVisionService(
      new ConfigService({ GEMINI_API_KEY: 'test-gemini-key' }),
      catalog,
      gemini,
      rateLimit as never,
    );

    const result = await service.analizar('usuario-1', [
      fotoJpeg(),
      fotoJpeg(),
      fotoJpeg(),
      fotoJpeg(),
    ]);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(rateLimit.consumir).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      nombre_comercial: 'Eutirox',
      forma_farmaceutica: 'Tableta',
      contenido: 50,
      contenido_unidad: 'und',
      principios_activos: [
        { nombre: 'levotiroxina sódica', concentracion: 50, unidad: 'mcg' },
      ],
      laboratorio: 'Merck',
      registro_invima: null,
      ocr: { fotos: [{ texto: transcripcion }] },
    });
    expect(result.evidencia_campos.registro_invima).toMatchObject({
      valor: null,
      estado: 'no_reconocido',
    });
    const requestBody = fetch.mock.calls[0]?.[1]?.body;
    if (typeof requestBody !== 'string') {
      throw new Error('Expected the Gemini request body to be JSON text.');
    }
    const body = JSON.parse(requestBody) as {
      contents: Array<{ parts: Array<Record<string, unknown>> }>;
    };
    expect(body.contents[0].parts).toHaveLength(5);
  });

  it('falla claro si falta GEMINI_API_KEY antes de consumir el cupo', async () => {
    const { service, gemini, rateLimit } = servicio(
      transcripcionBase,
      datosBase,
      {},
    );

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).rejects.toMatchObject({
      codigo: 'GEMINI_NO_CONFIGURADA',
      statusCode: 503,
    });
    expect(gemini.reconocer).not.toHaveBeenCalled();
    expect(rateLimit.consumir).not.toHaveBeenCalled();
  });

  it('rechaza HEIC y otros formatos por su firma real', async () => {
    const { service, gemini } = servicio();

    await expect(
      service.analizar('usuario-1', [{ buffer: Buffer.from('ftypheic') }]),
    ).rejects.toMatchObject({
      codigo: 'FORMATO_NO_SOPORTADO',
      statusCode: 415,
    });
    expect(gemini.reconocer).not.toHaveBeenCalled();
  });

  it('rechaza 0 fotos y permite exactamente 1 o 4 fotos', async () => {
    const { service, gemini } = servicio();
    await expect(service.analizar('usuario-1', [])).rejects.toMatchObject({
      codigo: 'FOTOS_INVALIDAS',
    });

    await service.analizar('usuario-1', [fotoJpeg()]);
    await service.analizar('usuario-1', [
      fotoJpeg(),
      fotoJpeg(),
      fotoJpeg(),
      fotoJpeg(),
    ]);

    expect(gemini.reconocer).toHaveBeenCalledTimes(2);
  });

  it('rechaza 5 fotos, una foto individual demasiado grande y un total superior a 3 MB', async () => {
    const { service, gemini } = servicio();
    await expect(
      service.analizar('usuario-1', [
        fotoJpeg(),
        fotoJpeg(),
        fotoJpeg(),
        fotoJpeg(),
        fotoJpeg(),
      ]),
    ).rejects.toMatchObject({ codigo: 'FOTOS_INVALIDAS' });

    const grande = Buffer.alloc(MAX_FOTO_BYTES + 1);
    grande.set([0xff, 0xd8, 0xff]);
    await expect(
      service.analizar('usuario-1', [fotoJpeg(grande)]),
    ).rejects.toMatchObject({ codigo: 'FOTO_DEMASIADO_GRANDE' });

    const mediana = (bytes: number) => {
      const buffer = Buffer.alloc(bytes);
      buffer.set([0xff, 0xd8, 0xff]);
      return fotoJpeg(buffer);
    };
    await expect(
      service.analizar('usuario-1', [mediana(1_600_000), mediana(1_600_000)]),
    ).rejects.toMatchObject({ codigo: 'FOTOS_DEMASIADO_GRANDES' });
    expect(gemini.reconocer).not.toHaveBeenCalled();
  });

  it('propaga el error 429 de Gemini sin sustituir el mensaje', async () => {
    const { service, gemini } = servicio();
    const error = new ApiError(
      HttpStatus.TOO_MANY_REQUESTS,
      'GEMINI_LIMITE',
      'Se alcanzó el límite gratuito de análisis, intenta más tarde',
    );
    gemini.reconocer.mockRejectedValue(error);

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).rejects.toMatchObject({
      statusCode: 429,
      codigo: 'GEMINI_LIMITE',
      response: {
        mensaje: 'Se alcanzó el límite gratuito de análisis, intenta más tarde',
      },
    });
  });

  it('rechaza un timeout Hasura OCR inválido antes de consumir el cupo', async () => {
    const { service, gemini, rateLimit } = servicio(
      transcripcionBase,
      datosBase,
      {
        GEMINI_API_KEY: 'test-gemini-key',
        OCR_DATABASE_TIMEOUT_MS: '50',
      },
    );

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).rejects.toMatchObject({ codigo: 'OCR_DATABASE_TIMEOUT_INVALIDO' });
    expect(rateLimit.consumir).not.toHaveBeenCalled();
    expect(gemini.reconocer).not.toHaveBeenCalled();
  });

  it('responde foto ilegible cuando Gemini no detecta texto y no hay EAN', async () => {
    const { service } = servicio('', {
      ...datosBase,
      nombre_comercial: 'Eutirox',
      contenido: 50,
      contenido_unidad: 'und',
    });

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).rejects.toMatchObject({ statusCode: 422, codigo: 'FOTO_ILEGIBLE' });
  });

  it('permite continuar con un EAN leído aunque la foto no tenga texto', async () => {
    const { service } = servicio('');
    const result = await service.analizar(
      'usuario-1',
      [fotoJpeg()],
      '77012345',
    );

    expect(result.ean).toBe('77012345');
  });
});
