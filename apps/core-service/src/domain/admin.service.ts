import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { ApiError } from '../common/api-error';
import { configuracionDto, usuarioDto } from '../common/mappers';
import type { ConfiguracionRow, Rol, UsuarioRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import {
  CONFIGURACION_FIELDS,
  DatosService,
  USUARIO_FIELDS,
} from './datos.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async listarUsuarios() {
    const data = await this.hasura.query<{ usuario: UsuarioRow[] }>(
      `query Usuarios { usuario(order_by: { nombre: asc }) { ${USUARIO_FIELDS} correo foto } }`,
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
      throw new ApiError(409, 'USUARIO_DUPLICADO', 'Ese usuario ya existe.');
    }
    const hash = await bcrypt.hash(password, 10);
    const data = await this.hasura.mutate<{
      insert_usuario_one: UsuarioRow;
    }>(
      `mutation CrearUsuario($object: usuario_insert_input!) {
        insert_usuario_one(object: $object) {
          id nombre usuario rol activo debe_cambiar_password ultimo_ingreso creado_en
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
    // Empieza en la primera sede activa; el administrador la cambia en Equipo
    const sedes = await this.hasura.query<{ sede: { id: string }[] }>(
      `query PrimeraSede { sede(where: { activa: { _eq: true } }, order_by: { creada_en: asc }, limit: 1) { id } }`,
    );
    await this.hasura.mutate(
      `mutation AsignarSede($usuario: uuid!, $sede: uuid!) { insert_usuario_sede(objects: [{ usuario_id: $usuario, sede_id: $sede }]) { affected_rows } }`,
      { usuario: data.insert_usuario_one.id, sede: sedes.sede[0].id },
    );
    return usuarioDto(data.insert_usuario_one);
  }

  async editarUsuario(
    id: string,
    dto: {
      activo?: boolean;
      rol?: Rol;
      passwordTemporal?: string;
      correo?: string;
      foto?: string;
    },
  ) {
    const data = await this.hasura.query<{ usuario: UsuarioRow[] }>(
      `query Usuario($id: uuid!) {
        usuario(where: { id: { _eq: $id } }, limit: 1) { ${USUARIO_FIELDS} }
      }`,
      { id },
    );
    const actual = data.usuario[0];
    if (!actual) {
      throw new ApiError(404, 'USUARIO_NO_ENCONTRADO', 'El usuario no existe.');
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
    if (dto.correo !== undefined) {
      const correo = dto.correo.trim().toLowerCase();
      if (
        correo &&
        (correo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
      ) {
        throw new ApiError(
          422,
          'CORREO_INVALIDO',
          'Revisa el correo: debe verse como nombre@dominio.com.',
        );
      }
      set.correo = correo || null;
    }
    if (dto.foto !== undefined) {
      // Vacía quita la foto
      if (
        dto.foto &&
        (dto.foto.length > 80_000 ||
          !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(
            dto.foto,
          ))
      ) {
        throw new ApiError(
          422,
          'FOTO_INVALIDA',
          'La foto no es válida o pesa demasiado. Elige otra.',
        );
      }
      set.foto = dto.foto || null;
    }
    if (!Object.keys(set).length) return usuarioDto(actual);

    const res = await this.hasura.mutate<{
      update_usuario_by_pk: UsuarioRow;
    }>(
      `mutation EditarUsuario($id: uuid!, $set: usuario_set_input!) {
        update_usuario_by_pk(pk_columns: { id: $id }, _set: $set) {
          id nombre usuario rol activo debe_cambiar_password ultimo_ingreso creado_en correo foto
        }
      }`,
      { id, set },
    );
    // Restablecer la contraseña también quita el bloqueo por intentos fallidos
    if (set.password_hash) {
      await this.hasura.mutate(
        `mutation Desbloquear($id: uuid!) {
          delete_rate_limit(where: { user_id: { _eq: $id }, bucket: { _eq: "login" } }) { affected_rows }
        }`,
        { id },
      );
    }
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
    tempAmbienteMin?: number;
    tempAmbienteMax?: number;
    humedadMin?: number;
    humedadMax?: number;
    usaNevera?: boolean;
    opera24h?: boolean;
    tempNeveraMin?: number;
    tempNeveraMax?: number;
  }) {
    const actual = await this.datos.configuracion();
    const rango = (
      nombre: string,
      min: number | undefined,
      max: number | undefined,
      actualMin: string | number,
      actualMax: string | number,
      limites: [number, number],
    ) => {
      const a = Number(min ?? actualMin);
      const b = Number(max ?? actualMax);
      const ok = (x: number) =>
        Number.isFinite(x) &&
        x >= limites[0] &&
        x <= limites[1] &&
        Math.round(x * 10) === x * 10;
      if (!ok(a) || !ok(b) || a >= b) {
        throw new ApiError(
          422,
          'RANGO_AMBIENTAL_INVALIDO',
          `El rango de ${nombre} debe tener un mínimo menor que el máximo, entre ${limites[0]} y ${limites[1]}.`,
        );
      }
      return [a, b] as const;
    };
    const [tempMin, tempMax] = rango(
      'temperatura ambiente',
      dto.tempAmbienteMin,
      dto.tempAmbienteMax,
      actual.temp_ambiente_min,
      actual.temp_ambiente_max,
      [-10, 50],
    );
    const [humMin, humMax] = rango(
      'humedad relativa',
      dto.humedadMin,
      dto.humedadMax,
      actual.humedad_min,
      actual.humedad_max,
      [0, 100],
    );
    const [neveraMin, neveraMax] = rango(
      'temperatura de la nevera',
      dto.tempNeveraMin,
      dto.tempNeveraMax,
      actual.temp_nevera_min,
      actual.temp_nevera_max,
      [-30, 20],
    );
    const usaNevera =
      typeof dto.usaNevera === 'boolean' ? dto.usaNevera : actual.usa_nevera;
    const opera24h =
      typeof dto.opera24h === 'boolean' ? dto.opera24h : actual.opera_24h;
    const nombre = dto.nombreDrogueria?.trim() || actual.nombre_drogueria;
    const aviso = Number(
      dto.diasAvisoVencimiento ?? actual.dias_aviso_vencimiento,
    );
    const plazo = Number(
      dto.diasPlazoSeparacion ?? actual.dias_plazo_separacion,
    );
    const escalar = Number(dto.diasEscalarAdmin ?? actual.dias_escalar_admin);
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
          ${CONFIGURACION_FIELDS}
        }
      }`,
      {
        set: {
          nombre_drogueria: nombre,
          dias_aviso_vencimiento: aviso,
          dias_plazo_separacion: plazo,
          dias_escalar_admin: escalar,
          stock_minimo_defecto: minimo,
          temp_ambiente_min: tempMin,
          temp_ambiente_max: tempMax,
          humedad_min: humMin,
          humedad_max: humMax,
          usa_nevera: usaNevera,
          opera_24h: opera24h,
          temp_nevera_min: neveraMin,
          temp_nevera_max: neveraMax,
        },
      },
    );
    await this.datos.actualizarEstados();
    await this.datos.sincronizarAvisosStock();
    return configuracionDto(data.update_configuracion_by_pk);
  }
}
