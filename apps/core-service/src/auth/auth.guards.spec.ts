import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import { ApiError } from '../common/api-error';
import type { HasuraService } from '../hasura/hasura.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './auth.guards';

describe('JwtAuthGuard con contraseña temporal', () => {
  let temporal = true;
  const jwt = {
    verifyAsync: () => Promise.resolve({ sub: 'u1', rol: 'auxiliar' }),
  } as unknown as JwtService;
  const hasura = {
    query: () =>
      Promise.resolve({
        usuario_by_pk: {
          activo: true,
          rol: 'auxiliar',
          debe_cambiar_password: temporal,
        },
      }),
  } as unknown as HasuraService;
  const guard = new JwtAuthGuard(jwt, new Reflector(), hasura);

  const metodo = (nombre: keyof AuthController) =>
    Object.getOwnPropertyDescriptor(AuthController.prototype, nombre)
      ?.value as () => unknown;
  const contexto = (handler: () => unknown) =>
    ({
      getHandler: () => handler,
      getClass: () => AuthController,
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: 'Bearer x' } }),
      }),
    }) as unknown as ExecutionContext;
  const otraRuta = () => undefined;

  it('solo deja consultar la sesión y cambiar la contraseña', async () => {
    temporal = true;
    await expect(guard.canActivate(contexto(metodo('me')))).resolves.toBe(true);
    await expect(
      guard.canActivate(contexto(metodo('cambiarPassword'))),
    ).resolves.toBe(true);
    await expect(guard.canActivate(contexto(otraRuta))).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it('abre el resto apenas se cambia, sin esperar el caché', async () => {
    temporal = true;
    await expect(guard.canActivate(contexto(otraRuta))).rejects.toBeInstanceOf(
      ApiError,
    );
    temporal = false;
    await expect(guard.canActivate(contexto(otraRuta))).resolves.toBe(true);
  });
});
