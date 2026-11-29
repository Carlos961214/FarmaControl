import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ApiError } from '../common/api-error';
import { HasuraService } from '../hasura/hasura.service';
import { OcrRateLimitService } from './ocr-rate-limit.service';

describe('OcrRateLimitService', () => {
  it('revokes public execution and grants the function to the migration role', () => {
    const sql = readFileSync(
      resolve(
        __dirname,
        '../../../../infra/hasura/migrations/default/1760810000000_limite_compartido_ocr/up.sql',
      ),
      'utf8',
    );
    expect(sql).toMatch(
      /REVOKE ALL ON TABLE public\.ocr_rate_limit FROM PUBLIC/i,
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.consume_ocr_request\(uuid, integer, integer\)\s+FROM PUBLIC/i,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.consume_ocr_request\(uuid, integer, integer\)\s+TO CURRENT_USER/i,
    );
  });

  it('consume el límite compartido de 20 análisis por usuario en una ventana de 15 minutos', async () => {
    const mutate = jest.fn().mockResolvedValue({
      consume_ocr_request: [{ allowed: true }],
    });
    const service = new OcrRateLimitService({
      mutate,
    } as unknown as HasuraService);

    await service.consumir('usuario-1');

    expect(mutate).toHaveBeenCalledWith(
      expect.stringContaining('consume_ocr_request'),
      { usuarioId: 'usuario-1', limite: 20, ventanaSegundos: 900 },
    );
  });

  it('rechaza cuando el contador compartido indica que se excedió el límite', async () => {
    const mutate = jest.fn().mockResolvedValue({
      consume_ocr_request: [{ allowed: false }],
    });
    const service = new OcrRateLimitService({
      mutate,
    } as unknown as HasuraService);

    await expect(service.consumir('usuario-1')).rejects.toMatchObject({
      statusCode: 429,
      codigo: 'LIMITE_ANALISIS',
    });
  });

  it('permite hasta 20 análisis y rechaza el siguiente dentro de la ventana', async () => {
    let cantidad = 0;
    const mutate = jest.fn().mockImplementation(() => {
      cantidad++;
      return Promise.resolve({
        consume_ocr_request: [{ allowed: cantidad <= 20 }],
      });
    });
    const service = new OcrRateLimitService({
      mutate,
    } as unknown as HasuraService);

    for (let i = 0; i < 20; i++) await service.consumir('usuario-1');
    await expect(service.consumir('usuario-1')).rejects.toMatchObject({
      codigo: 'LIMITE_ANALISIS',
    });
    expect(mutate).toHaveBeenCalledTimes(21);
  });

  it('limita correctamente solicitudes simultáneas mediante la respuesta atómica de Hasura', async () => {
    let cantidad = 0;
    let cola: Promise<void> = Promise.resolve();
    const mutate = jest.fn(() => {
      const resultado = cola.then(() => {
        cantidad++;
        return {
          consume_ocr_request: [{ allowed: cantidad <= 20 }],
        };
      });
      cola = resultado.then(() => undefined);
      return resultado;
    });
    const service = new OcrRateLimitService({
      mutate,
    } as unknown as HasuraService);

    const resultados = await Promise.allSettled(
      Array.from({ length: 50 }, () => service.consumir('usuario-1')),
    );

    expect(
      resultados.filter((resultado) => resultado.status === 'fulfilled'),
    ).toHaveLength(20);
    expect(
      resultados.filter((resultado) => resultado.status === 'rejected'),
    ).toHaveLength(30);
    expect(mutate).toHaveBeenCalledTimes(50);
  });

  it('falla cerrado si la función compartida no existe o responde vacío', async () => {
    const mutate = jest.fn().mockResolvedValue({ consume_ocr_request: [] });
    const service = new OcrRateLimitService({
      mutate,
    } as unknown as HasuraService);
    const error = await service
      .consumir('usuario-1')
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ codigo: 'LIMITE_ANALISIS_NO_DISPONIBLE' });
  });
});
