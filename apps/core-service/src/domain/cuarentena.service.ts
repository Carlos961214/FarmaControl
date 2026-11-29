import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import {
  configuracionDto,
  devolucionDto,
  incidenteDto,
  loteDto,
} from '../common/mappers';
import type {
  DevolucionRow,
  IncidenteRow,
  LoteRow,
} from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService, DEVOLUCION_FIELDS, INCIDENTE_FIELDS } from './datos.service';

@Injectable()
export class CuarentenaService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async listar() {
    const [config, data] = await Promise.all([
      this.datos.configuracion(),
      this.hasura.query<{
        lote: LoteRow[];
        incidente: Pick<IncidenteRow, 'id' | 'lote_id'>[];
      }>(
        `query Cuarentena {
          lote(
            where: { estado: { _in: ["cuarentena", "vencido"] } },
            order_by: { fecha_vencimiento: asc }
          ) {
            id producto_id codigo fecha_vencimiento cantidad estado
            cuarentena_desde separado_en separado_por retenido
            producto { id nombre_comercial stock_minimo }
          }
          incidente { id lote_id }
        }`,
      ),
    ]);
    const cfg = configuracionDto(config);
    const incidentes = new Map(data.incidente.map((i) => [i.lote_id, i.id]));
    return data.lote.map((l) => ({
      ...loteDto(l, cfg, l.producto?.nombre_comercial),
      incidenteId: incidentes.get(l.id) ?? null,
    }));
  }

  async confirmarSeparacion(loteId: string, usuarioId: string) {
    const lote = await this.datos.lotePorId(loteId);
    if (!lote) {
      throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe.');
    }
    if (lote.estado !== 'cuarentena' && lote.estado !== 'vencido') {
      throw new ApiError(
        409,
        'LOTE_NO_EN_CUARENTENA',
        'El lote no está en cuarentena.',
      );
    }
    await this.hasura.mutate(
      `mutation Separar($id: uuid!, $usuarioId: uuid!, $ahora: timestamptz!) {
        update_lote_by_pk(
          pk_columns: { id: $id },
          _set: { separado_en: $ahora, separado_por: $usuarioId }
        ) { id }
        update_notificacion(
          where: { lote_id: { _eq: $id }, tipo: { _eq: "sin_separar" }, resuelta: { _eq: false } },
          _set: { resuelta: true }
        ) { affected_rows }
      }`,
      { id: loteId, usuarioId, ahora: new Date().toISOString() },
    );
  }

  async listarDevoluciones() {
    const data = await this.hasura.query<{ devolucion: DevolucionRow[] }>(
      `query Devoluciones {
        devolucion(order_by: { fecha: desc }, limit: 100) { ${DEVOLUCION_FIELDS} }
      }`,
    );
    return data.devolucion.map(devolucionDto);
  }

  async registrarDevolucion(
    dto: {
      loteId?: string;
      destino?: string;
      documentoSoporte?: string;
      cajas?: number;
    },
    usuarioId: string,
  ) {
    if (!dto.loteId) {
      throw new ApiError(422, 'LOTE_REQUERIDO', 'Elige el lote.');
    }
    const lote = await this.datos.lotePorId(dto.loteId);
    if (!lote) {
      throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe.');
    }
    if (lote.estado !== 'cuarentena' && lote.estado !== 'vencido') {
      throw new ApiError(
        409,
        'LOTE_NO_DEVOLVIBLE',
        'Solo se devuelven lotes en cuarentena o vencidos.',
      );
    }
    const destino = dto.destino === 'bodega' ? 'bodega' : 'proveedor';
    const soporte = (dto.documentoSoporte ?? '').trim();
    if (!soporte) {
      throw new ApiError(
        422,
        'SOPORTE_REQUERIDO',
        'Escribe el documento de soporte.',
      );
    }
    const cajas = Number(dto.cajas);
    if (
      !Number.isInteger(cajas) ||
      cajas <= 0 ||
      cajas > lote.cantidad
    ) {
      throw new ApiError(
        409,
        'CAJAS_EXCEDEN_SALDO',
        `Puedes devolver entre 1 y ${lote.cantidad} cajas.`,
      );
    }
    const nuevoSaldo = lote.cantidad - cajas;
    const devolucionId = randomUUID();
    const movimientoId = randomUUID();
    await this.hasura.mutate(
      `mutation Devolucion(
        $devolucion: devolucion_insert_input!,
        $loteId: uuid!,
        $saldo: Int!,
        $estado: String!,
        $mov: movimiento_insert_input!
      ) {
        insert_devolucion_one(object: $devolucion) { id }
        update_lote_by_pk(
          pk_columns: { id: $loteId },
          _set: { cantidad: $saldo, estado: $estado }
        ) { id }
        insert_movimiento_one(object: $mov) { id }
        update_notificacion(
          where: {
            lote_id: { _eq: $loteId },
            tipo: { _in: ["vencido", "sin_separar", "devolucion_pendiente"] },
            resuelta: { _eq: false }
          },
          _set: { resuelta: true }
        ) { affected_rows }
      }`,
      {
        devolucion: {
          id: devolucionId,
          lote_id: lote.id,
          destino,
          documento_soporte: soporte,
          cantidad: cajas,
          usuario_id: usuarioId,
        },
        loteId: lote.id,
        saldo: nuevoSaldo,
        estado: nuevoSaldo === 0 ? 'devuelto' : lote.estado,
        mov: {
          id: movimientoId,
          tipo: 'devolucion',
          lote_id: lote.id,
          cantidad: -cajas,
          saldo_lote: nuevoSaldo,
          documento: soporte,
          motivo: `Devolución a ${destino}`,
          usuario_id: usuarioId,
          devolucion_id: devolucionId,
        },
      },
    );

    const dev = await this.hasura.query<{ devolucion: DevolucionRow[] }>(
      `query Devolucion($id: uuid!) {
        devolucion(where: { id: { _eq: $id } }, limit: 1) { ${DEVOLUCION_FIELDS} }
      }`,
      { id: devolucionId },
    );
    return devolucionDto(dev.devolucion[0]);
  }

  async cerrarIncidente(id: string, acta: string, usuarioId: string) {
    const texto = (acta ?? '').trim();
    if (!texto) {
      throw new ApiError(
        422,
        'ACTA_REQUERIDA',
        'Escribe el número del acta.',
      );
    }
    const data = await this.hasura.query<{ incidente: IncidenteRow[] }>(
      `query Incidente($id: uuid!) {
        incidente(where: { id: { _eq: $id } }, limit: 1) {
          ${INCIDENTE_FIELDS}
        }
      }`,
      { id },
    );
    const incidente = data.incidente[0];
    if (!incidente) {
      throw new ApiError(
        404,
        'INCIDENTE_NO_ENCONTRADO',
        'El incidente no existe.',
      );
    }
    if (incidente.estado === 'cerrado') {
      throw new ApiError(
        409,
        'INCIDENTE_CERRADO',
        'El incidente ya está cerrado.',
      );
    }
    if ((incidente.lote?.cantidad ?? 0) > 0) {
      throw new ApiError(
        409,
        'LOTE_CON_SALDO',
        'Primero registra la devolución de las cajas.',
      );
    }
    await this.hasura.mutate(
      `mutation CerrarIncidente($id: uuid!, $acta: String!, $usuarioId: uuid!, $ahora: timestamptz!, $loteId: uuid!) {
        update_incidente_by_pk(
          pk_columns: { id: $id },
          _set: {
            estado: "cerrado",
            acta: $acta,
            cerrado_por: $usuarioId,
            cerrado_en: $ahora
          }
        ) { id }
        update_notificacion(
          where: { lote_id: { _eq: $loteId }, tipo: { _eq: "vencido" }, resuelta: { _eq: false } },
          _set: { resuelta: true }
        ) { affected_rows }
      }`,
      {
        id,
        acta: texto,
        usuarioId,
        ahora: new Date().toISOString(),
        loteId: incidente.lote_id,
      },
    );
  }
}
