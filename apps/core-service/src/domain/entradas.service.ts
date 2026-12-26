import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { diasRestantes, esFecha } from '../common/fechas';
import { movimientoDto } from '../common/mappers';
import type { LoteRow, MovimientoRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService, MOVIMIENTO_FIELDS } from './datos.service';

export interface EntradaInput {
  /** Lo pone el teléfono: un reenvío no vuelve a sumar las cajas. */
  id?: string;
  productoId?: string;
  codigoLote?: string;
  fechaVencimiento?: string;
  cajas?: number;
  documento?: string;
}

@Injectable()
export class EntradasService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async registrar(dto: EntradaInput, usuarioId: string) {
    const repetida = await this.yaGuardada(dto.id, usuarioId);
    if (repetida) return repetida;
    try {
      return await this.guardar(dto, usuarioId);
    } catch (e) {
      // Dos envíos a la vez de la misma entrada: gana uno y el otro responde con ese
      const otra = await this.yaGuardada(dto.id, usuarioId);
      if (otra) return otra;
      throw e;
    }
  }

  private async yaGuardada(id: string | undefined, usuarioId: string) {
    if (!id) return null;
    const data = await this.hasura.query<{ movimiento: MovimientoRow[] }>(
      `query EntradaRepetida($id: uuid!) {
        movimiento(where: { id: { _eq: $id } }) { ${MOVIMIENTO_FIELDS} }
      }`,
      { id },
    );
    const mov = data.movimiento?.find((m) => m.id === id);
    if (!mov) return null;
    if (mov.usuario_id !== usuarioId || mov.tipo !== 'entrada') {
      throw new ApiError(409, 'ENTRADA_REPETIDA', 'Esa entrada ya existe.');
    }
    return movimientoDto(mov);
  }

  private async guardar(dto: EntradaInput, usuarioId: string) {
    if (!dto.productoId) {
      throw new ApiError(422, 'PRODUCTO_REQUERIDO', 'Elige el producto.');
    }
    const producto = await this.datos.productoPorId(dto.productoId);
    if (!producto) {
      throw new ApiError(
        404,
        'PRODUCTO_NO_ENCONTRADO',
        'El producto no existe.',
      );
    }
    if (!producto.activo) {
      throw new ApiError(
        409,
        'PRODUCTO_INACTIVO',
        'El producto está desactivado.',
      );
    }
    const cajas = Number(dto.cajas);
    if (!Number.isInteger(cajas) || cajas <= 0) {
      throw new ApiError(
        422,
        'CAJAS_INVALIDAS',
        'La cantidad debe ser un entero mayor que cero.',
      );
    }
    const fecha = (dto.fechaVencimiento ?? '').slice(0, 10);
    if (!esFecha(fecha)) {
      throw new ApiError(
        422,
        'FECHA_INVALIDA',
        'Indica la fecha de vencimiento.',
      );
    }
    const config = await this.datos.configuracion();
    if (diasRestantes(fecha) <= config.dias_cuarentena) {
      throw new ApiError(
        409,
        'LOTE_POR_VENCER',
        `No se reciben lotes a ${config.dias_cuarentena} días o menos de vencer.`,
      );
    }
    const codigo = (dto.codigoLote ?? '').trim().toUpperCase();
    if (!codigo) {
      throw new ApiError(422, 'LOTE_REQUERIDO', 'Escribe el código del lote.');
    }

    const existentes = await this.hasura.query<{ lote: LoteRow[] }>(
      `query LoteExistente($productoId: uuid!, $codigo: String!) {
        lote(where: { producto_id: { _eq: $productoId }, codigo: { _eq: $codigo } }, limit: 1) {
          id producto_id codigo fecha_vencimiento cantidad estado
          cuarentena_desde separado_en separado_por retenido
        }
      }`,
      { productoId: producto.id, codigo },
    );
    const existente = existentes.lote[0];
    if (existente && existente.fecha_vencimiento !== fecha) {
      throw new ApiError(
        409,
        'LOTE_FECHA_DISTINTA',
        `El lote ${codigo} ya existe con otro vencimiento. Revisa la caja.`,
      );
    }
    if (
      existente &&
      (existente.estado === 'vencido' || existente.estado === 'devuelto')
    ) {
      throw new ApiError(
        409,
        'LOTE_NO_DISPONIBLE',
        'Ese lote ya fue dado de baja; registra un lote nuevo.',
      );
    }

    const movimientoId = dto.id || randomUUID();
    const documento = dto.documento?.trim() || null;
    let saldo: number;

    if (existente) {
      saldo = existente.cantidad + cajas;
      const estado =
        existente.estado === 'agotado' ? 'disponible' : existente.estado;
      await this.hasura.mutate(
        `mutation Entrada($loteId: uuid!, $cajas: Int!, $estado: String!, $mov: movimiento_insert_input!) {
          update_lote_by_pk(
            pk_columns: { id: $loteId },
            _inc: { cantidad: $cajas },
            _set: { estado: $estado }
          ) { id cantidad }
          insert_movimiento_one(object: $mov) { id }
        }`,
        {
          loteId: existente.id,
          cajas,
          estado,
          mov: {
            id: movimientoId,
            tipo: 'entrada',
            lote_id: existente.id,
            cantidad: cajas,
            saldo_lote: saldo,
            documento,
            motivo: 'Recepción',
            usuario_id: usuarioId,
          },
        },
      );
    } else {
      saldo = cajas;
      const loteId = randomUUID();
      await this.hasura.mutate(
        `mutation Entrada($lote: lote_insert_input!, $mov: movimiento_insert_input!) {
          insert_lote_one(object: $lote) { id }
          insert_movimiento_one(object: $mov) { id }
        }`,
        {
          lote: {
            id: loteId,
            producto_id: producto.id,
            codigo,
            fecha_vencimiento: fecha,
            cantidad: cajas,
            estado: 'disponible',
          },
          mov: {
            id: movimientoId,
            tipo: 'entrada',
            lote_id: loteId,
            cantidad: cajas,
            saldo_lote: saldo,
            documento,
            motivo: 'Recepción',
            usuario_id: usuarioId,
          },
        },
      );
    }

    await this.datos.sincronizarAvisosStock();
    const mov = await this.hasura.query<{ movimiento: MovimientoRow[] }>(
      `query Movimiento($id: uuid!) {
        movimiento(where: { id: { _eq: $id } }) { ${MOVIMIENTO_FIELDS} }
      }`,
      { id: movimientoId },
    );
    return movimientoDto(mov.movimiento[0]);
  }
}
