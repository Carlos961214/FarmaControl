import { Injectable } from '@nestjs/common';
import { hoyISO, inicioDia, sumarDias } from '../common/fechas';
import {
  configuracionDto,
  devolucionDto,
  faltanteDto,
  incidenteDto,
  itemCatalogoDto,
  loteDto,
  movimientoDto,
  notificacionDto,
  productoDto,
  usuarioDto,
  ventaDto,
} from '../common/mappers';
import type {
  ConfiguracionRow,
  DevolucionRow,
  FaltanteRow,
  IncidenteRow,
  ItemCatalogoRow,
  LoteRow,
  MovimientoRow,
  NotificacionRow,
  ProductoRow,
  UsuarioRow,
  VentaRow,
} from '../common/types';
import type { SesionJwt } from '../auth/auth.guards';
import { HasuraService } from '../hasura/hasura.service';

/** Campos del producto sin sus lotes (la sincronización manda los lotes aparte). */
export const PRODUCTO_BASE_FIELDS = `
  id nombre_comercial contenido contenido_unidad laboratorio registro_invima
  invima_vigente ean eans_extra stock_minimo precio_venta a_la_venta motivo_apagado
  motivo_apagado_detalle imagen_url activo requiere_formula control_especial
  forma_farmaceutica { id nombre activo }
  presentacion { id nombre activo }
  principios { concentracion unidad principio_activo { id nombre } }
`;

export const PRODUCTO_FIELDS = `
  ${PRODUCTO_BASE_FIELDS}
  lotes(order_by: { fecha_vencimiento: asc }) {
    id producto_id codigo fecha_vencimiento cantidad estado
    cuarentena_desde separado_en separado_por retenido
  }
`;

export const MOVIMIENTO_FIELDS = `
  id fecha tipo lote_id cantidad saldo_lote documento motivo usuario_id
  venta_id devolucion_id
  lote { codigo producto { id nombre_comercial } }
  usuario { id nombre }
  venta { numero }
`;

export const VENTA_FIELDS = `
  id numero fecha usuario_id medio_pago total
  usuario { id nombre }
  formula {
    tipo numero fecha_formula paciente_nombre paciente_documento
    medico_nombre medico_registro
  }
  detalles {
    id producto_id lote_id cantidad precio_unitario subtotal
    producto { nombre_comercial }
    lote { codigo fecha_vencimiento }
  }
`;

export const DEVOLUCION_FIELDS = `
  id fecha lote_id destino documento_soporte cantidad usuario_id
  lote { codigo producto { id nombre_comercial } }
  usuario { id nombre }
`;

export const FALTANTE_FIELDS = `
  id lote_id reportado_por reportado_en estado resuelto_por resuelto_en
  lote { codigo producto { id nombre_comercial } }
  reportador { id nombre }
`;

export const INCIDENTE_FIELDS = `
  id lote_id abierto_en estado acta cerrado_por cerrado_en
  lote { codigo cantidad producto { id nombre_comercial } }
`;

export const NOTIFICACION_FIELDS = `
  id tipo rol_destino titulo detalle producto_id lote_id creada_en resuelta
  lecturas { usuario_id descartada_en }
`;

export const CONFIGURACION_FIELDS = `
  id nombre_drogueria dias_aviso_vencimiento dias_cuarentena
  dias_plazo_separacion dias_escalar_admin stock_minimo_defecto
  temp_ambiente_min temp_ambiente_max humedad_min humedad_max
  usa_nevera temp_nevera_min temp_nevera_max opera_24h
`;

const LOTE_SYNC_FIELDS = `
  id producto_id codigo fecha_vencimiento cantidad estado
  cuarentena_desde separado_en separado_por retenido
  producto { id nombre_comercial stock_minimo }
`;

/** Días de movimientos y ventas que viajan en la primera carga; lo anterior se consulta paginado. */
export const DIAS_RECIENTES = 7;
/** Lotes agotados o devueltos hace más de esto ya no viajan (siguen en el historial). */
const DIAS_LOTES_CERRADOS = 180;
/** Las consultas por cambios se solapan este margen para no perder escrituras en curso. */
const MARGEN_CAMBIOS_MS = 2 * 60 * 1000;
/** Un cursor más viejo que esto pide la carga completa. */
const MAX_EDAD_CURSOR_MS = 3 * 24 * 60 * 60 * 1000;
/** Las tareas de vencimiento y avisos corren como mucho una vez por minuto al sincronizar. */
const INTERVALO_MANTENIMIENTO_MS = 60 * 1000;

