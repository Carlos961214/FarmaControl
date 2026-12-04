import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { hoyISO, inicioDia, sumarDias } from '../common/fechas';
import { num } from '../common/mappers';
import type { ConfiguracionRow } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';

export type AreaAmbiental = 'ambiente' | 'nevera';

interface RegistroRow {
  id: string;
  fecha: string;
  area: AreaAmbiental;
  temperatura: string | number;
  humedad: string | number | null;
  fuera_rango: boolean;
  accion_correctiva: string | null;
  usuario_id: string;
  usuario?: { nombre: string } | null;
}

export const REGISTRO_FIELDS = `
  id fecha area temperatura humedad fuera_rango accion_correctiva usuario_id
  usuario { nombre }
`;

export function registroDto(r: RegistroRow) {
  return {
    id: r.id,
    fecha: r.fecha,
    area: r.area,
    temperatura: num(r.temperatura),
    humedad: r.humedad === null ? null : num(r.humedad),
    fueraRango: r.fuera_rango,
    accionCorrectiva: r.accion_correctiva,
    usuarioId: r.usuario_id,
    responsable: r.usuario?.nombre ?? null,
  };
}

/** Qué quedó fuera del rango configurado (vacío si todo está bien). */
export function fueraDeRango(
  c: ConfiguracionRow,
  area: AreaAmbiental,
  temperatura: number,
  humedad: number | null,
): string[] {
  const fuera: string[] = [];
  const [tMin, tMax] =
    area === 'nevera'
      ? [num(c.temp_nevera_min), num(c.temp_nevera_max)]
      : [num(c.temp_ambiente_min), num(c.temp_ambiente_max)];
  if (temperatura < tMin || temperatura > tMax) {
    fuera.push(`temperatura ${temperatura} °C (rango ${tMin}–${tMax} °C)`);
  }
  if (area === 'ambiente' && humedad !== null) {
    const hMin = num(c.humedad_min);
    const hMax = num(c.humedad_max);
    if (humedad < hMin || humedad > hMax) {
      fuera.push(`humedad ${humedad} % (rango ${hMin}–${hMax} %)`);
    }
  }
  return fuera;
}

const decimal = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(typeof v === 'string' ? v.replace(',', '.') : v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN;
};

const fechaValida = (v: string | undefined) =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

