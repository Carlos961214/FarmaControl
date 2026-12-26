import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ApiError } from '../common/api-error';
import { usuarioDto } from '../common/mappers';
import type { UsuarioRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import type { SesionJwt } from './auth.guards';

interface LoginRow {
  usuario: UsuarioRow[];
}

@Injectable()
export class AuthService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(usuario: string, password: string, recordar = false) {
    const login = (usuario ?? '').trim().toLowerCase();
    if (!login || !password) {
      throw new ApiError(
        422,
        'DATOS_INCOMPLETOS',
        'Escribe tu usuario y contraseña.',
      );
    }

    const data = await this.hasura.query<LoginRow>(
      `query Login($usuario: String!) {
        usuario(where: { usuario: { _eq: $usuario } }, limit: 1) {
          id nombre usuario password_hash rol activo debe_cambiar_password ultimo_ingreso
        }
      }`,
      { usuario: login },
    );
    const row = data.usuario[0];
    if (!row || !row.activo) {
      throw new ApiError(
        401,
        'CREDENCIALES_INVALIDAS',
        'Usuario o contraseña incorrectos.',
      );
    }
    const ok = await bcrypt.compare(password, row.password_hash ?? '');
    if (!ok) {
      throw new ApiError(
        401,
        'CREDENCIALES_INVALIDAS',
        'Usuario o contraseña incorrectos.',
      );
    }

    const ahora = new Date().toISOString();
    await this.hasura.query(
      `mutation UltimoIngreso($usuarioId: uuid!, $ahora: timestamptz!) {
        update_usuario_by_pk(pk_columns: { id: $usuarioId }, _set: { ultimo_ingreso: $ahora }) { id }
      }`,
      { usuarioId: row.id, ahora },
    );

    const payload: SesionJwt = {
      sub: row.id,
      usuario: row.usuario,
      nombre: row.nombre,
      rol: row.rol,
    };
    return {
      // «Recordarme» en un equipo propio: 7 días; si no, una jornada (8 h)
      accessToken: await this.jwt.signAsync(payload, {
        expiresIn: recordar ? '7d' : '8h',
      }),
      recordar,
      usuario: usuarioDto({ ...row, ultimo_ingreso: ahora }),
    };
  }

  async me(usuarioId: string) {
    const data = await this.hasura.query<LoginRow>(
      `query Me($id: uuid!) {
        usuario(where: { id: { _eq: $id } }, limit: 1) {
          id nombre usuario rol activo debe_cambiar_password ultimo_ingreso
        }
      }`,
      { id: usuarioId },
    );
    const row = data.usuario[0];
    if (!row) {
      throw new ApiError(404, 'USUARIO_NO_ENCONTRADO', 'El usuario no existe.');
    }
    return usuarioDto(row);
  }

  async cambiarPassword(
    usuarioId: string,
    actual: string,
    nueva: string,
  ): Promise<void> {
    if (!actual || !nueva) {
      throw new ApiError(
        422,
        'DATOS_INCOMPLETOS',
        'Escribe la contraseña actual y la nueva.',
      );
    }
    if (nueva.length < 8) {
      throw new ApiError(
        422,
        'PASSWORD_CORTA',
        'La contraseña nueva debe tener al menos 8 caracteres.',
      );
    }
    if (nueva === actual) {
      throw new ApiError(
        422,
        'PASSWORD_REPETIDA',
        'La contraseña nueva debe ser distinta de la actual.',
      );
    }
    const data = await this.hasura.query<{
      usuario: { password_hash: string }[];
    }>(
      `query Password($id: uuid!) {
        usuario(where: { id: { _eq: $id } }, limit: 1) { password_hash }
      }`,
      { id: usuarioId },
    );
    const row = data.usuario[0];
    if (!row || !(await bcrypt.compare(actual, row.password_hash))) {
      throw new ApiError(
        422,
        'PASSWORD_ACTUAL_INVALIDA',
        'La contraseña actual no coincide.',
      );
    }
    const hash = await bcrypt.hash(nueva, 10);
    await this.hasura.query(
      `mutation CambiarPassword($id: uuid!, $hash: String!) {
        update_usuario_by_pk(
          pk_columns: { id: $id },
          _set: { password_hash: $hash, debe_cambiar_password: false }
        ) { id }
      }`,
      { id: usuarioId, hash },
    );
  }

  /** Hash de desarrollo usado por el seed y por la creación de usuarios. */
  async hashPassword(password: string): Promise<string> {
    const rondas = Number(this.config.get('BCRYPT_ROUNDS') ?? 10);
    return bcrypt.hash(password, rondas);
  }
}