export const USUARIO_FIELDS = `
  id nombre usuario rol activo debe_cambiar_password ultimo_ingreso creado_en
`;

interface SyncData {
  producto: ProductoRow[];
  lote: LoteRow[];
  movimiento: MovimientoRow[];
  venta: VentaRow[];
  devolucion: DevolucionRow[];
  faltante: FaltanteRow[];
  incidente: IncidenteRow[];
  notificacion: NotificacionRow[];
  usuario: UsuarioRow[];
  configuracion: ConfiguracionRow[];
  forma_farmaceutica: ItemCatalogoRow[];
  presentacion: ItemCatalogoRow[];
}

@Injectable()
export class DatosService {
  private mantenimientoEnCurso: Promise<void> | null = null;
  private ultimoMantenimiento = 0;
  private readonly snapshotsEnCurso = new Map<string, Promise<SyncData>>();

  constructor(private readonly hasura: HasuraService) {}

  /**
   * Comparte tareas de mantenimiento y snapshots entre peticiones concurrentes.
   * Con `siHaceFalta` no repite el trabajo si ya corrió hace menos de un minuto
   * (las operaciones que cambian existencias actualizan sus avisos por su cuenta).
   */
  async prepararMantenimiento(siHaceFalta = false): Promise<void> {
    if (
      siHaceFalta &&
      !this.mantenimientoEnCurso &&
      Date.now() - this.ultimoMantenimiento < INTERVALO_MANTENIMIENTO_MS
    ) {
      return;
    }
    if (this.mantenimientoEnCurso) {
      await this.mantenimientoEnCurso;
      return;
    }

    const trabajo = (async () => {
      await this.actualizarEstados();
      await this.sincronizarAvisosStock();
    })();
    this.mantenimientoEnCurso = trabajo;

    try {
      await trabajo;
      this.ultimoMantenimiento = Date.now();
    } finally {
      if (this.mantenimientoEnCurso === trabajo) {
        this.mantenimientoEnCurso = null;
      }
    }
  }

  async configuracion(): Promise<ConfiguracionRow> {
    const data = await this.hasura.query<{ configuracion: ConfiguracionRow[] }>(
      `query Configuracion { configuracion(where: { id: { _eq: 1 } }) { ${CONFIGURACION_FIELDS} } }`,
    );
    const c = data.configuracion[0];
    if (!c) {
      throw new Error('Falta la fila de configuración (id = 1).');
    }
    return c;
  }

  async productos(
    where: Record<string, unknown> = {},
    limit = 500,
  ): Promise<ProductoRow[]> {
    const data = await this.hasura.query<{ producto: ProductoRow[] }>(
      `query Productos($where: producto_bool_exp!, $limit: Int!) {
        producto(where: $where, order_by: { nombre_comercial: asc }, limit: $limit) {
          ${PRODUCTO_FIELDS}
        }
      }`,
      { where, limit },
    );
    return data.producto;
  }

  async productoPorId(id: string): Promise<ProductoRow | null> {
    const data = await this.hasura.query<{ producto: ProductoRow[] }>(
      `query Producto($id: uuid!) {
        producto(where: { id: { _eq: $id } }, limit: 1) { ${PRODUCTO_FIELDS} }
      }`,
      { id },
    );
    return data.producto[0] ?? null;
  }

  async productoPorEan(ean: string): Promise<ProductoRow | null> {
    const data = await this.hasura.query<{ producto: ProductoRow[] }>(
      `query ProductoEan($ean: String!) {
        producto(where: { ean: { _eq: $ean } }, limit: 1) { ${PRODUCTO_FIELDS} }
      }`,
      { ean },
    );
    return data.producto[0] ?? null;
  }

  async lotesDeProducto(productoId: string): Promise<LoteRow[]> {
    const data = await this.hasura.query<{ lote: LoteRow[] }>(
      `query Lotes($productoId: uuid!) {
        lote(where: { producto_id: { _eq: $productoId } }, order_by: { fecha_vencimiento: asc }) {
          id producto_id codigo fecha_vencimiento cantidad estado
          cuarentena_desde separado_en separado_por retenido
        }
      }`,
      { productoId },
    );
    return data.lote;
  }