@Injectable()
export class RegulatorioService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  // ───────────── Temperatura y humedad ─────────────

  async registrarAmbiental(
    dto: {
      area?: string;
      temperatura?: unknown;
      humedad?: unknown;
      accionCorrectiva?: string;
    },
    usuarioId: string,
  ) {
    const area = dto.area as AreaAmbiental;
    if (area !== 'ambiente' && area !== 'nevera') {
      throw new ApiError(
        422,
        'AREA_INVALIDA',
        'Indica si es el ambiente o la nevera.',
      );
    }
    const config = await this.datos.configuracion();
    if (area === 'nevera' && !config.usa_nevera) {
      throw new ApiError(
        409,
        'SIN_NEVERA',
        'La droguería no tiene nevera configurada.',
      );
    }
    const temperatura = decimal(dto.temperatura);
    if (
      temperatura === null ||
      Number.isNaN(temperatura) ||
      temperatura < -30 ||
      temperatura > 60
    ) {
      throw new ApiError(
        422,
        'TEMPERATURA_INVALIDA',
        'Escribe la temperatura en °C (entre −30 y 60).',
      );
    }
    let humedad = decimal(dto.humedad);
    if (area === 'ambiente') {
      if (
        humedad === null ||
        Number.isNaN(humedad) ||
        humedad < 0 ||
        humedad > 100
      ) {
        throw new ApiError(
          422,
          'HUMEDAD_INVALIDA',
          'Escribe la humedad relativa en % (entre 0 y 100).',
        );
      }
    } else if (
      humedad !== null &&
      (Number.isNaN(humedad) || humedad < 0 || humedad > 100)
    ) {
      throw new ApiError(
        422,
        'HUMEDAD_INVALIDA',
        'La humedad debe estar entre 0 y 100 %.',
      );
    } else if (humedad === null) {
      humedad = null;
    }

    const fuera = fueraDeRango(config, area, temperatura, humedad);
    const accion = dto.accionCorrectiva?.trim().slice(0, 500) || null;
    if (fuera.length && !accion) {
      throw new ApiError(
        422,
        'ACCION_CORRECTIVA_REQUERIDA',
        `Fuera de rango: ${fuera.join(' y ')}. Escribe la acción correctiva que tomaste.`,
      );
    }

    const data = await this.hasura.mutate<{
      insert_registro_ambiental_one: RegistroRow;
    }>(
      `mutation Registro($obj: registro_ambiental_insert_input!) {
        insert_registro_ambiental_one(object: $obj) { ${REGISTRO_FIELDS} }
      }`,
      {
        obj: {
          area,
          temperatura,
          humedad,
          fuera_rango: fuera.length > 0,
          accion_correctiva: accion,
          usuario_id: usuarioId,
        },
      },
    );

    if (fuera.length) {
      const lugar = area === 'nevera' ? 'Nevera' : 'Área de almacenamiento';
      await this.hasura.mutate(
        `mutation Aviso($objects: [notificacion_insert_input!]!) {
          insert_notificacion(objects: $objects) { affected_rows }
        }`,
        {
          objects: (['regente', 'administrador'] as const).map((rol) => ({
            tipo: 'ambiente_fuera_rango',
            rol_destino: rol,
            titulo: `${lugar} fuera de rango`,
            detalle: `${fuera.join(' y ')}. Acción: ${accion}`.slice(0, 500),
          })),
        },
      );
    }
    return registroDto(data.insert_registro_ambiental_one);
  }

  async listarAmbiental(desde?: string, hasta?: string) {
    const hoy = hoyISO();
    const fin = fechaValida(hasta) ? hasta! : hoy;
    const inicio = fechaValida(desde) ? desde! : sumarDias(fin, -30);
    if (inicio > fin) {
      throw new ApiError(
        422,
        'RANGO_INVALIDO',
        'La fecha inicial debe ser anterior a la final.',
      );
    }
    const data = await this.hasura.query<{ registro_ambiental: RegistroRow[] }>(
      `query Registros($desde: timestamptz!, $hasta: timestamptz!) {
        registro_ambiental(
          where: { fecha: { _gte: $desde, _lt: $hasta } },
          order_by: { fecha: desc },
          limit: 2000
        ) { ${REGISTRO_FIELDS} }
      }`,
      { desde: inicioDia(inicio), hasta: inicioDia(sumarDias(fin, 1)) },
    );
    return {
      desde: inicio,
      hasta: fin,
      registros: data.registro_ambiental.map(registroDto),
    };
  }

  // ───────────── Control especial ─────────────

  /**
   * Libro de control especial: por cada medicamento marcado, saldo anterior, cada
   * entrada y salida del periodo (con su fórmula, paciente y médico) y saldo final.
   */
  async libroControl(desde?: string, hasta?: string, productoId?: string) {
    if (!fechaValida(desde) || !fechaValida(hasta) || desde! > hasta!) {
      throw new ApiError(
        422,
        'RANGO_INVALIDO',
        'Indica un rango de fechas válido.',
      );
    }
    const whereProducto: Record<string, unknown> = {
      control_especial: { _eq: true },
    };
    if (productoId) whereProducto.id = { _eq: productoId };

    const data = await this.hasura.query<{
      producto: {
        id: string;
        nombre_comercial: string;
        registro_invima: string;
        laboratorio: string;
        principios: {
          concentracion: string | number;
          unidad: string;
          principio_activo: { nombre: string };
        }[];
        lotes: { id: string }[];
      }[];
    }>(
      `query Controlados($where: producto_bool_exp!) {
        producto(where: $where, order_by: { nombre_comercial: asc }) {
          id nombre_comercial registro_invima laboratorio
          principios { concentracion unidad principio_activo { nombre } }
          lotes { id }
        }
      }`,
      { where: whereProducto },
    );

    const desdeTs = inicioDia(desde!);
    const hastaTs = inicioDia(sumarDias(hasta!, 1));
    const libros = await Promise.all(
      data.producto.map(async (p) => {
        const ids = p.lotes.map((l) => l.id);
        if (!ids.length) {
          return { producto: p, saldoAnterior: 0, movimientos: [] as never[] };
        }
        const r = await this.hasura.query<{
          anterior: { aggregate: { sum: { cantidad: number | null } } };
          movimiento: {
            id: string;
            fecha: string;
            tipo: string;
            cantidad: number;
            documento: string | null;
            motivo: string | null;
            lote: { codigo: string; fecha_vencimiento: string };
            usuario: { nombre: string } | null;
            venta: {
              numero: number;
              formula: {
                numero: string | null;
                fecha_formula: string | null;
                paciente_nombre: string | null;
                paciente_documento: string | null;
                medico_nombre: string | null;
                medico_registro: string | null;
              } | null;
            } | null;
          }[];
        }>(
          `query Libro($ids: [uuid!]!, $desde: timestamptz!, $hasta: timestamptz!) {
            anterior: movimiento_aggregate(where: { lote_id: { _in: $ids }, fecha: { _lt: $desde } }) {
              aggregate { sum { cantidad } }
            }
            movimiento(
              where: { lote_id: { _in: $ids }, fecha: { _gte: $desde, _lt: $hasta } },
              order_by: { fecha: asc }
            ) {
              id fecha tipo cantidad documento motivo
              lote { codigo fecha_vencimiento }
              usuario { nombre }
              venta {
                numero
                formula {
                  numero fecha_formula paciente_nombre paciente_documento
                  medico_nombre medico_registro
                }
              }
            }
          }`,
          { ids, desde: desdeTs, hasta: hastaTs },
        );
        return {
          producto: p,
          saldoAnterior: num(r.anterior.aggregate.sum.cantidad),
          movimientos: r.movimiento,
        };
      }),
    );

    return {
      desde,
      hasta,
      productos: libros.map(({ producto: p, saldoAnterior, movimientos }) => {
        let saldo = saldoAnterior;
        const filas = movimientos.map((m) => {
          saldo += m.cantidad;
          const f = m.venta?.formula ?? null;
          return {
            id: m.id,
            fecha: m.fecha,
            tipo: m.tipo,
            lote: m.lote.codigo,
            vence: m.lote.fecha_vencimiento,
            entrada: m.cantidad > 0 ? m.cantidad : 0,
            salida: m.cantidad < 0 ? -m.cantidad : 0,
            saldo,
            documento: m.documento,
            motivo: m.motivo,
            responsable: m.usuario?.nombre ?? null,
            comprobante: m.venta?.numero ?? null,
            formula: f
              ? {
                  numero: f.numero,
                  fecha: f.fecha_formula,
                  paciente: f.paciente_nombre,
                  documentoPaciente: f.paciente_documento,
                  medico: f.medico_nombre,
                  registroMedico: f.medico_registro,
                }
              : null,
          };
        });
        const entradas = filas.reduce((s, x) => s + x.entrada, 0);
        const salidas = filas.reduce((s, x) => s + x.salida, 0);
        return {
          id: p.id,
          nombre: p.nombre_comercial,
          registroInvima: p.registro_invima,
          laboratorio: p.laboratorio,
          principios: p.principios
            .map(
              (x) =>
                `${x.principio_activo.nombre} ${num(x.concentracion)} ${x.unidad}`,
            )
            .join(' + '),
          saldoAnterior,
          entradas,
          salidas,
          saldoFinal: saldoAnterior + entradas - salidas,
          formulas: filas.filter((x) => x.formula).length,
          movimientos: filas,
        };
      }),
    };
  }
}
