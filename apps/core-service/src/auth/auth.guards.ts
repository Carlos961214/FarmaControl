import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ApiError } from '../common/api-error';
import type { Rol } from '../common/types';

export interface SesionJwt {
  sub: string;
  usuario: string;
  nombre: string;
  rol: Rol;
  iat?: number;
  exp?: number;
}

export interface RequestConUsuario extends Request {
  user?: SesionJwt;
}

const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

const ROLES = 'roles';
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const publico = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (publico) return true;

    const req = context.switchToHttp().getRequest<RequestConUsuario>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new ApiError(401, 'NO_AUTENTICADO', 'Falta el token de sesión.');
    }
    try {
      req.user = await this.jwt.verifyAsync<SesionJwt>(header.slice(7));
    } catch {
      throw new ApiError(
        401,
        'TOKEN_INVALIDO',
        'La sesión venció. Ingresa de nuevo.',
      );
    }
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;

    const req = context.switchToHttp().getRequest<RequestConUsuario>();
    const rol = req.user?.rol;
    if (!rol || !roles.includes(rol)) {
      throw new ApiError(
        403,
        'SIN_PERMISO',
        'Tu rol no permite esta acción.',
      );
    }
    return true;
  }
}
