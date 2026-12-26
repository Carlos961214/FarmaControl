import { createHash } from 'node:crypto';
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
import { HasuraService } from '../hasura/hasura.service';

/** Cada cuánto se vuelve a confirmar en la base que el usuario sigue activo y con su rol. */
const VIGENCIA_ESTADO_MS = 60 * 1000;

export interface SesionJwt {
  sub: string;
  usuario: string;
  nombre: string;
  rol: Rol;
  /** Huella de la contraseña con la que se abrió la sesión. */
  h?: string;
  iat?: number;
  exp?: number;
}

export interface RequestConUsuario extends Request {
  user?: SesionJwt;
}

const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

const PERMITE_TEMPORAL = 'permiteTemporal';
/** Rutas que se pueden usar mientras la contraseña todavía es la temporal. */
export const PermiteTemporal = () => SetMetadata(PERMITE_TEMPORAL, true);

const ROLES = 'roles';
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

/** Cambia cuando cambia la contraseña: así las sesiones abiertas antes dejan de servir. */
export const huellaDe = (passwordHash: string) =>
  createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  /** usuarioId → estado leído de la base y cuándo */
  private readonly estados = new Map<
    string,
    {
      activo: boolean;
      rol: Rol | null;
      temporal: boolean;
      huella: string;
      leido: number;
    }
  >();

  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly hasura: HasuraService,
  ) {}

  /**
   * Con sesiones de varios días, desactivar a alguien o cambiarle el rol debe surtir
   * efecto ya: se confirma en la base (con un caché corto para no consultar cada petición).
   */
  private async estado(usuarioId: string, fresco = false, ahora = Date.now()) {
    const guardado = this.estados.get(usuarioId);
    // Con contraseña temporal no se usa el caché: al cambiarla debe notarse enseguida
    if (
      !fresco &&
      guardado &&
      !guardado.temporal &&
      ahora - guardado.leido < VIGENCIA_ESTADO_MS
    )
      return guardado;
    const data = await this.hasura.query<{
      usuario_by_pk: {
        activo: boolean;
        rol: Rol;
        debe_cambiar_password: boolean;
        password_hash: string;
      } | null;
    }>(
      `query Estado($id: uuid!) { usuario_by_pk(id: $id) { activo rol debe_cambiar_password password_hash } }`,
      { id: usuarioId },
    );
    const u = data.usuario_by_pk;
    const nuevo = {
      activo: !!u?.activo,
      rol: u?.rol ?? null,
      temporal: !!u?.debe_cambiar_password,
      huella: huellaDe(u?.password_hash ?? ''),
      leido: ahora,
    };
    if (this.estados.size > 500) this.estados.clear();
    this.estados.set(usuarioId, nuevo);
    return nuevo;
  }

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
    let estado = await this.estado(req.user.sub);
    const { h } = req.user;
    // Antes de rechazar se relee la base: el caché puede ser anterior a una sesión nueva
    if (h && h !== estado.huella)
      estado = await this.estado(req.user.sub, true);
    if (!estado.activo || estado.rol !== req.user.rol) {
      throw new ApiError(
        401,
        'SESION_REVOCADA',
        estado.activo
          ? 'Tu rol cambió. Ingresa de nuevo.'
          : 'Tu usuario fue desactivado.',
      );
    }
    if (h && h !== estado.huella) {
      throw new ApiError(
        401,
        'SESION_REVOCADA',
        'La contraseña cambió. Ingresa de nuevo.',
      );
    }
    if (
      estado.temporal &&
      !this.reflector.getAllAndOverride<boolean>(PERMITE_TEMPORAL, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ApiError(
        403,
        'CAMBIO_PASSWORD_REQUERIDO',
        'Cambia tu contraseña temporal para continuar. Si no ves dónde, cierra y vuelve a abrir la app.',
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
      throw new ApiError(403, 'SIN_PERMISO', 'Tu rol no permite esta acción.');
    }
    return true;
  }
}
