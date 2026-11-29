import { ConfigService } from '@nestjs/config';
import { HasuraService } from './hasura.service';

describe('HasuraService request timeout', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('passes a bounded AbortSignal to Hasura when a timeout is configured', async () => {
    const signal = new AbortController().signal;
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const service = new HasuraService(
      new ConfigService({
        HASURA_GRAPHQL_URL: 'https://hasura.invalid/v1/graphql',
        HASURA_ADMIN_SECRET: 'test-secret',
      }),
    );

    await expect(
      service.query('query Test { ok }', {}, { timeoutMs: 2500 }),
    ).resolves.toEqual({ ok: true });

    expect(timeout).toHaveBeenCalledWith(2500);
    expect(fetch.mock.calls[0]?.[1]?.signal).toBe(signal);
  });
});
