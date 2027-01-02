import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import type { EstanteRow } from '../common/types';
import { exigirId } from '../common/validar';
import { HasuraService } from '../hasura/hasura.service';

export interface EstanteInput {
  nombre?: string;
  niveles?: number;
  puestos?: number;
}

/** Sin `estanteId` se quita la ubicación. */
export interface UbicacionInput {
  estanteId?: string | null;
  nivel?: number;
  puesto?: number;
}

const entre = (v: unknown, max: number) =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max;

const invalido = (mensaje: string) =>
  new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, 'DATO_INVALIDO', mensaje);

@Injectable()
export class EstantesService {
  constructor(private readonly hasura: HasuraService) {}

  async crear(dto: EstanteInput): Promise<EstanteRow> {
    const nombre = String(dto?.nombre ?? '').trim();
    if (!nombre || nombre.length > 40) {
      throw invalido('Escribe un nombre o número de máximo 40 letras.');
    }
    if (!entre(dto.niveles, 8) || !entre(dto.puestos, 8)) {
      throw invalido('Los niveles y los puestos van de 1 a 8.');
    }
    const { estante } = await this.hasura.query<{ estante: EstanteRow[] }>(
      `query Estantes { estante { nombre } }`,
    );
    if (estante.some((e) => e.nombre.toLowerCase() === nombre.toLowerCase())) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        'ESTANTE_DUPLICADO',
        'Ya hay un estante con ese nombre.',
      );
    }
    const res = await this.hasura.mutate<{ insert_estante_one: EstanteRow }>(
      `mutation CrearEstante($object: estante_insert_input!) {
        insert_estante_one(object: $object) { id nombre niveles puestos }
      }`,
      { object: { nombre, niveles: dto.niveles, puestos: dto.puestos } },
    );
    return res.insert_estante_one;
  }

  /** La base deja sin estante a sus productos. */
  async eliminar(id: string) {
    await this.hasura.mutate(
      `mutation EliminarEstante($id: uuid!) { delete_estante_by_pk(id: $id) { id } }`,
      { id },
    );
    return { ok: true };
  }

  async ubicar(productoId: string, dto: UbicacionInput) {
    let cambios = {
      estante_id: null as string | null,
      nivel: null as number | null,
      puesto: null as number | null,
    };
    if (dto?.estanteId) {
      exigirId(dto.estanteId);
      const { estante } = await this.hasura.query<{ estante: EstanteRow[] }>(
        `query Estante($id: uuid!) {
          estante(where: { id: { _eq: $id } }) { id nombre niveles puestos }
        }`,
        { id: dto.estanteId },
      );
      const e = estante[0];
      if (!e) throw invalido('Ese estante ya no existe.');
      if (!entre(dto.nivel, e.niveles) || !entre(dto.puesto, e.puestos)) {
        throw invalido('Ese puesto no existe en el estante.');
      }
      cambios = { estante_id: e.id, nivel: dto.nivel!, puesto: dto.puesto! };
    }
    const res = await this.hasura.mutate<{
      update_producto_by_pk: { id: string } | null;
    }>(
      `mutation Ubicar($id: uuid!, $cambios: producto_set_input!) {
        update_producto_by_pk(pk_columns: { id: $id }, _set: $cambios) { id }
      }`,
      { id: productoId, cambios },
    );
    if (!res.update_producto_by_pk) {
      throw new ApiError(
        HttpStatus.NOT_FOUND,
        'NO_ENCONTRADO',
        'Ese producto ya no existe.',
      );
    }
    return { ok: true };
  }
}
