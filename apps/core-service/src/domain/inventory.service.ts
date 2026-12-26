import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { inicioDia, sumarDias } from '../common/fechas';
import {
  configuracionDto,
  loteDto,
  movimientoDto,
  num,
  productoDto,
} from '../common/mappers';
import type { LoteRow, MovimientoRow, TipoMovimiento } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService, MOVIMIENTO_FIELDS } from './datos.service';

export const MOTIVOS_AJUSTE: Record<string, string> = {
  faltante_conteo: 'Faltante en conteo físico',
  caja_danada: 'Caja dañada',
  error_registro: 'Error de registro',
  sobrante_conteo: 'Sobrante en conteo físico',
  error_facturacion: 'Error de facturación',
  error_ingreso: 'Error de ingreso',
  sin_explicacion: 'Sin explicación',
};

import { codigosDe } from '../common/ean';

@Injectable()
export class InventoryService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async inventario(
    q?: string,
    filtro: 'todos' | 'con_aviso' | 'en_cuarentena' = 'todos',
  ) {
    const config = await this.datos.configuracion();
    let productos = await this.datos.productos({ activo: { _eq: true } });

    if (q?.trim()) {
      const t = q.trim().toLowerCase();
      productos = productos.filter(
        (p) =>
          p.nombre_comercial.toLowerCase().includes(t) ||
          codigosDe(p).some((e) => e.includes(t)) ||
          (p.principios ?? []).some((x) =>
            x.principio_activo.nombre.toLowerCase().includes(t),
          ) ||
          (p.lotes ?? []).some((l) => l.codigo.toLowerCase().includes(t)),
      );
    }

    const dto = productos.map((p) => productoDto(p, config));
    const filtrados =
      filtro === 'con_aviso'
        ? dto.filter((p) => p.lotes.some((l) => l.aviso && l.cantidad > 0))
        : filtro === 'en_cuarentena'
          ? dto.filter((p) =>
              p.lotes.some(
                (l) =>
                  (l.estado === 'cuarentena' || l.estado === 'vencido') &&
                  l.cantidad > 0,
              ),
            )
          : dto;

    return {
      totalCajas: filtrados.reduce((s, p) => s + p.stock.total, 0),
      productos: filtrados,
    };
  }

  async kardex(
    productoId: string,
    desde: string,
    hasta: string,
    loteId?: string,
  ) {
    if (!desde || !hasta) {
      throw new ApiError(
        422,
        'FECHAS_REQUERIDAS',
        'Indica el rango de fechas (desde y hasta).',
      );
    }
    const producto = await this.datos.productoPorId(productoId);
    if (!producto) {
      throw new ApiError(
        404,
        'PRODUCTO_NO_ENCONTRADO',
        'El producto no existe.',
      );
    }
    const ids = loteId
      ? (producto.lotes ?? []).filter((l) => l.id === loteId).map((l) => l.id)
      : (producto.lotes ?? []).map((l) => l.id);
    if (!ids.length) {
      return {
        saldoInicial: 0,
        entradas: 0,
        salidas: 0,
        saldoFinal: 0,
        movimientos: [],
      };
    }

    const [antes, periodo] = await Promise.all([
      // Solo la suma: no hace falta traer años de movimientos para el saldo inicial
      this.hasura.query<{
        movimiento_aggregate: {
          aggregate: { sum: { cantidad: number | null } };
        };
      }>(
        `query Antes($ids: [uuid!]!, $desde: timestamptz!) {
          movimiento_aggregate(where: { lote_id: { _in: $ids }, fecha: { _lt: $desde } }) {
            aggregate { sum { cantidad } }
          }
        }`,
        { ids, desde: inicioDia(desde) },
      ),
      this.hasura.query<{ movimiento: MovimientoRow[] }>(
        `query Periodo($ids: [uuid!]!, $desde: timestamptz!, $hasta: timestamptz!) {
          movimiento(
            where: { lote_id: { _in: $ids }, fecha: { _gte: $desde, _lt: $hasta } },
            order_by: { fecha: asc }
          ) { ${MOVIMIENTO_FIELDS} }
        }`,
        { ids, desde: inicioDia(desde), hasta: inicioDia(sumarDias(hasta, 1)) },
      ),
    ]);

    const saldoInicial = num(antes.movimiento_aggregate.aggregate.sum.cantidad);
    const entradas = periodo.movimiento
      .filter((m) => m.cantidad > 0)
      .reduce((s, m) => s + m.cantidad, 0);
    const salidas = periodo.movimiento
      .filter((m) => m.cantidad < 0)
      .reduce((s, m) => s - m.cantidad, 0);

    return {
      saldoInicial,
      entradas,
      salidas,
      saldoFinal: saldoInicial + entradas - salidas,
      movimientos: periodo.movimiento.map(movimientoDto),
    };
  }

  async historial(params: {
    productoId?: string;
    usuarioId?: string;
    tipo?: TipoMovimiento;
    desde?: string;
    hasta?: string;
    pagina?: number;
  }) {
    const pagina = Math.max(1, Number(params.pagina ?? 1));
    const porPagina = 50;
    const where: Record<string, unknown> = {};
    if (params.productoId) {
      where.lote = { producto_id: { _eq: params.productoId } };
    }
    if (params.usuarioId) where.usuario_id = { _eq: params.usuarioId };
    if (params.tipo) where.tipo = { _eq: params.tipo };
    if (params.desde || params.hasta) {
      const fecha: Record<string, unknown> = {};
      if (params.desde) fecha._gte = inicioDia(params.desde);
      if (params.hasta) fecha._lt = inicioDia(sumarDias(params.hasta, 1));
      where.fecha = fecha;
    }

    const [items, agregados] = await Promise.all([
      this.hasura.query<{ movimiento: MovimientoRow[] }>(
        `query Historial($where: movimiento_bool_exp!, $limit: Int!, $offset: Int!) {
          movimiento(where: $where, order_by: { fecha: desc }, limit: $limit, offset: $offset) {
            ${MOVIMIENTO_FIELDS}
          }
        }`,
        { where, limit: porPagina, offset: (pagina - 1) * porPagina },
      ),
      this.hasura.query<{
        total: { aggregate: { count: number } };
        entradas: { aggregate: { sum: { cantidad: number | null } } };
        salidas: { aggregate: { sum: { cantidad: number | null } } };
        ajustes: { aggregate: { sum: { cantidad: number | null } } };
        devoluciones: { aggregate: { sum: { cantidad: number | null } } };
      }>(
        `query Totales($where: movimiento_bool_exp!) {
          total: movimiento_aggregate(where: $where) { aggregate { count } }
          entradas: movimiento_aggregate(where: { _and: [$where, { tipo: { _eq: "entrada" } }] }) {
            aggregate { sum { cantidad } }
          }
          salidas: movimiento_aggregate(where: { _and: [$where, { tipo: { _eq: "salida" } }] }) {
            aggregate { sum { cantidad } }
          }
          ajustes: movimiento_aggregate(where: { _and: [$where, { tipo: { _eq: "ajuste" } }] }) {
            aggregate { sum { cantidad } }
          }
          devoluciones: movimiento_aggregate(where: { _and: [$where, { tipo: { _eq: "devolucion" } }] }) {
            aggregate { sum { cantidad } }
          }
        }`,
        { where },
      ),
    ]);

    return {
      entradas: num(agregados.entradas.aggregate.sum.cantidad),
      salidas: num(agregados.salidas.aggregate.sum.cantidad),
      ajustes: num(agregados.ajustes.aggregate.sum.cantidad),
      devoluciones: num(agregados.devoluciones.aggregate.sum.cantidad),
      total: agregados.total.aggregate.count,
      porPagina,
      items: items.movimiento.map(movimientoDto),
    };
  }

  async hojaConteo() {
    const config = await this.datos.configuracion();
    const data = await this.hasura.query<{
      lote: LoteRow[];
      faltante: { lote_id: string }[];
    }>(
      `query Conteo {
        lote(
          where: { estado: { _eq: "disponible" } },
          order_by: { fecha_vencimiento: asc }
        ) {
          id producto_id codigo fecha_vencimiento cantidad estado
          cuarentena_desde separado_en separado_por retenido
          producto { id nombre_comercial stock_minimo }
        }
        faltante(where: { estado: { _eq: "abierto" } }) { lote_id }
      }`,
    );
    const abiertos = new Set(data.faltante.map((f) => f.lote_id));
    return data.lote
      .filter((l) => l.cantidad > 0 || l.retenido)
      .map((l) => ({
        ...loteDto(l, configuracionDto(config), l.producto?.nombre_comercial),
        faltanteAbierto: abiertos.has(l.id),
      }));
  }

  async listarAjustes() {
    const data = await this.hasura.query<{ movimiento: MovimientoRow[] }>(
      `query Ajustes {
        movimiento(where: { tipo: { _eq: "ajuste" } }, order_by: { fecha: desc }, limit: 50) {
          ${MOVIMIENTO_FIELDS}
        }
      }`,
    );
    return data.movimiento.map(movimientoDto);
  }

  async registrarAjuste(
    dto: {
      loteId?: string;
      cantidad?: number;
      motivo?: string;
      soporte?: string;
    },
    usuarioId: string,
  ) {
    if (!dto.loteId) {
      throw new ApiError(422, 'LOTE_REQUERIDO', 'Elige el lote.');
    }
    const cantidad = Number(dto.cantidad);
    if (!Number.isInteger(cantidad) || cantidad === 0) {
      throw new ApiError(
        422,
        'CANTIDAD_INVALIDA',
        'La diferencia debe ser un entero distinto de cero.',
      );
    }
    if (!dto.soporte?.trim()) {
      throw new ApiError(
        422,
        'SOPORTE_REQUERIDO',
        'Escribe el soporte (acta o foto).',
      );
    }
    if (!dto.motivo || !MOTIVOS_AJUSTE[dto.motivo]) {
      throw new ApiError(422, 'MOTIVO_INVALIDO', 'Elige un motivo válido.');
    }
    const lote = await this.datos.lotePorId(dto.loteId);
    if (!lote) {
      throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe.');
    }
    const nuevoSaldo = lote.cantidad + cantidad;
    if (nuevoSaldo < 0) {
      throw new ApiError(
        409,
        'SALDO_NEGATIVO',
        'El ajuste dejaría el lote en negativo.',
      );
    }
    const ahora = new Date().toISOString();
    const movimientoId = crypto.randomUUID();
    await this.hasura.mutate(
      `mutation Ajuste($id: uuid!, $cantidad: Int!, $mov: movimiento_insert_input!, $loteId: uuid!, $ahora: timestamptz!, $usuarioId: uuid!) {
        update_lote_by_pk(
          pk_columns: { id: $id },
          _inc: { cantidad: $cantidad },
          _set: { retenido: false }
        ) { id }
        agotar: update_lote(
          where: { id: { _eq: $id }, cantidad: { _eq: 0 }, estado: { _eq: "disponible" } },
          _set: { estado: "agotado" }
        ) { affected_rows }
        reactivar: update_lote(
          where: { id: { _eq: $id }, cantidad: { _gt: 0 }, estado: { _eq: "agotado" } },
          _set: { estado: "disponible" }
        ) { affected_rows }
        update_faltante(
          where: { lote_id: { _eq: $loteId }, estado: { _eq: "abierto" } },
          _set: { estado: "resuelto", resuelto_por: $usuarioId, resuelto_en: $ahora }
        ) { affected_rows }
        insert_movimiento_one(object: $mov) { id }
        update_notificacion(
          where: { lote_id: { _eq: $loteId }, tipo: { _eq: "faltante" }, resuelta: { _eq: false } },
          _set: { resuelta: true }
        ) { affected_rows }
      }`,
      {
        id: lote.id,
        cantidad,
        loteId: lote.id,
        ahora,
        usuarioId,
        mov: {
          id: movimientoId,
          tipo: 'ajuste',
          lote_id: lote.id,
          cantidad,
          saldo_lote: nuevoSaldo,
          documento: dto.soporte.trim(),
          motivo: MOTIVOS_AJUSTE[dto.motivo],
          usuario_id: usuarioId,
        },
      },
    );

    const mov = await this.hasura.query<{ movimiento: MovimientoRow[] }>(
      `query Movimiento($id: uuid!) {
        movimiento(where: { id: { _eq: $id } }) { ${MOVIMIENTO_FIELDS} }
      }`,
      { id: movimientoId },
    );
    return movimientoDto(mov.movimiento[0]);
  }
}
