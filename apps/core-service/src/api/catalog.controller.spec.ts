import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../common/api-error';
import { RolesGuard } from '../auth/auth.guards';
import { CatalogController } from './catalog.controller';

describe('CatalogController photo-analysis access', () => {
  const guard = new RolesGuard(new Reflector());
  const handler = Object.getOwnPropertyDescriptor(
    CatalogController.prototype,
    'analizarFotos',
  )?.value as CatalogController['analizarFotos'];

  function context(rol: string): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => CatalogController,
      switchToHttp: () => ({ getRequest: () => ({ user: { rol } }) }),
    } as unknown as ExecutionContext;
  }

  it.each(['regente', 'administrador'])('permite el rol %s', (rol) => {
    expect(guard.canActivate(context(rol))).toBe(true);
  });

  it('deniega auxiliar', () => {
    let error: unknown;
    try {
      guard.canActivate(context('auxiliar'));
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ApiError);
    if (error instanceof ApiError) {
      expect(error.codigo).toBe('SIN_PERMISO');
      expect(error.statusCode).toBe(403);
    }
  });
});