  async lotePorId(id: string): Promise<LoteRow | null> {
    const data = await this.hasura.query<{ lote: LoteRow[] }>(
      `query Lote($id: uuid!) {
        lote(where: { id: { _eq: $id } }, limit: 1) {
          id producto_id codigo fecha_vencimiento cantidad estado
          cuarentena_desde separado_en separado_por retenido
          producto { id nombre_comercial stock_minimo }
        }
      }`,
      { id },
    );
    return data.lote[0] ?? null;
  }

  /**
   * Regla automática: a 30 días o menos del vencimiento el lote pasa a cuarentena;
   * al vencer pasa a vencido y se abre un incidente con aviso al regente y al administrador.
   */
  async actualizarEstados(): Promise<void> {
    const hoy = hoyISO();
    const limite = sumarDias(hoy, 30);
    const data = await this.hasura.query<{ lote: LoteRow[] }>(
      `query LotesParaEstado($limite: date!, $hoy: date!) {
        lote(where: { _or: [
          { estado: { _eq: "disponible" }, fecha_vencimiento: { _lte: $limite } },
          { estado: { _eq: "cuarentena" }, fecha_vencimiento: { _lt: $hoy } }
        ] }) {
          id producto_id codigo fecha_vencimiento cantidad estado
          producto { id nombre_comercial }
        }
      }`,
      { limite, hoy },
    );
    if (!data.lote.length) return;

    const updates: Record<string, unknown>[] = [];
    const vencidos: LoteRow[] = [];
    const enCuarentena: LoteRow[] = [];

    for (const l of data.lote) {
      if (l.fecha_vencimiento < hoy) {
        updates.push({
          where: { id: { _eq: l.id } },
          _set: { estado: 'vencido' },
        });
        vencidos.push(l);
      } else {
        updates.push({
          where: { id: { _eq: l.id } },
          _set: {
            estado: 'cuarentena',
            cuarentena_desde: sumarDias(l.fecha_vencimiento, -30),
          },
        });
        enCuarentena.push(l);
      }
    }

    await this.hasura.mutate(
      `mutation Estados($updates: [lote_updates!]!) {
        update_lote_many(updates: $updates) { affected_rows }
      }`,
      { updates },
    );

    if (enCuarentena.length) {
      await this.insertarNotificaciones(
        enCuarentena.map((l) => ({
          tipo: 'cuarentena',
          rol_destino: 'auxiliar',
          titulo: `${l.producto?.nombre_comercial ?? 'Producto'} · ${l.codigo} entra en cuarentena`,
          detalle: `Quedan ${l.cantidad} cajas. Sepáralo del área de venta.`,
          producto_id: l.producto_id,
          lote_id: l.id,
        })),
      );
    }

    if (vencidos.length) {
      const ids = vencidos.map((l) => l.id);
      const existentes = await this.hasura.query<{
        incidente: { lote_id: string }[];
      }>(
        `query Incidentes($ids: [uuid!]!) {
          incidente(where: { lote_id: { _in: $ids } }) { lote_id }
        }`,
        { ids },
      );
      const conIncidente = new Set(existentes.incidente.map((i) => i.lote_id));
      const nuevos = vencidos
        .filter((l) => !conIncidente.has(l.id))
        .map((l) => ({ lote_id: l.id }));
      if (nuevos.length) {
        await this.hasura.mutate(
          `mutation Incidentes($objects: [incidente_insert_input!]!) {
            insert_incidente(objects: $objects) { affected_rows }
          }`,
          { objects: nuevos },
        );
      }
      const notificaciones = vencidos.flatMap((l) =>
        (['regente', 'administrador'] as const).map((rol) => ({
          tipo: 'vencido',
          rol_destino: rol,
          titulo:
            rol === 'administrador'
              ? `Escalado: ${l.producto?.nombre_comercial ?? 'Producto'} · ${l.codigo} vencido`
              : `Incidente: ${l.producto?.nombre_comercial ?? 'Producto'} · ${l.codigo} vencido`,
          detalle: `Quedan ${l.cantidad} cajas. Ciérralo con la devolución y el acta.`,
          producto_id: l.producto_id,
          lote_id: l.id,
        })),
      );
      await this.insertarNotificaciones(notificaciones);
    }
  }

