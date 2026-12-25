import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { hoyISO, sumarDias } from '../common/fechas';
import type { Rol } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';
import { InventoryService, MOTIVOS_AJUSTE } from './inventory.service';

export type TipoConteo = 'ciclico' | 'general' | 'libre';
export type Rotacion = 'alta' | 'media' | 'baja';
type Estado =
  'pendiente' | 'recontar' | 'por_aprobar' | 'correcto' | 'aprobado';

export const DIAS_ROTACION: Record<Rotacion, number> = {
  alta: 7,
  media: 30,
  baja: 90,
};
const ABIERTOS: Estado[] = ['pendiente', 'recontar', 'por_aprobar'];

/** Por qué no cuadró. La elige quien aprueba, después de revisar los movimientos. */
export const CAUSAS: Record<string, string> = {
  facturacion: 'error_facturacion',
  ingreso: 'error_ingreso',
  sin_explicacion: 'sin_explicacion',
};
/** Si el lote nunca ha cuadrado, se revisan estos días. */
const DIAS_REVISION = 90;

/** Administrador y regente pueden revisar también lo que contaron; los demás aprobadores, solo lo ajeno. */
const bloqueado = (contadoPor: unknown, usuarioId: string, rol: Rol) =>
  contadoPor === usuarioId && rol !== 'administrador' && rol !== 'regente';

interface MovimientoRevision {
  id: string;
  lote_id: string;
  tipo: string;
  cantidad: number;
  fecha: string;
  documento: string | null;
  motivo: string | null;
  usuario: { nombre: string } | null;
  venta: { numero: string | number } | null;
}

interface LoteConteo {
  id: string;
  producto_id: string;
  codigo: string;
  cantidad: number;
  estado: string;
  retenido: boolean;
  fecha_vencimiento: string;
}
interface ConteoRow {
  id: string;
  tipo: TipoConteo;
  lote_id: string;
  estado: Estado;
  asignado: string;
  primer_contado: number | null;
  contado: number | null;
  sistema: number | null;
  contado_por: string | null;
  contado_en: string | null;
  resuelto_por: string | null;
  resuelto_en: string | null;
  creado_en: string;
}

const CAMPOS = `creado_en id tipo lote_id estado asignado primer_contado contado sistema contado_por contado_en resuelto_por resuelto_en`;
const LOTE = `id producto_id codigo cantidad estado retenido fecha_vencimiento`;

/** ABC por cajas vendidas en 90 días: el 20 % que más sale es alta, el 30 % siguiente media y el resto baja. */
export function rotaciones(productos: string[], vendidas: Map<string, number>) {
  const conVentas = productos
    .filter((p) => (vendidas.get(p) ?? 0) > 0)
    .sort((a, b) => vendidas.get(b)! - vendidas.get(a)!);
  const nAlta = Math.ceil(conVentas.length * 0.2);
  const nMedia = Math.ceil(conVentas.length * 0.3);
  const out = new Map<string, Rotacion>(productos.map((p) => [p, 'baja']));
  conVentas.forEach((p, i) => {
    if (i < nAlta) out.set(p, 'alta');
    else if (i < nAlta + nMedia) out.set(p, 'media');
  });
  return out;
}

/** Un producto «se está agotando» cuando en total le quedan menos de estas cajas. */
export const POCAS_CAJAS = 3;

/**
 * Lotes para verificar porque el producto está saliendo y le quedan pocas cajas: tienen que haber
 * tenido una salida después de su último conteo, para no pedir el mismo lote todos los días.
 */
export function porAgotarse(
  lotes: { id: string; producto_id: string; cantidad: number }[],
  salidas: { lote_id: string; fecha: string }[],
  ultimoConteo: Map<string, string>,
  ocupados: Set<string>,
) {
  const total = new Map<string, number>();
  for (const l of lotes)
    total.set(l.producto_id, (total.get(l.producto_id) ?? 0) + l.cantidad);
  const ultimaSalida = new Map<string, number>();
  for (const s of salidas) {
    const t = Date.parse(s.fecha);
    if (t > (ultimaSalida.get(s.lote_id) ?? 0)) ultimaSalida.set(s.lote_id, t);
  }
  return lotes.filter((l) => {
    const salio = ultimaSalida.get(l.id);
    const contado = ultimoConteo.get(l.id);
    return (
      !ocupados.has(l.id) &&
      total.get(l.producto_id)! < POCAS_CAJAS &&
      salio !== undefined &&
      (!contado || salio > Date.parse(contado))
    );
  });
}

