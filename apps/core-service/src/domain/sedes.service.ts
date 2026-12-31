import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { HasuraService } from '../hasura/hasura.service';

interface SedeRow {
  id: string;
  nombre: string;
  activa: boolean;
  usuarios: { usuario_id: string }[];
}

@Injectable()
export class SedesService {
  constructor(private readonly hasura: HasuraService) {}

  async listar() {
    const data = await this.hasura.query<{ sede: SedeRow[] }>(
      `query Sedes { sede(order_by: { creada_en: asc }) { id nombre activa usuarios { usuario_id } } }`,
    );
    return data.sede.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      activa: s.activa,
      usuarios: s.usuarios.map((u) => u.usuario_id),
    }));
  }

  private nombreValido(
    valor: unknown,
    sedes: { id: string; nombre: string }[],
    id?: string,
  ) {
    const nombre = typeof valor === 'string' ? valor.trim() : '';
    if (!nombre || nombre.length > 60) {
      throw new ApiError(
        400,
        'DATOS_INVALIDOS',
        'Escribe el nombre de la sede (máximo 60 letras).',
      );
    }
    if (
      sedes.some(
        (s) => s.id !== id && s.nombre.toLowerCase() === nombre.toLowerCase(),
      )
    ) {
      throw new ApiError(
        409,
        'SEDE_REPETIDA',
        'Ya hay una sede con ese nombre.',
      );
    }
    return nombre;
  }

  async crear(dto: { nombre?: string }) {
    const nombre = this.nombreValido(dto.nombre, await this.listar());
    await this.hasura.mutate(
      `mutation Crear($nombre: String!) { insert_sede_one(object: { nombre: $nombre }) { id } }`,
      { nombre },
    );
    return this.listar();
  }

  async editar(id: string, dto: { nombre?: string; activa?: boolean }) {
    const sedes = await this.listar();
    const sede = sedes.find((s) => s.id === id);
    if (!sede) throw new ApiError(404, 'NO_ENCONTRADO', 'Esa sede no existe.');
    const cambios: { nombre?: string; activa?: boolean } = {};
    if (dto.nombre !== undefined)
      cambios.nombre = this.nombreValido(dto.nombre, sedes, id);
    if (typeof dto.activa === 'boolean') {
      if (!dto.activa) {
        const otras = sedes.filter((s) => s.activa && s.id !== id);
        const solos = sede.usuarios.filter(
          (u) => !otras.some((s) => s.usuarios.includes(u)),
        );
        if (!otras.length || solos.length) {
          throw new ApiError(
            409,
            'SEDE_EN_USO',
            'Antes de desactivarla, asigna otra sede a quienes solo trabajan en esta.',
          );
        }
      }
      cambios.activa = dto.activa;
    }
    await this.hasura.mutate(
      `mutation Editar($id: uuid!, $cambios: sede_set_input!) { update_sede_by_pk(pk_columns: { id: $id }, _set: $cambios) { id } }`,
      { id, cambios },
    );
    return this.listar();
  }

  /** Reemplaza las sedes en las que puede trabajar una persona. */
  async asignar(usuarioId: string, dto: { sedes?: string[] }) {
    const sedes = await this.listar();
    const pedidas = [...new Set(Array.isArray(dto.sedes) ? dto.sedes : [])];
    if (
      !pedidas.length ||
      pedidas.some((p) => !sedes.some((s) => s.id === p && s.activa))
    ) {
      throw new ApiError(
        400,
        'DATOS_INVALIDOS',
        'Elige al menos una sede activa.',
      );
    }
    // En una sola mutación Hasura aplica todo o nada
    await this.hasura.mutate(
      `mutation Asignar($usuario: uuid!, $filas: [usuario_sede_insert_input!]!) {
        delete_usuario_sede(where: { usuario_id: { _eq: $usuario } }) { affected_rows }
        insert_usuario_sede(objects: $filas) { affected_rows }
      }`,
      {
        usuario: usuarioId,
        filas: pedidas.map((sede_id) => ({ usuario_id: usuarioId, sede_id })),
      },
    );
    return this.listar();
  }
}
