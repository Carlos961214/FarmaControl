import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { hoyISO, sumarDias } from '../common/fechas';
import type { Rol } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';
import { InventoryService, MOTIVOS_AJUSTE } from './inventory.service';

export type TipoConteo = 'ciclico' | 'general' | 'libre';
export type Meta = 'semanal' | 'bisemanal' | 'mensual';
export type Grupo = Meta | 'misiones';
type Estado =
  'pendiente' | 'recontar' | 'por_aprobar' | 'correcto' | 'aprobado';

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

const METAS: Meta[] = ['semanal', 'bisemanal', 'mensual'];
/** Parte de los productos que sale al azar en cada meta. */
const PARTE: Record<Meta, number> = {
  semanal: 0.1,
  bisemanal: 0.2,
  mensual: 1,
};
/** Un lunes cualquiera: desde él se cuentan las tandas de dos semanas. */
const LUNES_BASE = '2026-01-05';

/** Primer día de la meta en curso. */
export function periodos(hoy: string): Record<Meta, string> {
  const dia = Date.parse(`${hoy}T00:00:00Z`);
  const lunes = sumarDias(hoy, -((new Date(dia).getUTCDay() + 6) % 7));
  const dias = Math.round(
    (dia - Date.parse(`${LUNES_BASE}T00:00:00Z`)) / 86400000,
  );
  return {
    semanal: lunes,
    bisemanal: sumarDias(hoy, -(((dias % 14) + 14) % 14)),
    mensual: `${hoy.slice(0, 7)}-01`,
  };
}

const inicioDe = (fecha: string) => Date.parse(`${fecha}T00:00:00-05:00`);

/**
 * Qué lotes entran en cada meta y cuáles ya se contaron en su periodo. El sorteo depende solo del
 * periodo y del producto, así que no cambia mientras dure ni hace falta guardarlo.
 */
