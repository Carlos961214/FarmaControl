import * as bcrypt from 'bcryptjs';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { HasuraService } from '../hasura/hasura.service';
import { AuthService, INTENTOS_LOGIN } from './auth.service';

describe('AuthService.login: aviso de intentos', () => {
  const hash = bcrypt.hashSync('correcta-123', 4);
  let intentos = 0;
  const hasura = {
    query: () =>
      Promise.resolve({
        usuario: [{ id: 'u1', activo: true, password_hash: hash }],
      }),
    mutate: () =>
      Promise.resolve({
        consume_rate_limit: [
          {
            allowed: intentos <= INTENTOS_LOGIN,
            request_count: intentos,
            window_started_at: new Date(Date.now() - 5 * 60_000).toISOString(),
          },
        ],
      }),
  } as unknown as HasuraService;
  const auth = new AuthService(hasura, {} as JwtService, {} as ConfigService);

  it.each([
    [1, 'Te quedan 7 intentos.'],
    [7, 'Te queda 1 intento.'],
    [8, 'Era el último intento: espera 15 minutos.'],
    [9, 'Espera 10 minutos'],
  ])('intento %i', async (n, texto) => {
    intentos = n;
    await expect(auth.login('ana', 'mala')).rejects.toMatchObject({
      response: { mensaje: expect.stringContaining(texto) as string },
    });
  });
});