  /**
   * Mantiene los avisos de stock bajo / sin stock alineados con las existencias.
   * No duplica avisos abiertos y cierra los que ya no aplican.
   */
  async sincronizarAvisosStock(): Promise<void> {
    const data = await this.hasura.query<{
      producto: Pick<
        ProductoRow,
        'id' | 'nombre_comercial' | 'stock_minimo' | 'activo' | 'lotes'
      >[];
      notificacion: Pick<
        NotificacionRow,
        'id' | 'tipo' | 'producto_id' | 'rol_destino'
      >[];
    }>(
      `query Stock {
        producto(where: { activo: { _eq: true } }) {
          id nombre_comercial stock_minimo activo
          lotes(where: { estado: { _eq: "disponible" }, cantidad: { _gt: 0 } }) { cantidad estado retenido }
        }
        notificacion(where: { resuelta: { _eq: false }, tipo: { _in: ["stock_bajo", "sin_stock"] } }) {
          id tipo producto_id rol_destino
        }
      }`,
    );

    const roles = ['auxiliar', 'regente', 'administrador'] as const;
    const abiertas = data.notificacion;
    const crear: Record<string, unknown>[] = [];
    const cerrar: string[] = [];

    const buscarAbierta = (tipo: string, productoId: string, rol: string) =>
      abiertas.find(
        (n) =>
          n.tipo === tipo &&
          n.producto_id === productoId &&
          n.rol_destino === rol,
      );

    for (const p of data.producto) {
      const disponibles = (p.lotes ?? [])
        .filter((l) => l.estado === 'disponible' && !l.retenido)
        .reduce((s, l) => s + l.cantidad, 0);
      const sinStock = disponibles === 0;
      const bajo = !sinStock && disponibles < p.stock_minimo;

      for (const rol of roles) {
        const abiertaBajo = buscarAbierta('stock_bajo', p.id, rol);
        const abiertaSin = buscarAbierta('sin_stock', p.id, rol);

        if (sinStock) {
          if (abiertaBajo) cerrar.push(abiertaBajo.id);
          if (!abiertaSin) {
            crear.push({
              tipo: 'sin_stock',
              rol_destino: rol,
              titulo: `${p.nombre_comercial} sin cajas disponibles`,
              detalle: 'No quedan cajas disponibles. Revisa si hay que pedir.',
              producto_id: p.id,
            });
          }
        } else if (bajo) {
          if (abiertaSin) cerrar.push(abiertaSin.id);
          if (!abiertaBajo) {
            crear.push({
              tipo: 'stock_bajo',
              rol_destino: rol,
              titulo: `Por agotarse: ${p.nombre_comercial}`,
              detalle: `${disponibles} cajas disponibles; el mínimo es ${p.stock_minimo}.`,
              producto_id: p.id,
            });
          }
        } else {
          if (abiertaBajo) cerrar.push(abiertaBajo.id);
          if (abiertaSin) cerrar.push(abiertaSin.id);
        }
      }
    }

    if (crear.length) {
      await this.hasura.mutate(
        `mutation Avisos($objects: [notificacion_insert_input!]!) {
          insert_notificacion(objects: $objects) { affected_rows }
        }`,
        { objects: crear },
      );
    }
    if (cerrar.length) {
      await this.hasura.mutate(
        `mutation CerrarAvisos($ids: [uuid!]!) {
          update_notificacion(where: { id: { _in: $ids } }, _set: { resuelta: true }) { affected_rows }
        }`,
        { ids: [...new Set(cerrar)] },
      );
    }
  }

  private async insertarNotificaciones(
    objetos: Record<string, unknown>[],
  ): Promise<void> {
    if (!objetos.length) return;
    const existentes = await this.hasura.query<{
      notificacion: {
        tipo: string;
        rol_destino: string;
        lote_id: string | null;
      }[];
    }>(
      `query AvisosExistentes($lotes: [uuid!]!) {
        notificacion(where: {
          resuelta: { _eq: false },
          lote_id: { _in: $lotes }
        }) { tipo rol_destino lote_id }
      }`,
      { lotes: [...new Set(objetos.map((o) => o.lote_id as string))] },
    );
    const claves = new Set(
      existentes.notificacion.map(
        (n) => `${n.tipo}|${n.rol_destino}|${n.lote_id}`,
      ),
    );
    const nuevos = objetos.filter(
      (o) => !claves.has(`${o.tipo}|${o.rol_destino}|${o.lote_id}`),
    );
    if (!nuevos.length) return;
    await this.hasura.mutate(
      `mutation NuevosAvisos($objects: [notificacion_insert_input!]!) {
        insert_notificacion(objects: $objects) { affected_rows }
      }`,
      { objects: nuevos },
    );
  }

