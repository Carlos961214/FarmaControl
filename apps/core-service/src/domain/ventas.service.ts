import { randomUUID } from 'node:crypto';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { hoyISO, inicioDia, sumarDias } from '../common/fechas';
import {
  configuracionDto,
  loteDto,
  num,
  productoDto,
  ventaDto,
} from '../common/mappers';
import type { LoteRow, ProductoRow, VentaRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService, VENTA_FIELDS } from './datos.service';
import { asignarFefo, lotesVendiblesFefo } from './fefo';
import { validarFormula, type FormulaInput } from './formula';

const MEDIOS_PAGO = ['efectivo', 'tarjeta', 'transferencia'] as const;
const MOTIVO_SALIDA = 'Dispensación';

interface RespuestaVenta {
  insert_venta_one?: { usuario?: { id: string; nombre: string } | null };
}

interface ItemVenta {
  productoId: string;
  cantidad: number;
}

import { tieneEan } from '../common/ean';

@Injectable()
export class VentasService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async escanear(ean: string, cantidadEnCarrito = 0) {
    const codigo = (ean ?? '').trim();
    if (!codigo) {
      throw new ApiError(422, 'EAN_REQUERIDO', 'Lee o escribe un código.');
    }
    let producto = await this.datos.productoPorEan(codigo);
    if (!producto || !producto.activo) {
      const activos = await this.datos.productos({ activo: { _eq: true } });
      producto = activos.find((p) => tieneEan(p, codigo)) ?? null;
    }
    if (!producto) {
      throw new ApiError(
        404,
        'PRODUCTO_NO_ENCONTRADO',
        'Este código no está en el catálogo. Aparta la caja y avísale al regente.',
      );
    }
    if (!producto.a_la_venta) {
      throw new ApiError(
        409,
        'PRODUCTO_APAGADO',
        'Producto apagado: no vender.',
      );
    }
    if (!producto.invima_vigente) {
      throw new ApiError(
        409,
        'INVIMA_NO_VIGENTE',
        'Registro INVIMA no vigente: no vender.',
      );
    }

    const config = await this.datos.configuracion();
    const orden = lotesVendiblesFefo(
      producto.lotes ?? [],
      config.dias_cuarentena,
    );

    let restante = Math.max(0, Math.trunc(cantidadEnCarrito));
    let lote: LoteRow | undefined;
    for (const l of orden) {
      if (restante < l.cantidad) {
        lote = l;
        break;
      }
      restante -= l.cantidad;
    }
    if (!lote) {
      const enCuarentena = (producto.lotes ?? [])
        .filter((l) => l.estado === 'cuarentena')
        .reduce((s, l) => s + l.cantidad, 0);
      throw new ApiError(
        409,
        'SIN_LOTES_DISPONIBLES',
        enCuarentena > 0
          ? 'Solo hay lotes en cuarentena: no vender.'
          : 'No quedan cajas disponibles de este producto.',
      );
    }

