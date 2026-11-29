import { ConfigService } from '@nestjs/config';
import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { CatalogService } from './catalog.service';
import {
  BoxVisionService,
  FotoSubida,
  MAX_FOTO_BYTES,
} from './box-vision.service';

const transcripcionBase = [
  'ANALGESIL',
  'Tableta Caja',
  'Cada tableta contiene Acido acetilsalicilico 100 mg',
  'Laboratorio Ejemplo Pharma',
  'Registro INVIMA 2020M-123456',
].join('\n');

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
  variables: Record<string, string> = { GEMINI_API_KEY: 'test-gemini-key' },
) {
  const catalogosParaAsistencia = jest.fn().mockResolvedValue(catalogosFijos);
  const catalog = {
    catalogosParaAsistencia,
  } as unknown as CatalogService;
  const gemini = {
    reconocer: jest.fn().mockResolvedValue([{ texto, anotacion: null }]),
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

describe('BoxVisionService', () => {
  it('usa Gemini y entrega la transcripción al parser sin escribir catálogos', async () => {
    const { service, catalogosParaAsistencia, gemini, rateLimit } = servicio();
    const result = await service.analizar('usuario-1', [fotoJpeg()]);

    expect(gemini.reconocer).toHaveBeenCalledTimes(1);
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
    expect(result.ocr.proveedor).toBe('gemini');
    expect(catalogosParaAsistencia).toHaveBeenCalledTimes(1);
    expect(rateLimit.consumir).toHaveBeenCalledWith('usuario-1', 10_000);
  });

  it('falla claro si falta GEMINI_API_KEY antes de consumir el cupo', async () => {
    const { service, gemini, rateLimit } = servicio(transcripcionBase, {});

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

  it('limita la cantidad, el tamaño individual y el tamaño agregado', async () => {
    const { service, gemini } = servicio();
    await expect(service.analizar('usuario-1', [])).rejects.toMatchObject({
      codigo: 'FOTOS_INVALIDAS',
    });
    await expect(
      service.analizar('usuario-1', [fotoJpeg(), fotoJpeg(), fotoJpeg()]),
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
    const { service, gemini, rateLimit } = servicio(transcripcionBase, {
      GEMINI_API_KEY: 'test-gemini-key',
      OCR_DATABASE_TIMEOUT_MS: '50',
    });

    await expect(
      service.analizar('usuario-1', [fotoJpeg()]),
    ).rejects.toMatchObject({ codigo: 'OCR_DATABASE_TIMEOUT_INVALIDO' });
    expect(rateLimit.consumir).not.toHaveBeenCalled();
    expect(gemini.reconocer).not.toHaveBeenCalled();
  });

  it('responde foto ilegible cuando Gemini no detecta texto y no hay EAN', async () => {
    const { service } = servicio('');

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
