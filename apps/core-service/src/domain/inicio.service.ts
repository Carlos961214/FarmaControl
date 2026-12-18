import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { diasEntre, hoyISO, inicioDia } from '../common/fechas';
import {
  configuracionDto,
  loteDto,
  movimientoDto,
  notificacionDto,
  productoDto,
  stockDe,
} from '../common/mappers';
import type {
  ConfiguracionRow,
  FaltanteRow,
  IncidenteRow,
  LoteRow,
  MovimientoRow,
  NotificacionRow,
  ProductoRow,
} from '../common/types';
import type { SesionJwt } from '../auth/auth.guards';
import { HasuraService } from '../hasura/hasura.service';
import {
  DatosService,
  FALTANTE_FIELDS,
  INCIDENTE_FIELDS,
  MOVIMIENTO_FIELDS,
  NOTIFICACION_FIELDS,
  PRODUCTO_FIELDS,
} from './datos.service';

@Injectable()
export class InicioService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async resumen(usuario: SesionJwt) {
    await this.datos.prepararMantenimiento();

    const hoy = hoyISO();
    const data = await this.hasura.query<{
      producto: ProductoRow[];
      movimiento: MovimientoRow[];
      faltante: FaltanteRow[];
      incidente: IncidenteRow[];
      configuracion: ConfiguracionRow[];
    }>(
      `query Inicio($desde: timestamptz!) {
        producto(where: { activo: { _eq: true } }, order_by: { nombre_comercial: asc }) {
          ${PRODUCTO_FIELDS}
        }
        movimiento(
          where: { fecha: { _gte: $desde } },
          order_by: { fecha: desc },
          limit: 20
        ) { ${MOVIMIENTO_FIELDS} }
        faltante(where: { estado: { _eq: "abierto" } }) { ${FALTANTE_FIELDS} }
        incidente(where: { estado: { _eq: "abierto" } }) { ${INCIDENTE_FIELDS} }
        configuracion(where: { id: { _eq: 1 } }) { id nombre_drogueria dias_aviso_vencimiento dias_cuarentena dias_plazo_separacion dias_escalar_admin stock_minimo_defecto }
      }`,
      { desde: inicioDia(hoy) },
    );
    const config = data.configuracion[0];
    if (!config) throw new Error('Falta la fila de configuración.');
    const cfg = configuracionDto(config);

    const productos = data.producto.map((p) => productoDto(p, config));
    const lotes = data.producto.flatMap((p) =>
      (p.lotes ?? []).map((l) => loteDto(l, cfg, p.nombre_comercial)),
    );
    const lotesPorVencer = lotes
      .filter((l) => l.aviso && l.cantidad > 0)
      .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
    const lotesEnCuarentena = lotes.filter(
      (l) => l.estado === 'cuarentena' && l.cantidad > 0,
    );
    const salidasHoy = data.movimiento
      .filter((m) => m.tipo === 'salida')
      .reduce((s, m) => s - m.cantidad, 0);

    const tareas: {
      tipo: string;
      titulo: string;
      detalle: string;
      loteId: string;
      diasAtraso: number;
    }[] = [];

    for (const l of lotesEnCuarentena.filter((x) => !x.separadoEn)) {
      const atraso = Math.max(
        0,
        diasEntre(l.cuarentenaDesde ?? hoy, hoy) - cfg.diasPlazoSeparacion,
      );
      tareas.push({
        tipo: 'separar_lote',
        titulo: `Separar ${l.producto ?? 'Producto'} · ${l.codigo}`,
        detalle: `Llévalo al área de cuarentena · ${l.cantidad} cajas · vence ${l.fechaVencimiento}`,
        loteId: l.id,
        diasAtraso: atraso,
      });
    }

    if (usuario.rol !== 'auxiliar') {
      for (const f of data.faltante) {
        tareas.push({
          tipo: 'contar_faltante',
          titulo: `Contar ${f.lote?.producto?.nombre_comercial ?? 'Producto'} · ${f.lote?.codigo ?? ''}`,
          detalle:
            'Faltante reportado en mostrador. Cuenta y registra el ajuste.',
          loteId: f.lote_id,
          diasAtraso: 0,
        });
      }
      for (const l of lotes.filter(
        (x) =>
          (x.estado === 'cuarentena' || x.estado === 'vencido') &&
          x.cantidad > 0,
      )) {
        tareas.push({
          tipo: 'devolver_lote',
          titulo: `Devolver ${l.producto ?? 'Producto'} · ${l.codigo}`,
          detalle:
            l.estado === 'vencido'
              ? `${l.cantidad} cajas · vencido en la farmacia`
              : `${l.cantidad} cajas · a más tardar ${l.devolverAMasTardar}`,
          loteId: l.id,
          diasAtraso:
            l.estado === 'vencido' ? Math.max(0, -l.diasRestantes) : 0,
        });
      }
      for (const i of data.incidente) {
        if ((i.lote?.cantidad ?? 0) > 0) continue;
        tareas.push({
          tipo: 'cerrar_incidente',
          titulo: `Cerrar incidente · ${i.lote?.producto?.nombre_comercial ?? 'Producto'} · ${i.lote?.codigo ?? ''}`,
          detalle:
            'Cajas devueltas. Falta cerrar el incidente con el número de acta.',
          loteId: i.lote_id,
          diasAtraso: 0,
        });
      }
    }