  /**
   * Todo lo que la web-app necesita para pintar sus pantallas.
   * Sin `desde` es la carga completa (lo vigente y lo reciente). Con `desde` (el cursor
   * de la respuesta anterior) solo trae lo que cambió: así el volumen no crece con los
   * años de historia. El historial completo se consulta paginado (/movimientos, kardex).
   */
  async snapshot(usuario: SesionJwt, desde?: string) {
    await this.prepararMantenimiento(true);
    const cursor = new Date().toISOString();
    const momento = desde ? Date.parse(desde) : NaN;
    const porCambios =
      Number.isFinite(momento) &&
      Date.now() - momento < MAX_EDAD_CURSOR_MS &&
      momento <= Date.now() + MARGEN_CAMBIOS_MS;

    const data = porCambios
      ? await this.consultaCambios(
          usuario.rol,
          new Date(momento - MARGEN_CAMBIOS_MS).toISOString(),
        )
      : await this.consultaCompleta(usuario.rol);
    await this.completarLotes(data);

    const config = data.configuracion[0];
    if (!config) throw new Error('Falta la fila de configuración.');
    const cfg = configuracionDto(config);

    return {
      completo: !porCambios,
      cursor,
      usuarios: data.usuario.map(usuarioDto),
      formas: data.forma_farmaceutica.map(itemCatalogoDto),
      presentaciones: data.presentacion.map(itemCatalogoDto),
      // Sin lotes anidados: van en `lotes` una sola vez
      productos: data.producto.map((p) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { lotes, stock, ...resto } = productoDto(p, config);
        return resto;
      }),
      lotes: data.lote.map((l) =>
        loteDto(l, cfg, l.producto?.nombre_comercial),
      ),
      movimientos: data.movimiento.map(movimientoDto),
      ventas: data.venta.map(ventaDto),
      devoluciones: data.devolucion.map(devolucionDto),
      faltantes: data.faltante.map(faltanteDto),
      incidentes: data.incidente.map(incidenteDto),
      notificaciones: data.notificacion
        .map((n) => notificacionDto(n, usuario.sub))
        .filter((n) => !n.descartada),
      configuracion: cfg,
    };
  }

  private consultaCompleta(rol: string): Promise<SyncData> {
    let promesa = this.snapshotsEnCurso.get(rol);
    if (promesa) return promesa;
    const hoy = hoyISO();
    promesa = this.hasura.query<SyncData>(
      `query Sync($rol: String!, $recientes: timestamptz!, $lotesCerrados: timestamptz!) {
        producto(order_by: { nombre_comercial: asc }) { ${PRODUCTO_BASE_FIELDS} }
        lote(
          where: { _or: [
            { estado: { _in: ["disponible", "cuarentena", "vencido"] } },
            { cantidad: { _gt: 0 } },
            { updated_at: { _gte: $lotesCerrados } },
            { faltantes: { estado: { _eq: "abierto" } } }
          ] },
          order_by: { fecha_vencimiento: asc }
        ) { ${LOTE_SYNC_FIELDS} }
        movimiento(where: { fecha: { _gte: $recientes } }, order_by: { fecha: desc }, limit: 2000) { ${MOVIMIENTO_FIELDS} }
        venta(where: { fecha: { _gte: $recientes } }, order_by: { numero: desc }, limit: 500) { ${VENTA_FIELDS} }
        devolucion(order_by: { fecha: desc }, limit: 100) { ${DEVOLUCION_FIELDS} }
        faltante(
          where: { _or: [{ estado: { _eq: "abierto" } }, { reportado_en: { _gte: $recientes } }] },
          order_by: { reportado_en: desc }
        ) { ${FALTANTE_FIELDS} }
        incidente(
          where: { _or: [{ estado: { _eq: "abierto" } }, { abierto_en: { _gte: $lotesCerrados } }] },
          order_by: { abierto_en: desc }
        ) { ${INCIDENTE_FIELDS} }
        notificacion(
          where: { resuelta: { _eq: false }, rol_destino: { _eq: $rol } },
          order_by: { creada_en: desc }
        ) { ${NOTIFICACION_FIELDS} }
        usuario(order_by: { nombre: asc }) { ${USUARIO_FIELDS} }
        configuracion(where: { id: { _eq: 1 } }) { ${CONFIGURACION_FIELDS} }
        forma_farmaceutica(order_by: { nombre: asc }) { id nombre activo }
        presentacion(order_by: { nombre: asc }) { id nombre activo }
      }`,
      {
        rol,
        recientes: inicioDia(sumarDias(hoy, -DIAS_RECIENTES)),
        lotesCerrados: inicioDia(sumarDias(hoy, -DIAS_LOTES_CERRADOS)),
      },
    );
    this.snapshotsEnCurso.set(rol, promesa);
    const limpiar = () => {
      if (this.snapshotsEnCurso.get(rol) === promesa) {
        this.snapshotsEnCurso.delete(rol);
      }
    };
    void promesa.then(limpiar, limpiar);
    return promesa;
  }

  private consultaCambios(rol: string, desde: string): Promise<SyncData> {
    return this.hasura.query<SyncData>(
      `query SyncCambios($rol: String!, $desde: timestamptz!) {
        producto(where: { updated_at: { _gt: $desde } }) { ${PRODUCTO_BASE_FIELDS} }
        lote(where: { updated_at: { _gt: $desde } }) { ${LOTE_SYNC_FIELDS} }
        movimiento(where: { fecha: { _gt: $desde } }, order_by: { fecha: desc }, limit: 2000) { ${MOVIMIENTO_FIELDS} }
        venta(where: { fecha: { _gt: $desde } }, order_by: { numero: desc }, limit: 500) { ${VENTA_FIELDS} }
        devolucion(where: { fecha: { _gt: $desde } }) { ${DEVOLUCION_FIELDS} }
        faltante(where: { _or: [{ reportado_en: { _gt: $desde } }, { resuelto_en: { _gt: $desde } }] }) { ${FALTANTE_FIELDS} }
        incidente(where: { _or: [{ abierto_en: { _gt: $desde } }, { cerrado_en: { _gt: $desde } }] }) { ${INCIDENTE_FIELDS} }
        notificacion(
          where: { resuelta: { _eq: false }, rol_destino: { _eq: $rol } },
          order_by: { creada_en: desc }
        ) { ${NOTIFICACION_FIELDS} }
        usuario(where: { updated_at: { _gt: $desde } }) { ${USUARIO_FIELDS} }
        configuracion(where: { id: { _eq: 1 } }) { ${CONFIGURACION_FIELDS} }
        forma_farmaceutica(order_by: { nombre: asc }) { id nombre activo }
        presentacion(order_by: { nombre: asc }) { id nombre activo }
      }`,
      { rol, desde },
    );
  }

  /**
   * Los movimientos, ventas, faltantes, incidentes y devoluciones que viajan apuntan a
   * lotes: si alguno de esos lotes no vino (cerrado hace tiempo), se agrega, para que la
   * app siempre encuentre el lote de lo que muestra.
   */
  private async completarLotes(data: SyncData): Promise<void> {
    const tengo = new Set(data.lote.map((l) => l.id));
    const faltan = new Set<string>();
    const ver = (id: string | null | undefined) => {
      if (id && !tengo.has(id)) faltan.add(id);
    };
    data.movimiento.forEach((m) => ver(m.lote_id));
    data.venta.forEach((v) => v.detalles?.forEach((d) => ver(d.lote_id)));
    data.devolucion.forEach((d) => ver(d.lote_id));
    data.faltante.forEach((f) => ver(f.lote_id));
    data.incidente.forEach((i) => ver(i.lote_id));
    data.notificacion.forEach((n) => ver(n.lote_id));
    if (!faltan.size) return;
    const extra = await this.hasura.query<{ lote: LoteRow[] }>(
      `query LotesReferidos($ids: [uuid!]!) {
        lote(where: { id: { _in: $ids } }) { ${LOTE_SYNC_FIELDS} }
      }`,
      { ids: [...faltan] },
    );
    data.lote.push(...extra.lote);
  }
}