export interface Avance {
  hechos: number;
  total: number;
}

/**
 * Avance de cada grupo: por rotación, los lotes contados dentro de su plazo; en el general,
 * lo contado desde que se abrió la ronda que sigue pendiente.
 */
export function avance(
  lotes: { id: string; producto_id: string }[],
  rot: Map<string, Rotacion>,
  hechos: { lote_id: string; tipo: TipoConteo; contado_en: string }[],
  generalAbiertos: { creado_en: string }[],
  hoy: string,
) {
  const out: Record<Rotacion | 'general', Avance> = {
    alta: { hechos: 0, total: 0 },
    media: { hechos: 0, total: 0 },
    baja: { hechos: 0, total: 0 },
    general: { hechos: 0, total: 0 },
  };
  for (const l of lotes) {
    const r = rot.get(l.producto_id) ?? 'baja';
    const desde = sumarDias(hoy, -DIAS_ROTACION[r]);
    out[r].total += 1;
    if (
      hechos.some(
        (h) => h.lote_id === l.id && h.contado_en.slice(0, 10) > desde,
      )
    )
      out[r].hechos += 1;
  }
  if (generalAbiertos.length) {
    const inicio = generalAbiertos.map((c) => c.creado_en).sort()[0];
    const listos = hechos.filter(
      (h) => h.tipo === 'general' && h.contado_en >= inicio,
    ).length;
    out.general = { hechos: listos, total: listos + generalAbiertos.length };
  }
  return out;
}

import { tieneEan } from '../common/ean';