    return {
      cajasEnInventario: productos.reduce((s, p) => s + p.stock.total, 0),
      productos: productos.length,
      lotesPorVencer,
      lotesEnCuarentena,
      salidasHoy,
      tareas,
      actividad: data.movimiento.map(movimientoDto),
    };
  }

  async notificaciones(usuario: SesionJwt) {
    const data = await this.hasura.query<{ notificacion: NotificacionRow[] }>(
      `query Notificaciones($rol: String!) {
        notificacion(
          where: { resuelta: { _eq: false }, rol_destino: { _eq: $rol } },
          order_by: { creada_en: desc }
        ) { ${NOTIFICACION_FIELDS} }
      }`,
      { rol: usuario.rol },
    );
    const items = data.notificacion
      .map((n) => notificacionDto(n, usuario.sub))
      .filter((n) => !n.descartada);
    return {
      sinLeer: items.filter((n) => !n.leida).length,
      items,
    };
  }

  async marcarLeida(id: string, usuarioId: string) {
    const data = await this.hasura.query<{ notificacion: { id: string }[] }>(
      `query Notificacion($id: uuid!) {
        notificacion(where: { id: { _eq: $id } }, limit: 1) { id }
      }`,
      { id },
    );
    if (!data.notificacion.length) {
      throw new ApiError(
        404,
        'NOTIFICACION_NO_ENCONTRADA',
        'El aviso no existe.',
      );
    }
    await this.hasura.mutate(
      `mutation Leida($id: uuid!, $usuarioId: uuid!) {
        insert_notificacion_leida_one(
          object: { notificacion_id: $id, usuario_id: $usuarioId },
          on_conflict: { constraint: notificacion_leida_pkey, update_columns: [] }
        ) { notificacion_id }
      }`,
      { id, usuarioId },
    );
  }

  /** Quita avisos de la bandeja de esta persona (queda marcado como leído). */
  async descartar(ids: string[], usuarioId: string) {
    if (!ids.length) return;
    await this.hasura.mutate(
      `mutation Descartar($objects: [notificacion_leida_insert_input!]!) {
        insert_notificacion_leida(
          objects: $objects,
          on_conflict: { constraint: notificacion_leida_pkey, update_columns: [descartada_en] }
        ) { affected_rows }
      }`,
      {
        objects: ids.map((id) => ({
          notificacion_id: id,
          usuario_id: usuarioId,
          descartada_en: new Date().toISOString(),
        })),
      },
    );
  }

  /** Quita de la bandeja todos los avisos que esta persona ya leyó. */
  async descartarLeidas(usuarioId: string) {
    await this.hasura.mutate(
      `mutation DescartarLeidas($usuarioId: uuid!, $ahora: timestamptz!) {
        update_notificacion_leida(
          where: { usuario_id: { _eq: $usuarioId }, descartada_en: { _is_null: true } },
          _set: { descartada_en: $ahora }
        ) { affected_rows }
      }`,
      { usuarioId, ahora: new Date().toISOString() },
    );
  }

  async marcarTodas(usuario: SesionJwt) {
    const data = await this.hasura.query<{
      notificacion: { id: string; lecturas: { usuario_id: string }[] }[];
    }>(
      `query Pendientes($rol: String!, $usuarioId: uuid!) {
        notificacion(
          where: {
            resuelta: { _eq: false },
            rol_destino: { _eq: $rol },
            lecturas: { usuario_id: { _neq: $usuarioId } }
          }
        ) { id lecturas { usuario_id } }
      }`,
      { rol: usuario.rol, usuarioId: usuario.sub },
    );
    const ids = data.notificacion
      .filter((n) => !n.lecturas.some((l) => l.usuario_id === usuario.sub))
      .map((n) => n.id);
    if (!ids.length) return;
    await this.hasura.mutate(
      `mutation Leidas($objects: [notificacion_leida_insert_input!]!) {
        insert_notificacion_leida(
          objects: $objects,
          on_conflict: { constraint: notificacion_leida_pkey, update_columns: [] }
        ) { affected_rows }
      }`,
      {
        objects: ids.map((id) => ({
          notificacion_id: id,
          usuario_id: usuario.sub,
        })),
      },
    );
  }

  /** Datos base para la campana y la pantalla de inicio. */
  async avisosDeStock() {
    const config = await this.datos.configuracion();
    const data = await this.hasura.query<{
      producto: {
        id: string;
        nombre_comercial: string;
        stock_minimo: number;
        lotes: LoteRow[];
      }[];
    }>(
      `query AvisosStock {
        producto(where: { activo: { _eq: true } }) {
          id nombre_comercial stock_minimo
          lotes { cantidad estado retenido }
        }
      }`,
    );
    void config;
    return data.producto
      .map((p) => {
        const s = stockDe(p.lotes ?? []);
        return {
          productoId: p.id,
          producto: p.nombre_comercial,
          disponibles: s.disponibles,
          stockMinimo: p.stock_minimo,
          bajo: s.disponibles > 0 && s.disponibles < p.stock_minimo,
          sinStock: s.disponibles === 0,
        };
      })
      .filter((p) => p.bajo || p.sinStock);
  }
}