    const cfg = configuracionDto(config);
    return {
      producto: productoDto(producto, config),
      lote: loteDto(lote, cfg, producto.nombre_comercial),
      ordenFefo: orden.map((l) => loteDto(l, cfg, producto.nombre_comercial)),
    };
  }

  async crear(
    items: ItemVenta[],
    medioPago: string,
    usuarioId: string,
    formula?: FormulaInput | null,
    idCliente?: string,
  ) {
    if (!MEDIOS_PAGO.includes(medioPago as (typeof MEDIOS_PAGO)[number])) {
      throw new ApiError(
        422,
        'MEDIO_PAGO_INVALIDO',
        'Elige un medio de pago válido.',
      );
    }
    if (!Array.isArray(items) || !items.length) {
      throw new ApiError(422, 'VENTA_VACIA', 'La venta no tiene productos.');
    }

    const cantidades = new Map<string, number>();
    for (const it of items) {
      if (!it?.productoId) {
        throw new ApiError(
          422,
          'PRODUCTO_REQUERIDO',
          'Falta el producto en la venta.',
        );
      }
      const cantidad = Number(it.cantidad);
      if (!Number.isInteger(cantidad) || cantidad <= 0) {
        throw new ApiError(
          422,
          'CANTIDAD_INVALIDA',
          'Cada producto necesita una cantidad entera mayor que cero.',
        );
      }
      cantidades.set(
        it.productoId,
        (cantidades.get(it.productoId) ?? 0) + cantidad,
      );
    }

    // Las tres lecturas no dependen entre sí: van juntas (un solo viaje de espera).
    // El estado de cuarentena/vencido ya no se actualiza aquí: FEFO revisa las fechas
    // al asignar, y el mantenimiento diario corre al sincronizar.
    const ids = [...cantidades.keys()];
    const [productos, config, numeroInicial, repetida] = await Promise.all([
      this.datos.productos({ id: { _in: ids } }),
      this.datos.configuracion(),
      this.siguienteNumero(),
      this.yaGuardada(idCliente, usuarioId),
    ]);
    // Reenvío de una venta que ya quedó registrada: se responde con ella
    if (repetida) return repetida;

    const porId = new Map(productos.map((p) => [p.id, p]));
    const asignaciones: {
      producto: ProductoRow;
      lote: LoteRow;
      cantidad: number;
    }[] = [];

    for (const [productoId, cantidad] of cantidades) {
      const p = porId.get(productoId);
      if (!p) {
        throw new ApiError(
          404,
          'PRODUCTO_NO_ENCONTRADO',
          'Uno de los productos de la venta no existe.',
        );
      }
      if (!p.activo) {
        throw new ApiError(
          409,
          'PRODUCTO_INACTIVO',
          `${p.nombre_comercial}: producto desactivado.`,
        );
      }
      if (!p.a_la_venta) {
        throw new ApiError(
          409,
          'PRODUCTO_APAGADO',
          `${p.nombre_comercial}: producto apagado.`,
        );
      }
      if (!p.invima_vigente) {
        throw new ApiError(
          409,
          'INVIMA_NO_VIGENTE',
          `${p.nombre_comercial}: INVIMA no vigente.`,
        );
      }
      // FEFO: las cajas salen primero del lote que vence antes
      const reparto = asignarFefo(
        lotesVendiblesFefo(p.lotes ?? [], config.dias_cuarentena),
        cantidad,
      );
      if (!reparto) {
        throw new ApiError(
          409,
          'STOCK_INSUFICIENTE',
          `${p.nombre_comercial}: no hay cajas suficientes.`,
        );
      }
      for (const r of reparto) {
        asignaciones.push({ producto: p, lote: r.lote, cantidad: r.cantidad });
      }
    }

    // Fórmula médica: obligatoria si algún producto la exige (control especial: completa)
    const filaFormula = validarFormula(
      [...cantidades.keys()].map((id) => porId.get(id)!),
      formula,
    );

    const ventaId = idCliente || randomUUID();
    const total = asignaciones.reduce(
      (s, a) => s + a.cantidad * num(a.producto.precio_venta),
      0,
    );
    const fecha = new Date().toISOString();

    // La secuencia del comprobante se calcula con el máximo actual; si otra
    // caja alcanza a insertar el mismo número, la mutación falla completa y se
    // reintenta con el siguiente.
    for (let intento = 0; intento < 4; intento++) {
      const numero =
        intento === 0 ? numeroInicial : await this.siguienteNumero();
      const detalles = asignaciones.map((a) => {
        const precio = num(a.producto.precio_venta);
        return {
          id: randomUUID(),
          venta_id: ventaId,
          producto_id: a.producto.id,
          lote_id: a.lote.id,
          cantidad: a.cantidad,
          precio_unitario: precio,
          subtotal: a.cantidad * precio,
        };
      });
      const movimientos = asignaciones.map((a) => {
        const saldo = a.lote.cantidad - a.cantidad;
        return {
          id: randomUUID(),
          fecha,
          tipo: 'salida',
          lote_id: a.lote.id,
          cantidad: -a.cantidad,
          saldo_lote: saldo,
          documento: `Comprobante ${numero}`,
          motivo: MOTIVO_SALIDA,
          usuario_id: usuarioId,
          venta_id: ventaId,
        };
      });
      const updates = asignaciones.map((a) => {
        return {
          where: { id: { _eq: a.lote.id } },
          // Se descuenta con _inc y solo si el lote aún tiene esas cajas disponibles:
          // si otra caja vendió al mismo tiempo, la venta falla completa en vez de
          // dejar el saldo mal (la restricción cantidad >= 0 revierte la transacción).
          _inc: { cantidad: -a.cantidad },
        };
      });

      let respuesta: RespuestaVenta | undefined;
      try {
        respuesta = await this.hasura.mutate<RespuestaVenta>(
          `mutation Venta(
            $venta: venta_insert_input!,
            $detalles: [venta_detalle_insert_input!]!,
            $movimientos: [movimiento_insert_input!]!,
            $lotes: [lote_updates!]!,
            $loteIds: [uuid!]!,
            $formulas: [formula_medica_insert_input!]!
          ) {
            insert_venta_one(object: $venta) { id numero usuario { id nombre } }
            insert_formula_medica(objects: $formulas) { affected_rows }
            insert_venta_detalle(objects: $detalles) { affected_rows }
            update_lote_many(updates: $lotes) { affected_rows }
            agotados: update_lote(
              where: { id: { _in: $loteIds }, cantidad: { _eq: 0 }, estado: { _eq: "disponible" } },
              _set: { estado: "agotado" }
            ) { affected_rows }
            # El movimiento va después de descontar: la base anota el saldo que quedó
            insert_movimiento(objects: $movimientos) { affected_rows }
          }`,
          {
            venta: {
              id: ventaId,
              numero,
              fecha,
              usuario_id: usuarioId,
              medio_pago: medioPago,
              total,
            },
            detalles,
            movimientos,
            lotes: updates,
            loteIds: asignaciones.map((a) => a.lote.id),
            formulas: filaFormula
              ? [{ ...filaFormula, venta_id: ventaId }]
              : [],
          },
        );
      } catch (e) {
        // Dos envíos a la vez de la misma venta: gana uno y el otro responde con ese
        const otra = await this.yaGuardada(idCliente, usuarioId);
        if (otra) return otra;
        const mensaje = e instanceof Error ? e.message : String(e);
        const choque =
          mensaje.includes('duplicate key') ||
          mensaje.includes('venta_numero_key');
        if (choque && intento < 3) continue;
        throw e;
      }

      // Los avisos de stock solo cambian si esta venta dejó un producto bajo o sin cajas
      if (this.cruzaMinimo(asignaciones)) {
        await this.datos.sincronizarAvisosStock();
      }
      // La respuesta se arma con lo que ya se sabe: sin otra consulta a la base de datos
      const fila: VentaRow = {
        id: ventaId,
        numero,
        fecha,
        usuario_id: usuarioId,
        medio_pago: medioPago as VentaRow['medio_pago'],
        total,
        usuario: respuesta?.insert_venta_one?.usuario ?? null,
        formula: filaFormula,
        detalles: detalles.map((d) => {
          const a = asignaciones.find((x) => x.lote.id === d.lote_id)!;
          return {
            ...d,
            producto: { nombre_comercial: a.producto.nombre_comercial },
            lote: {
              codigo: a.lote.codigo,
              fecha_vencimiento: a.lote.fecha_vencimiento,
            },
          };
        }),
      };
      return ventaDto(fila);
    }
    throw new InternalServerErrorException(
      'No se pudo asignar el número del comprobante.',
    );
  }

  private async yaGuardada(id: string | undefined, usuarioId: string) {
    if (!id) return null;
    const data = await this.hasura.query<{ venta: VentaRow[] }>(
      `query VentaRepetida($id: uuid!) {
        venta(where: { id: { _eq: $id } }, limit: 1) { ${VENTA_FIELDS} }
      }`,
      { id },
    );
    const venta = data.venta?.find((v) => v.id === id);
    if (!venta) return null;
    if (venta.usuario_id !== usuarioId) {
      throw new ApiError(409, 'VENTA_REPETIDA', 'Esa venta ya existe.');
    }
    return ventaDto(venta);
  }

  async listar(desde?: string, hasta?: string) {
    const hoy = hoyISO();
    const inicio = desde?.slice(0, 10) || hoy;
    const fin = hasta?.slice(0, 10) || hoy;
    const data = await this.hasura.query<{ venta: VentaRow[] }>(
      `query Ventas($desde: timestamptz!, $hasta: timestamptz!) {
        venta(
          where: { fecha: { _gte: $desde, _lt: $hasta } },
          order_by: { numero: desc }
        ) { ${VENTA_FIELDS} }
      }`,
      {
        desde: inicioDia(inicio),
        hasta: inicioDia(sumarDias(fin, 1)),
      },
    );
    return data.venta.map(ventaDto);
  }

  async obtener(id: string) {
    const data = await this.hasura.query<{ venta: VentaRow[] }>(
      `query Venta($id: uuid!) {
        venta(where: { id: { _eq: $id } }, limit: 1) { ${VENTA_FIELDS} }
      }`,
      { id },
    );
    const venta = data.venta[0];
    if (!venta) {
      throw new ApiError(404, 'VENTA_NO_ENCONTRADA', 'La venta no existe.');
    }
    return ventaDto(venta);
  }

  async reportarFaltante(
    loteId: string,
    usuario: { id: string; nombre: string },
  ) {
    const lote = await this.datos.lotePorId(loteId);
    if (!lote) {
      throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe.');
    }
    const abiertos = await this.hasura.query<{
      faltante: { id: string }[];
    }>(
      `query FaltanteAbierto($loteId: uuid!) {
        faltante(where: { lote_id: { _eq: $loteId }, estado: { _eq: "abierto" } }, limit: 1) { id }
      }`,
      { loteId },
    );
    if (abiertos.faltante.length) {
      await this.hasura.mutate(
        `mutation Retener($loteId: uuid!) {
          update_lote_by_pk(pk_columns: { id: $loteId }, _set: { retenido: true }) { id }
        }`,
        { loteId },
      );
      return;
    }

    const producto = lote.producto?.nombre_comercial ?? 'Producto';
    await this.hasura.mutate(
      `mutation Faltante(
        $loteId: uuid!,
        $usuarioId: uuid!,
        $productoId: uuid!,
        $titulo: String!,
        $detalle: String!
      ) {
        update_lote_by_pk(pk_columns: { id: $loteId }, _set: { retenido: true }) { id }
        insert_faltante_one(object: { lote_id: $loteId, reportado_por: $usuarioId }) { id }
        insert_notificacion_one(object: {
          tipo: "faltante",
          rol_destino: "regente",
          titulo: $titulo,
          detalle: $detalle,
          producto_id: $productoId,
          lote_id: $loteId
        }) { id }
      }`,
      {
        loteId,
        usuarioId: usuario.id,
        productoId: lote.producto_id,
        titulo: `Faltante reportado · ${producto} · ${lote.codigo}`,
        detalle: `${usuario.nombre} no encontró cajas en el estante. Cuéntalo en Conteos.`,
      },
    );
  }

  /** ¿Alguna caja vendida dejó su producto bajo el mínimo o sin cajas disponibles? */
  private cruzaMinimo(
    asignaciones: { producto: ProductoRow; lote: LoteRow; cantidad: number }[],
  ): boolean {
    const vendidas = new Map<string, number>();
    for (const a of asignaciones) {
      vendidas.set(
        a.producto.id,
        (vendidas.get(a.producto.id) ?? 0) + a.cantidad,
      );
    }
    for (const [id, cantidad] of vendidas) {
      const p = asignaciones.find((a) => a.producto.id === id)!.producto;
      const antes = (p.lotes ?? [])
        .filter((l) => l.estado === 'disponible' && !l.retenido)
        .reduce((s, l) => s + l.cantidad, 0);
      const despues = antes - cantidad;
      if (
        despues <= 0 ||
        (despues < p.stock_minimo && antes >= p.stock_minimo)
      ) {
        return true;
      }
    }
    return false;
  }

  private async siguienteNumero(): Promise<number> {
    const data = await this.hasura.query<{
      venta_aggregate: { aggregate: { max: { numero: number | null } } };
    }>(
      `query UltimaVenta {
        venta_aggregate { aggregate { max { numero } } }
      }`,
    );
    return (data.venta_aggregate.aggregate.max.numero ?? 0) + 1;
  }
}