@Injectable()
export class ConteosService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
    private readonly inventario: InventoryService,
  ) {}

  private async lotesConExistencia(productoId?: string) {
    const where: Record<string, unknown> = {
      _or: [{ cantidad: { _gt: 0 } }, { retenido: { _eq: true } }],
      estado: { _neq: 'devuelto' },
      ...(productoId ? { producto_id: { _eq: productoId } } : {}),
    };
    const data = await this.hasura.query<{ lote: LoteConteo[] }>(
      `query LotesConteo($where: lote_bool_exp!) { lote(where: $where) { ${LOTE} } }`,
      { where },
    );
    return data.lote;
  }

  private async rotacionPorProducto(productos: string[]) {
    const data = await this.hasura.query<{
      movimiento: { cantidad: number; lote: { producto_id: string } }[];
    }>(
      `query Rotacion($desde: timestamptz!) {
        movimiento(where: { tipo: { _eq: "salida" }, fecha: { _gte: $desde } }) { cantidad lote { producto_id } }
      }`,
      { desde: `${sumarDias(hoyISO(), -90)}T00:00:00-05:00` },
    );
    const vendidas = new Map<string, number>();
    for (const m of data.movimiento) {
      vendidas.set(
        m.lote.producto_id,
        (vendidas.get(m.lote.producto_id) ?? 0) - m.cantidad,
      );
    }
    return rotaciones(productos, vendidas);
  }

  private async abiertos() {
    const data = await this.hasura.query<{ conteo: ConteoRow[] }>(
      `query ConteosAbiertos($estados: [String!]!) {
        conteo(where: { estado: { _in: $estados } }, order_by: { creado_en: asc }) { ${CAMPOS} }
      }`,
      { estados: ABIERTOS },
    );
    return data.conteo;
  }

  private async insertar(
    tipo: TipoConteo,
    loteIds: string[],
    reintento = false,
  ): Promise<void> {
    if (!loteIds.length) return;
    try {
      await this.hasura.mutate(
        `mutation NuevosConteos($filas: [conteo_insert_input!]!) { insert_conteo(objects: $filas) { affected_rows } }`,
        {
          filas: loteIds.map((lote_id) => ({
            tipo,
            lote_id,
            asignado: hoyISO(),
          })),
        },
      );
    } catch (e) {
      // Otro teléfono asignó alguno de estos lotes al tiempo (índice único): se insertan solo los que faltan
      if (
        reintento ||
        !(e instanceof Error) ||
        !/unique|conteo_abierto_por_lote/i.test(e.message)
      )
        throw e;
      const ocupados = new Set((await this.abiertos()).map((c) => c.lote_id));
      await this.insertar(
        tipo,
        loteIds.filter((id) => !ocupados.has(id)),
        true,
      );
    }
  }

  /** Tanda del día: reparte los lotes vencidos de conteo para cumplir 7 / 30 / 90 días. */
  private async asignarCiclicos(
    lotes: LoteConteo[],
    rot: Map<string, Rotacion>,
    abiertos: ConteoRow[],
  ) {
    const hoy = hoyISO();
    const data = await this.hasura.query<{
      hechos: { lote_id: string; contado_en: string }[];
      hoy: { aggregate: { count: number } };
    }>(
      `query Ciclicos($desde: timestamptz!, $hoy: date!) {
        hechos: conteo(where: { estado: { _in: ["correcto", "aprobado"] }, contado_en: { _gte: $desde } }) { lote_id contado_en }
        hoy: conteo_aggregate(where: { tipo: { _eq: "ciclico" }, asignado: { _eq: $hoy } }) { aggregate { count } }
      }`,
      { desde: `${sumarDias(hoy, -90)}T00:00:00-05:00`, hoy },
    );
    const ultimo = new Map<string, string>();
    for (const h of data.hechos) {
      const d = h.contado_en.slice(0, 10);
      if (d > (ultimo.get(h.lote_id) ?? '')) ultimo.set(h.lote_id, d);
    }
    const cuenta = { alta: 0, media: 0, baja: 0 };
    for (const l of lotes) cuenta[rot.get(l.producto_id) ?? 'baja'] += 1;
    const cupo = Math.ceil(
      cuenta.alta / DIAS_ROTACION.alta +
        cuenta.media / DIAS_ROTACION.media +
        cuenta.baja / DIAS_ROTACION.baja,
    );
    const pendientesCiclicos = abiertos.filter(
      (c) => c.tipo === 'ciclico' && c.estado !== 'por_aprobar',
    ).length;
    const faltan = Math.min(
      cupo - data.hoy.aggregate.count,
      cupo * 3 - pendientesCiclicos,
    );
    if (faltan <= 0) return false;

    const ocupados = new Set(abiertos.map((c) => c.lote_id));
    const orden: Rotacion[] = ['alta', 'media', 'baja'];
    const elegidos = lotes
      .filter((l) => {
        const u = ultimo.get(l.id);
        return (
          !ocupados.has(l.id) &&
          (!u ||
            u <=
              sumarDias(hoy, -DIAS_ROTACION[rot.get(l.producto_id) ?? 'baja']))
        );
      })
      .sort((a, b) => {
        const r =
          orden.indexOf(rot.get(a.producto_id) ?? 'baja') -
          orden.indexOf(rot.get(b.producto_id) ?? 'baja');
        return (
          r || (ultimo.get(a.id) ?? '').localeCompare(ultimo.get(b.id) ?? '')
        );
      })
      .slice(0, faltan);
    await this.insertar(
      'ciclico',
      elegidos.map((l) => l.id),
    );
    return elegidos.length > 0;
  }

  /** Añade a la rotación los productos que están saliendo y quedan con menos de 3 cajas. */
  private async asignarPorAgotarse(abiertos: ConteoRow[]) {
    const desde = `${sumarDias(hoyISO(), -30)}T00:00:00-05:00`;
    const data = await this.hasura.query<{
      salidas: {
        lote_id: string;
        fecha: string;
        lote: { producto_id: string };
      }[];
      hechos: { lote_id: string; contado_en: string }[];
    }>(
      `query PorAgotarse($desde: timestamptz!) {
        salidas: movimiento(where: { tipo: { _eq: "salida" }, fecha: { _gte: $desde } }) { lote_id fecha lote { producto_id } }
        hechos: conteo(where: { estado: { _in: ["correcto", "aprobado"] }, contado_en: { _gte: $desde } }, order_by: { contado_en: asc }) { lote_id contado_en }
      }`,
      { desde },
    );
    if (!data.salidas.length) return false;
    // Incluye los lotes que quedaron en cero: también hay que confirmar que no queda nada
    const { lote } = await this.hasura.query<{ lote: LoteConteo[] }>(
      `query LotesVendidos($ids: [uuid!]!) { lote(where: { producto_id: { _in: $ids }, estado: { _neq: "devuelto" } }) { ${LOTE} } }`,
      { ids: [...new Set(data.salidas.map((s) => s.lote.producto_id))] },
    );
    const elegidos = porAgotarse(
      lote,
      data.salidas,
      new Map(data.hechos.map((h) => [h.lote_id, h.contado_en])),
      new Set(abiertos.map((c) => c.lote_id)),
    );
    await this.insertar(
      'ciclico',
      elegidos.map((l) => l.id),
    );
    return elegidos.length > 0;
  }

  /** Un faltante reportado en mostrador deja el lote retenido: se pide contarlo ya, sin esperar su turno. */
  private async asignarFaltantes(abiertos: ConteoRow[]) {
    const data = await this.hasura.query<{ faltante: { lote_id: string }[] }>(
      `query FaltantesAbiertos { faltante(where: { estado: { _eq: "abierto" } }) { lote_id } }`,
    );
    const ocupados = new Set(abiertos.map((c) => c.lote_id));
    const nuevos = [...new Set(data.faltante.map((f) => f.lote_id))].filter(
      (id) => !ocupados.has(id),
    );
    await this.insertar('ciclico', nuevos);
    return nuevos.length > 0;
  }

  private async aprobadores() {
    const data = await this.hasura.query<{
      conteo_aprobador: { usuario_id: string }[];
    }>(`query Aprobadores { conteo_aprobador { usuario_id } }`);
    return data.conteo_aprobador.map((a) => a.usuario_id);
  }

  private async puedeAprobar(usuarioId: string, rol: Rol) {
    return (
      rol === 'administrador' || (await this.aprobadores()).includes(usuarioId)
    );
  }

  /**
   * Lo que hay por contar. Es un conteo ciego: nunca se envía la cantidad del sistema ni lo contado.
   */
  async listar(usuarioId: string, rol: Rol) {
    const lotes = await this.lotesConExistencia();
    let abiertos = await this.abiertos();
    if (await this.asignarFaltantes(abiertos)) abiertos = await this.abiertos();
    // La rotación también se calcula para lo que ya está asignado y se agotó
    const productos = [...new Set(lotes.map((l) => l.producto_id))];
    let rot = await this.rotacionPorProducto(productos);
    if (await this.asignarCiclicos(lotes, rot, abiertos))
      abiertos = await this.abiertos();
    if (await this.asignarPorAgotarse(abiertos))
      abiertos = await this.abiertos();

    const porLote = new Map(lotes.map((l) => [l.id, l]));
    const sinLote = abiertos
      .filter((c) => !porLote.has(c.lote_id))
      .map((c) => c.lote_id);
    if (sinLote.length) {
      // El lote se agotó después de asignarlo: igual se muestra, para confirmar que no quedan cajas
      const data = await this.hasura.query<{ lote: LoteConteo[] }>(
        `query LotesAgotados($ids: [uuid!]!) { lote(where: { id: { _in: $ids } }) { ${LOTE} } }`,
        { ids: sinLote },
      );
      for (const l of data.lote) porLote.set(l.id, l);
      const agotados = data.lote
        .map((l) => l.producto_id)
        .filter((p) => !productos.includes(p));
      if (agotados.length)
        rot = await this.rotacionPorProducto([
          ...productos,
          ...new Set(agotados),
        ]);
    }

    const pendientes = abiertos
      .filter((c) => c.estado !== 'por_aprobar' && porLote.has(c.lote_id))
      .map((c) => {
        const l = porLote.get(c.lote_id)!;
        return {
          id: c.id,
          tipo: c.tipo,
          estado: c.estado as 'pendiente' | 'recontar',
          loteId: l.id,
          lote: l.codigo,
          vence: l.fecha_vencimiento,
          productoId: l.producto_id,
          rotacion: rot.get(l.producto_id) ?? 'baja',
        };
      });
    const hoy = hoyISO();
    const data = await this.hasura.query<{
      conteo: { lote_id: string; tipo: TipoConteo; contado_en: string }[];
    }>(
      `query Avance($desde: timestamptz!) {
        conteo(where: { estado: { _in: ["correcto", "aprobado", "por_aprobar"] }, contado_en: { _gte: $desde } }) { lote_id tipo contado_en }
      }`,
      { desde: `${sumarDias(hoy, -90)}T00:00:00-05:00` },
    );
    return {
      pendientes,
      avance: avance(
        lotes,
        rot,
        data.conteo,
        abiertos.filter(
          (c) => c.tipo === 'general' && c.estado !== 'por_aprobar',
        ),
        hoy,
      ),
      porAprobar: abiertos.filter((c) => c.estado === 'por_aprobar').length,
      puedeAprobar: await this.puedeAprobar(usuarioId, rol),
    };
  }

  async iniciarGeneral() {
    const lotes = await this.lotesConExistencia();
    const abiertos = await this.abiertos();
    // Lo que ya estaba pendiente pasa a formar parte del conteo general
    await this.hasura.mutate(
      `mutation AGeneral { update_conteo(where: { estado: { _in: ["pendiente", "recontar"] } }, _set: { tipo: "general" }) { affected_rows } }`,
    );
    const ocupados = new Set(abiertos.map((c) => c.lote_id));
    await this.insertar(
      'general',
      lotes.filter((l) => !ocupados.has(l.id)).map((l) => l.id),
    );
    return { ok: true };
  }

  async iniciarLibre(productoId?: string) {
    if (!productoId)
      throw new ApiError(422, 'PRODUCTO_REQUERIDO', 'Elige el producto.');
    const lotes = await this.lotesConExistencia(productoId);
    if (!lotes.length) {
      throw new ApiError(
        409,
        'SIN_EXISTENCIAS',
        'Ese producto no tiene lotes con existencias para contar.',
      );
    }
    const ocupados = new Set((await this.abiertos()).map((c) => c.lote_id));
    await this.insertar(
      'libre',
      lotes.filter((l) => !ocupados.has(l.id)).map((l) => l.id),
    );
    return { ok: true };
  }

  private async porId(id: string) {
    const data = await this.hasura.query<{ conteo: ConteoRow[] }>(
      `query Conteo($id: uuid!) { conteo(where: { id: { _eq: $id } }) { ${CAMPOS} } }`,
      { id },
    );
    if (!data.conteo[0])
      throw new ApiError(
        404,
        'CONTEO_NO_ENCONTRADO',
        'Ese conteo ya no existe.',
      );
    return data.conteo[0];
  }

  /** Cambia el conteo solo si sigue en el estado esperado (dos personas no pueden pisarse). */
  private async cambiar(
    id: string,
    estado: Estado,
    datos: Record<string, unknown>,
  ) {
    const r = await this.hasura.mutate<{
      update_conteo: { affected_rows: number };
    }>(
      `mutation CambiarConteo($id: uuid!, $estado: String!, $datos: conteo_set_input!) {
        update_conteo(where: { id: { _eq: $id }, estado: { _eq: $estado } }, _set: $datos) { affected_rows }
      }`,
      { id, estado, datos },
    );
    if (!r.update_conteo.affected_rows) {
      throw new ApiError(
        409,
        'CONTEO_CAMBIADO',
        'Otra persona ya registró este conteo.',
      );
    }
  }

  async contar(
    id: string,
    dto: { cantidad?: number; ean?: string },
    usuarioId: string,
  ) {
    const cantidad = Number(dto.cantidad);
    if (
      dto.cantidad === undefined ||
      !Number.isInteger(cantidad) ||
      cantidad < 0
    ) {
      throw new ApiError(
        422,
        'CANTIDAD_INVALIDA',
        'Escribe cuántas cajas contaste.',
      );
    }
    const conteo = await this.porId(id);
    if (conteo.estado !== 'pendiente' && conteo.estado !== 'recontar') {
      throw new ApiError(409, 'CONTEO_CAMBIADO', 'Este conteo ya se registró.');
    }
    const lote = await this.datos.lotePorId(conteo.lote_id);
    if (!lote)
      throw new ApiError(404, 'LOTE_NO_ENCONTRADO', 'El lote no existe.');
    const producto = await this.datos.productoPorId(lote.producto_id);
    const ean = (dto.ean ?? '').replace(/\D/g, '');
    if (producto?.ean && !tieneEan(producto, ean)) {
      throw new ApiError(
        422,
        'EAN_NO_COINCIDE',
        'El código escaneado no es de este producto.',
      );
    }

    const marca = {
      contado: cantidad,
      sistema: lote.cantidad,
      contado_por: usuarioId,
      contado_en: new Date().toISOString(),
    };
    if (cantidad === lote.cantidad) {
      await this.cambiar(id, conteo.estado, { ...marca, estado: 'correcto' });
      if (lote.retenido) await this.liberar(lote.id, usuarioId);
      return { resultado: 'correcto' as const };
    }
    if (conteo.estado === 'pendiente') {
      await this.cambiar(id, 'pendiente', {
        estado: 'recontar',
        primer_contado: cantidad,
      });
      return { resultado: 'recontar' as const };
    }
    await this.cambiar(id, 'recontar', { ...marca, estado: 'por_aprobar' });
    return { resultado: 'por_aprobar' as const };
  }

  /** El conteo cuadró: un lote retenido por faltante vuelve a la venta. */
  private async liberar(loteId: string, usuarioId: string) {
    await this.hasura.mutate(
      `mutation Liberar($loteId: uuid!, $usuarioId: uuid!, $ahora: timestamptz!) {
        update_lote_by_pk(pk_columns: { id: $loteId }, _set: { retenido: false }) { id }
        update_faltante(where: { lote_id: { _eq: $loteId }, estado: { _eq: "abierto" } }, _set: { estado: "resuelto", resuelto_por: $usuarioId, resuelto_en: $ahora }) { affected_rows }
        update_notificacion(where: { lote_id: { _eq: $loteId }, tipo: { _eq: "faltante" }, resuelta: { _eq: false } }, _set: { resuelta: true }) { affected_rows }
      }`,
      { loteId, usuarioId, ahora: new Date().toISOString() },
    );
  }

  /** Bandeja de aprobación. Quien no puede resolver un conteo tampoco ve sus cifras. */
  async bandeja(usuarioId: string, rol: Rol) {
    if (!(await this.puedeAprobar(usuarioId, rol))) {
      throw new ApiError(
        403,
        'SIN_PERMISO',
        'No estás asignado para aprobar conteos.',
      );
    }
    const data = await this.hasura.query<{ conteo: ConteoRow[] }>(
      `query Bandeja { conteo(where: { estado: { _eq: "por_aprobar" } }, order_by: { contado_en: asc }) { ${CAMPOS} } }`,
    );
    if (!data.conteo.length) return [];
    const lotes = await this.hasura.query<{ lote: LoteConteo[] }>(
      `query LotesBandeja($ids: [uuid!]!) { lote(where: { id: { _in: $ids } }) { ${LOTE} } }`,
      { ids: data.conteo.map((c) => c.lote_id) },
    );
    const porLote = new Map(lotes.lote.map((l) => [l.id, l]));
    const revision = await this.revision(data.conteo.map((c) => c.lote_id));
    return data.conteo.map((c) => {
      const l = porLote.get(c.lote_id);
      const propio = bloqueado(c.contado_por, usuarioId, rol);
      const mio = c.contado_por === usuarioId;
      const dif = (c.contado ?? 0) - (c.sistema ?? 0);
      const contadoEn = Date.parse(c.contado_en ?? '');
      // Otro lote del mismo producto con la diferencia contraria: se pudo vender el lote equivocado
      const cruzados = data.conteo.flatMap((o) => {
        const lo = porLote.get(o.lote_id);
        const d = (o.contado ?? 0) - (o.sistema ?? 0);
        return o.id !== c.id &&
          !bloqueado(o.contado_por, usuarioId, rol) &&
          lo?.producto_id === l?.producto_id &&
          d * dif < 0
          ? [{ lote: lo!.codigo, diferencia: d }]
          : [];
      });
      return {
        id: c.id,
        tipo: c.tipo,
        lote: l?.codigo ?? '',
        productoId: l?.producto_id ?? '',
        contadoPor: c.contado_por,
        contadoEn: c.contado_en,
        propio,
        mio,
        sistema: propio ? null : c.sistema,
        primero: propio ? null : c.primer_contado,
        segundo: propio ? null : c.contado,
        ultimoCorrecto: propio
          ? null
          : (revision.ultimo.get(c.lote_id) ?? null),
        cruzados: propio ? [] : cruzados,
        movimientos: propio
          ? []
          : revision.movimientos
              .filter((m) => m.lote_id === c.lote_id)
              .map((m) => ({
                id: m.id,
                tipo: m.tipo,
                cantidad: m.cantidad,
                fecha: m.fecha,
                documento: m.venta ? String(m.venta.numero) : m.documento,
                motivo: m.motivo,
                usuario: m.usuario?.nombre ?? null,
                despues: Date.parse(m.fecha) > contadoEn,
              })),
      };
    });
  }

  /** Desde cuándo mirar cada lote (su último conteo que cuadró) y qué se movió desde entonces. */
  private async revision(loteIds: string[]) {
    const { hechos } = await this.hasura.query<{
      hechos: { lote_id: string; contado_en: string }[];
    }>(
      `query UltimosCorrectos($ids: [uuid!]!) {
        hechos: conteo(where: { lote_id: { _in: $ids }, estado: { _in: ["correcto", "aprobado"] } }, order_by: { contado_en: desc }) { lote_id contado_en }
      }`,
      { ids: loteIds },
    );
    const ultimo = new Map<string, string>();
    for (const h of hechos)
      if (!ultimo.has(h.lote_id)) ultimo.set(h.lote_id, h.contado_en);
    const tope = `${sumarDias(hoyISO(), -DIAS_REVISION)}T00:00:00-05:00`;
    const { movimiento } = await this.hasura.query<{
      movimiento: MovimientoRevision[];
    }>(
      `query MovimientosRevision($where: movimiento_bool_exp!) {
        movimiento(where: $where, order_by: { fecha: desc }) { id lote_id tipo cantidad fecha documento motivo usuario { nombre } venta { numero } }
      }`,
      {
        where: {
          _or: loteIds.map((id) => ({
            lote_id: { _eq: id },
            fecha: { _gte: ultimo.get(id) ?? tope },
          })),
        },
      },
    );
    return { ultimo, movimientos: movimiento };
  }

  /** Diferencias aprobadas con su causa. */
  async diferencias(usuarioId: string, rol: Rol) {
    if (!(await this.puedeAprobar(usuarioId, rol))) {
      throw new ApiError(
        403,
        'SIN_PERMISO',
        'No estás asignado para aprobar conteos.',
      );
    }
    const porMotivo = new Map(
      Object.entries(CAUSAS).map(([causa, clave]) => [
        MOTIVOS_AJUSTE[clave],
        causa,
      ]),
    );
    const { movimiento } = await this.hasura.query<{
      movimiento: (MovimientoRevision & {
        lote: { codigo: string; producto: { nombre_comercial: string } };
      })[];
    }>(
      `query Diferencias($motivos: [String!]!, $desde: timestamptz!) {
        movimiento(where: { tipo: { _eq: "ajuste" }, motivo: { _in: $motivos }, fecha: { _gte: $desde } }, order_by: { fecha: desc }) {
          id cantidad fecha documento motivo usuario { nombre } lote { codigo producto { nombre_comercial } }
        }
      }`,
      {
        motivos: [...porMotivo.keys()],
        desde: `${sumarDias(hoyISO(), -DIAS_REVISION)}T00:00:00-05:00`,
      },
    );
    return movimiento.map((m) => ({
      id: m.id,
      causa: porMotivo.get(m.motivo ?? '')!,
      cantidad: m.cantidad,
      fecha: m.fecha,
      nota: m.documento,
      aprobo: m.usuario?.nombre ?? null,
      producto: m.lote.producto.nombre_comercial,
      lote: m.lote.codigo,
    }));
  }

  async resolver(
    id: string,
    accion: string | undefined,
    usuarioId: string,
    rol: Rol,
    causa?: string,
    nota?: string,
  ) {
    if (accion !== 'aprobar' && accion !== 'recontar') {
      throw new ApiError(
        422,
        'ACCION_INVALIDA',
        'Elige aprobar o pedir recontar.',
      );
    }
    if (!(await this.puedeAprobar(usuarioId, rol))) {
      throw new ApiError(
        403,
        'SIN_PERMISO',
        'No estás asignado para aprobar conteos.',
      );
    }
    const c = await this.porId(id);
    if (c.estado !== 'por_aprobar') {
      throw new ApiError(409, 'CONTEO_CAMBIADO', 'Este conteo ya se resolvió.');
    }
    if (bloqueado(c.contado_por, usuarioId, rol)) {
      throw new ApiError(
        403,
        'CONTEO_PROPIO',
        'Lo debe revisar una persona diferente a la que lo contó.',
      );
    }
    if (accion === 'recontar') {
      await this.cambiar(id, 'por_aprobar', {
        estado: 'pendiente',
        primer_contado: null,
        contado: null,
        sistema: null,
        contado_por: null,
        contado_en: null,
      });
      return { ok: true };
    }
    // La diferencia se mide contra lo que había al contar, así las ventas posteriores no se pierden
    const diferencia = (c.contado ?? 0) - (c.sistema ?? 0);
    if (diferencia !== 0 && !CAUSAS[causa ?? '']) {
      throw new ApiError(422, 'CAUSA_REQUERIDA', 'Elige qué pasó.');
    }
    await this.cambiar(id, 'por_aprobar', {
      estado: 'aprobado',
      resuelto_por: usuarioId,
      resuelto_en: new Date().toISOString(),
    });
    if (diferencia !== 0) {
      try {
        await this.inventario.registrarAjuste(
          {
            loteId: c.lote_id,
            cantidad: diferencia,
            motivo: CAUSAS[causa!],
            soporte: [`Conteo aprobado ${hoyISO()}`, nota?.trim().slice(0, 200)]
              .filter(Boolean)
              .join(' · '),
          },
          usuarioId,
        );
      } catch (e) {
        await this.cambiar(id, 'aprobado', {
          estado: 'por_aprobar',
          resuelto_por: null,
          resuelto_en: null,
        });
        throw e;
      }
    }
    return { ok: true };
  }

  async listarAprobadores() {
    return this.aprobadores();
  }

  async fijarAprobador(usuarioId: string | undefined, activo: boolean) {
    if (!usuarioId)
      throw new ApiError(422, 'USUARIO_REQUERIDO', 'Elige la persona.');
    await this.hasura.mutate(
      activo
        ? `mutation Poner($id: uuid!) { insert_conteo_aprobador(objects: [{ usuario_id: $id }], on_conflict: { constraint: conteo_aprobador_pkey, update_columns: [] }) { affected_rows } }`
        : `mutation Quitar($id: uuid!) { delete_conteo_aprobador(where: { usuario_id: { _eq: $id } }) { affected_rows } }`,
      { id: usuarioId },
    );
    return this.aprobadores();
  }
}
