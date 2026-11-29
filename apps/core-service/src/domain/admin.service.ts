import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { ApiError } from '../common/api-error';
import { configuracionDto, usuarioDto } from '../common/mappers';
import type { ConfiguracionRow, Rol, UsuarioRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService, USUARIO_FIELDS } from './datos.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async listarUsuarios() {
    const data = await this.hasura.query<{ usuario: UsuarioRow[] }>(
      `query Usuarios { usuario(order_by: { nombre: asc }) { ${USUARIO_FIELDS} } }`,
    );
    return data.usuario.map(usuarioDto);
  }

  async crearUsuario(dto: {
    nombre?: string;
    usuario?: string;
    rol?: Rol;
    passwordTemporal?: string;
  }) {
    const nombre = (dto.nombre ?? '').trim();
    const usuario = (dto.usuario ?? '').trim().toLowerCase();
    if (!nombre) {
      throw new ApiError(
        422,
        'NOMBRE_REQUERIDO',
        'Escribe el nombre completo.',
      );
    }
    if (!/^[a-z0-9._]{3,30}$/.test(usuario)) {
      throw new ApiError(
        422,
        'USUARIO_INVALIDO',
        'Usa de 3 a 30 letras minúsculas, números, punto o guion bajo.',
      );
    }
    if (dto.rol !== 'auxiliar' && dto.rol !== 'regente') {
      throw new ApiError(
        422,
        'ROL_INVALIDO',
        'El rol debe ser auxiliar o regente.',
      );
    }
    const password = dto.passwordTemporal ?? '';
    if (password.length < 8) {
      throw new ApiError(
        422,
        'PASSWORD_CORTA',
        'La contraseña temporal debe tener al menos 8 caracteres.',
      );
    }
    const existentes = await this.hasura.query<{
      usuario: { id: string }[];
    }>(
      `query ExisteUsuario($usuario: String!) {
        usuario(where: { usuario: { _eq: $usuario } }, limit: 1) { id }
      }`,
      { usuario },
    );
    if (existentes.usuario.length) {
      throw new ApiError(
        409,
        'USUARIO_DUPLICADO',
        'Ese usuario ya existe.',
      );
    }
    const hash = await bcrypt.hash(password, 10);
    const data = await this.hasura.mutate<{
      insert_usuario_one: UsuarioRow;
    }>(
      `mutation CrearUsuario($object: usuario_insert_input!) {
        insert_usuario_one(object: $object) {
          id nombre usuario rol activo debe_cambiar_password ultimo_ingreso
        }
      }`,
      {
        object: {
          nombre,
          usuario,
          rol: dto.rol,
          password_hash: hash,
          activo: true,
          debe_cambiar_password: true,
        },
      },
    );
    return usuarioDto(data.insert_usuario_one);
  }

  async editarUsuario(
    id: string,
    dto: { activo?: boolean; rol?: Rol; passwordTemporal?: string },
  ) {
    const data = await this.hasura.query<{ usuario: UsuarioRow[] }>(
      `query Usuario($id: uuid!) {
        usuario(where: { id: { _eq: $id } }, limit: 1) { ${USUARIO_FIELDS} }
      }`,
      { id },
    );
    const actual = data.usuario[0];
    if (!actual) {
      throw new ApiError(
        404,
        'USUARIO_NO_ENCONTRADO',
        'El usuario no existe.',
      );
    }
    const set: Record<string, unknown> = {};
    if (dto.activo !== undefined) {
      if (actual.rol === 'administrador' && !dto.activo) {
        throw new ApiError(
          409,
          'UN_ADMINISTRADOR',
          'No puedes desactivar al único administrador.',
        );
      }
      set.activo = dto.activo;
    }
    if (dto.rol !== undefined) {
      if (actual.rol === 'administrador') {
        throw new ApiError(
          409,
          'UN_ADMINISTRADOR',
          'No puedes cambiar el rol del administrador.',
        );
      }
      if (dto.rol !== 'auxiliar' && dto.rol !== 'regente') {
        throw new ApiError(
          422,
          'ROL_INVALIDO',
          'El rol debe ser auxiliar o regente.',
        );
      }
      set.rol = dto.rol;
    }
    if (dto.passwordTemporal !== undefined) {
      if (dto.passwordTemporal.length < 8) {
        throw new ApiError(
          422,
          'PASSWORD_CORTA',
          'La contraseña temporal debe tener al menos 8 caracteres.',
        );
      }
      set.password_hash = await bcrypt.hash(dto.passwordTemporal, 10);
      set.debe_cambiar_password = true;
    }
    if (!Object.keys(set).length) return usuarioDto(actual);

    const res = await this.hasura.mutate<{
      update_usuario_by_pk: UsuarioRow;
    }>(
      `mutation EditarUsuario($id: uuid!, $set: usuario_set_input!) {
        update_usuario_by_pk(pk_columns: { id: $id }, _set: $set) {
          id nombre usuario rol activo debe_cambiar_password ultimo_ingreso
        }
      }`,
      { id, set },
    );
    return usuarioDto(res.update_usuario_by_pk);
  }

  async obtenerConfiguracion() {
    const config = await this.datos.configuracion();
    return configuracionDto(config);
  }

  async guardarConfiguracion(dto: {
    nombreDrogueria?: string;
    diasAvisoVencimiento?: number;
    diasPlazoSeparacion?: number;
    diasEscalarAdmin?: number;
    stockMinimoDefecto?: number;
  }) {
    const actual = await this.datos.configuracion();
    const nombre =
      dto.nombreDrogueria?.trim() || actual.nombre_drogueria;
    const aviso = Number(
      dto.diasAvisoVencimiento ?? actual.dias_aviso_vencimiento,
    );
    const plazo = Number(
      dto.diasPlazoSeparacion ?? actual.dias_plazo_separacion,
    );
    const escalar = Number(
      dto.diasEscalarAdmin ?? actual.dias_escalar_admin,
    );
    const minimo = Number(
      dto.stockMinimoDefecto ?? actual.stock_minimo_defecto,
    );

    if (!Number.isInteger(aviso) || aviso <= 30) {
      throw new ApiError(
        422,
        'AVISO_INVALIDO',
        'El aviso debe ser mayor que los 30 días de cuarentena.',
      );
    }
    if (!Number.isInteger(plazo) || plazo < 1) {
      throw new ApiError(
        422,
        'PLAZO_INVALIDO',
        'El plazo de separación mínimo es 1 día.',
      );
    }
    if (!Number.isInteger(escalar) || escalar < 1 || escalar > 30) {
      throw new ApiError(
        422,
        'ESCALADO_INVALIDO',
        'El plazo para escalar al administrador debe estar entre 1 y 30 días.',
      );
    }
    if (!Number.isInteger(minimo) || minimo < 0) {
      throw new ApiError(
        422,
        'STOCK_MINIMO_INVALIDO',
        'El stock mínimo no puede ser negativo.',
      );
    }

    const data = await this.hasura.mutate<{
      update_configuracion_by_pk: ConfiguracionRow;
    }>(
      `mutation Configuracion($set: configuracion_set_input!) {
        update_configuracion_by_pk(pk_columns: { id: 1 }, _set: $set) {
          id nombre_drogueria dias_aviso_vencimiento dias_cuarentena
          dias_plazo_separacion dias_escalar_admin stock_minimo_defecto
        }
      }`,
      {
        set: {
          nombre_drogueria: nombre,
          dias_aviso_vencimiento: aviso,
          dias_plazo_separacion: plazo,
          dias_escalar_admin: escalar,
          stock_minimo_defecto: minimo,
        },
      },
    );
    await this.datos.actualizarEstados();
    await this.datos.sincronizarAvisosStock();
    return configuracionDto(data.update_configuracion_by_pk);
  }
}
