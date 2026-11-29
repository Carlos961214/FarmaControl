import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestConUsuario, SesionJwt } from './auth.guards';

export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SesionJwt => {
    const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
    return req.user as SesionJwt;
  },
);