export function planMetas(
  lotes: { id: string; producto_id: string }[],
  hechos: { lote_id: string; contado_en: string }[],
  hoy: string,
) {
  const desde = periodos(hoy);
  const productos = [...new Set(lotes.map((l) => l.producto_id))];
  const plan = {} as Record<
    Meta,
    { miembros: Set<string>; hechos: Set<string> }
  >;
  for (const meta of METAS) {
    const suerte = (p: string) =>
      createHash('sha1').update(`${meta}:${desde[meta]}:${p}`).digest('hex');
    const elegidos = new Set(
      [...productos]
        .sort((a, b) => suerte(a).localeCompare(suerte(b)))
        .slice(0, Math.ceil(productos.length * PARTE[meta])),
    );
    const miembros = new Set(
      lotes.filter((l) => elegidos.has(l.producto_id)).map((l) => l.id),
    );
    const inicio = inicioDe(desde[meta]);
    plan[meta] = {
      miembros,
      hechos: new Set(
        hechos
          .filter(
            (h) =>
              miembros.has(h.lote_id) && Date.parse(h.contado_en) >= inicio,
          )
          .map((h) => h.lote_id),
      ),
    };
  }
  return plan;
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

  private async cambiarTipo(ids: string[], tipo: TipoConteo) {
    if (!ids.length) return;
    await this.hasura.mutate(
      `mutation TipoConteos($ids: [uuid!]!, $tipo: String!) { update_conteo(where: { id: { _in: $ids } }, _set: { tipo: $tipo }) { affected_rows } }`,
      { ids, tipo },
    );
  }

  /**
   * Misiones: lo que se vende y queda con menos de 3 cajas, y los faltantes reportados en mostrador.
   * Si el lote ya estaba en una meta, su conteo pendiente pasa a ser además una misión.
   */
  private async asignarMisiones(abiertos: ConteoRow[]) {
    const desde = `${sumarDias(hoyISO(), -30)}T00:00:00-05:00`;
    const data = await this.hasura.query<{
      salidas: {
        lote_id: string;
        fecha: string;
        lote: { producto_id: string };
      }[];
      hechos: { lote_id: string; contado_en: string }[];
      faltante: { lote_id: string }[];
    }>(
      `query Misiones($desde: timestamptz!) {
        salidas: movimiento(where: { tipo: { _eq: "salida" }, fecha: { _gte: $desde } }) { lote_id fecha lote { producto_id } }
        hechos: conteo(where: { estado: { _in: ["correcto", "aprobado"] }, contado_en: { _gte: $desde } }, order_by: { contado_en: asc }) { lote_id contado_en }
        faltante(where: { estado: { _eq: "abierto" } }) { lote_id }
      }`,
      { desde },
    );
    const ocupados = new Set(
      abiertos
        .filter((c) => c.tipo === 'libre' || c.estado === 'por_aprobar')
        .map((c) => c.lote_id),
    );
    const elegidos = new Set(
      data.faltante.map((f) => f.lote_id).filter((id) => !ocupados.has(id)),
    );
    if (data.salidas.length) {
      // Incluye los lotes que quedaron en cero: también hay que confirmar que no queda nada
      const { lote } = await this.hasura.query<{ lote: LoteConteo[] }>(
        `query LotesVendidos($ids: [uuid!]!) { lote(where: { producto_id: { _in: $ids }, estado: { _neq: "devuelto" } }) { ${LOTE} } }`,
        { ids: [...new Set(data.salidas.map((s) => s.lote.producto_id))] },
      );
      for (const l of porAgotarse(
        lote,
        data.salidas,
        new Map(data.hechos.map((h) => [h.lote_id, h.contado_en])),
        ocupados,
      ))
        elegidos.add(l.id);
    }
    if (!elegidos.size) return false;
    const yaPendientes = abiertos.filter((c) => elegidos.has(c.lote_id));
    for (const c of yaPendientes) elegidos.delete(c.lote_id);
    await this.cambiarTipo(
      yaPendientes.map((c) => c.id),
      'libre',
    );
    await this.insertar('libre', [...elegidos]);
    return true;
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
    const existentes = await this.lotesConExistencia();
    let abiertos = await this.abiertos();
    if (await this.asignarMisiones(abiertos)) abiertos = await this.abiertos();

    const hoy = hoyISO();
    const desde = periodos(hoy);
    const { conteo: hechos } = await this.hasura.query<{
      conteo: { lote_id: string; tipo: TipoConteo; contado_en: string }[];
    }>(
      `query Avance($desde: timestamptz!) {
        conteo(where: { estado: { _in: ["correcto", "aprobado", "por_aprobar"] }, contado_en: { _gte: $desde } }) { lote_id tipo contado_en }
      }`,
      { desde: `${Object.values(desde).sort()[0]}T00:00:00-05:00` },
    );

    // Lo contado o asignado que ya se agotó sigue contando en la meta
    const porLote = new Map(existentes.map((l) => [l.id, l]));
    const faltan = [
      ...new Set([...abiertos, ...hechos].map((c) => c.lote_id)),
    ].filter((id) => !porLote.has(id));
    if (faltan.length) {
      const data = await this.hasura.query<{ lote: LoteConteo[] }>(
        `query LotesAgotados($ids: [uuid!]!) { lote(where: { id: { _in: $ids } }) { ${LOTE} } }`,
        { ids: faltan },
      );
      for (const l of data.lote) porLote.set(l.id, l);
    }
    const plan = planMetas([...porLote.values()], hechos, hoy);
    const metasDe = (loteId: string) =>
      METAS.filter(
        (m) => plan[m].miembros.has(loteId) && !plan[m].hechos.has(loteId),
      );

    // Cada lote que falta en alguna meta necesita su conteo abierto
    const ocupados = new Set(abiertos.map((c) => c.lote_id));
    const nuevos = existentes
      .filter((l) => !ocupados.has(l.id) && metasDe(l.id).length)
      .map((l) => l.id);
    if (nuevos.length) {
      await this.insertar('ciclico', nuevos);
      abiertos = await this.abiertos();
    }

    const pendientes = abiertos
      .filter((c) => c.estado !== 'por_aprobar' && porLote.has(c.lote_id))
      .map((c) => {
        const l = porLote.get(c.lote_id)!;
        const grupos: Grupo[] = metasDe(l.id);
        if (c.tipo === 'libre') grupos.push('misiones');
        return {
          id: c.id,
          estado: c.estado as 'pendiente' | 'recontar',
          loteId: l.id,
          lote: l.codigo,
          vence: l.fecha_vencimiento,
          productoId: l.producto_id,
          grupos,
        };
      })
      .filter((c) => c.grupos.length);

    const avance = {} as Record<Grupo, Avance>;
    for (const m of METAS)
      avance[m] = {
        hechos: plan[m].hechos.size,
        total: plan[m].miembros.size,
      };
    const inicioMes = inicioDe(desde.mensual);
    const cumplidas = new Set(
      hechos
        .filter(
          (h) => h.tipo === 'libre' && Date.parse(h.contado_en) >= inicioMes,
        )
        .map((h) => h.lote_id),
    ).size;
    avance.misiones = {
      hechos: cumplidas,
      total:
        cumplidas +
        pendientes.filter((c) => c.grupos.includes('misiones')).length,
    };
    return {
      pendientes,
      avance,
      porAprobar: abiertos.filter((c) => c.estado === 'por_aprobar').length,
      puedeAprobar: await this.puedeAprobar(usuarioId, rol),
    };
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
