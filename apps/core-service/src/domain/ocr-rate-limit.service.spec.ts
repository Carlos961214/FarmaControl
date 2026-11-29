import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error';
import { HasuraService } from '../hasura/hasura.service';
import { OcrRateLimitService } from './ocr-rate-limit.service';

function expectOnlyDeclaredVariables(
  query: string,
  variables: Record<string, unknown>,
): void {
  const operation = query.match(
    /\b(?:query|mutation|subscription)\s+\w+(?:\s*\(([^)]*)\))?/,
  );
  const declared = [
    ...(operation?.[1] ?? '').matchAll(/\$([_A-Za-z][_0-9A-Za-z]*)\s*:/g),
  ]
    .map(([, name]) => name)
    .sort();
  expect(Object.keys(variables).sort()).toEqual(declared);
}

describe('OcrRateLimitService', () => {
  it('revokes public execution and grants the function to the migration role', () => {
    const sql = readFileSync(
      resolve(
        __dirname,
        '../../../../infra/hasura/migrations/default/1760810000000_limite_compartido_ocr/up.sql',
      ),
      'utf8',
    );
    const metadata = readFileSync(
      resolve(
        __dirname,
        '../../../../infra/hasura/metadata/databases/default/functions.yaml',
      ),
      'utf8',
    );
    expect(sql).toMatch(
      /REVOKE ALL ON TABLE public\.ocr_rate_limit FROM PUBLIC/i,
    );
    expect(sql).toMatch(
      /CREATE FUNCTION public\.consume_ocr_request\(\s*p_user_id uuid,\s*p_limit integer,\s*p_window_seconds integer\s*\)\s*RETURNS SETOF public\.ocr_rate_limit/i,
    );
    expect(sql).toMatch(/allowed boolean NOT NULL/i);
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.consume_ocr_request\(uuid, integer, integer\)\s+FROM PUBLIC/i,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.consume_ocr_request\(uuid, integer, integer\)\s+TO CURRENT_USER/i,
    );
    expect(metadata).toMatch(
      /name: consume_ocr_request\s+schema: public\s+configuration:\s+exposed_as: mutation/i,
    );
  });

  it('envía la mutación exacta y solo variables declaradas, usando timeout únicamente en AbortSignal', async () => {
    const signal = new AbortController().signal;
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { consume_ocr_request: [{ allowed: true }] },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    const hasura = new HasuraService(
      new ConfigService({
        HASURA_GRAPHQL_URL: 'https://hasura.invalid/v1/graphql',
        HASURA_ADMIN_SECRET: 'test-secret',
      }),
    );
    const service = new OcrRateLimitService(hasura);

    await service.consumir('usuario-1', 2500);

    const request = fetch.mock.calls[0]?.[1];
    const serializedBody = request?.body;
    if (typeof serializedBody !== 'string') {
      throw new Error('Expected Hasura request body to be serialized JSON.');
    }
    const body = JSON.parse(serializedBody) as {
      query: string;
      variables: Record<string, unknown>;
    };
    expect(body.query.replace(/\s+/g, ' ').trim()).toBe(
      'mutation ConsumirLimiteOcr($usuarioId: uuid!, $limite: Int!, $ventanaSegundos: Int!) { consume_ocr_request(args: { p_user_id: $usuarioId, p_limit: $limite, p_window_seconds: $ventanaSegundos }) { allowed } }',
    );
    expect(body.variables).toEqual({
      usuarioId: 'usuario-1',
      limite: 20,
      ventanaSegundos: 900,
    });
    expectOnlyDeclaredVariables(body.query, body.variables);
    expect(body.variables).not.toHaveProperty('timeoutMs');
    expect(timeout).toHaveBeenCalledWith(2500);
    expect(request?.signal).toBe(signal);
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
