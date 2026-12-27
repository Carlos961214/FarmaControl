import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ApiError } from '../common/api-error';
import { usuarioDto } from '../common/mappers';
import type { UsuarioRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { huellaDe, type SesionJwt } from './auth.guards';

/** Fallos seguidos permitidos antes de hacer esperar, y cuánto. */
export const INTENTOS_LOGIN = 8;
const ESPERA_LOGIN_SEGUNDOS = 15 * 60;

function avisoRestantes(restan: number | null): string {
  if (restan === null) return '';
  if (restan === 0) return ' Era el último intento: espera 15 minutos.';
  return restan === 1
    ? ' Te queda 1 intento.'
    : ` Te quedan ${restan} intentos.`;
}

/** Para usuarios que no existen: se compara igual, así la demora no delata cuáles sí existen. */
const HASH_DE_RELLENO = bcrypt.hashSync('sin-usuario', 10);
/** bcrypt solo usa los primeros 72 bytes; más largo que esto no es una contraseña. */
const MAX_PASSWORD = 200;

const texto = (v: unknown) => (typeof v === 'string' ? v : '');

interface LoginRow {
  usuario: UsuarioRow[];
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly hasura: HasuraService,
    private readonly jwt: JwtService,
  ) {}

  async login(usuario: string, password: string, recordar = false) {
    const login = texto(usuario).trim().toLowerCase();
    if (!login || !texto(password) || password.length > MAX_PASSWORD) {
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
      await bcrypt.compare(password, HASH_DE_RELLENO);
      throw new ApiError(
        401,
        'CREDENCIALES_INVALIDAS',
        'Usuario o contraseña incorrectos.',
      );
    }
    const restan = await this.contarIntento(row.id);
    const ok = await bcrypt.compare(password, row.password_hash ?? '');
    if (!ok) {
      throw new ApiError(
        401,
        'CREDENCIALES_INVALIDAS',
        `Usuario o contraseña incorrectos.${avisoRestantes(restan)}`,
      );
    }

    await this.olvidarIntentos(row.id);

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
      h: huellaDe(row.password_hash ?? ''),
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

  /**
   * Cuenta el intento en la base (vale para todas las instancias) y corta al pasarse.
   * Si el contador falla no se bloquea el ingreso de toda la droguería.
   * Devuelve cuántos intentos quedan (null si no se pudo contar).
   */
  private async contarIntento(usuarioId: string): Promise<number | null> {
    let cuenta:
      | { allowed: boolean; request_count: number; window_started_at: string }
      | undefined;
    try {
      const r = await this.hasura.mutate<{
        consume_rate_limit: NonNullable<typeof cuenta>[];
      }>(
        `mutation Intento($u: uuid!, $l: Int!, $v: Int!) {
          consume_rate_limit(args: { p_user_id: $u, p_bucket: "login", p_limit: $l, p_window_seconds: $v }) { allowed request_count window_started_at }
        }`,
        { u: usuarioId, l: INTENTOS_LOGIN, v: ESPERA_LOGIN_SEGUNDOS },
      );
      cuenta = r.consume_rate_limit?.[0];
    } catch (e) {
      this.logger.error(
        `No se pudo contar el intento de ingreso: ${String(e)}`,
      );
    }
    if (!cuenta) return null;
    if (!cuenta.allowed) {
      const libre =
        Date.parse(cuenta.window_started_at) + ESPERA_LOGIN_SEGUNDOS * 1000;
      const minutos =
        Math.max(1, Math.ceil((libre - Date.now()) / 60_000)) || 15;
      throw new ApiError(
        429,
        'DEMASIADOS_INTENTOS',
        `Demasiados intentos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} o pide al administrador que restablezca tu contraseña.`,
      );
    }
    return Math.max(0, INTENTOS_LOGIN - cuenta.request_count);
  }

  /** Al entrar bien (o restablecer la clave) la cuenta vuelve a cero. */
  async olvidarIntentos(usuarioId: string): Promise<void> {
    try {
      await this.hasura.mutate(
        `mutation Olvidar($u: uuid!) {
          delete_rate_limit(where: { user_id: { _eq: $u }, bucket: { _eq: "login" } }) { affected_rows }
        }`,
        { u: usuarioId },
      );
    } catch (e) {
      this.logger.warn(
        `No se pudo reiniciar el contador de ingreso: ${String(e)}`,
      );
    }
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

  /** Devuelve una sesión nueva: las abiertas con la clave anterior dejan de servir. */
  async cambiarPassword(
    sesion: SesionJwt,
    actual: string,
    nueva: string,
  ): Promise<{ accessToken: string }> {
    const usuarioId = sesion.sub;
    if (!texto(actual) || !texto(nueva) || nueva.length > MAX_PASSWORD) {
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
    // Misma duración que le quedaba a la sesión actual
    const resta = (sesion.exp ?? 0) - Math.floor(Date.now() / 1000);
    const payload: SesionJwt = {
      sub: sesion.sub,
      usuario: sesion.usuario,
      nombre: sesion.nombre,
      rol: sesion.rol,
      h: huellaDe(hash),
    };
    return {
      accessToken: await this.jwt.signAsync(payload, {
        expiresIn: Math.max(60, resta),
      }),
    };
  }
}
