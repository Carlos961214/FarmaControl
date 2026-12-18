import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import {
  horaColombia,
  hoyISO,
  inicioDia,
  sumarDias,
  ZONA_COLOMBIA,
} from '../common/fechas';
import { num } from '../common/mappers';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';

export type AreaAmbiental = 'ambiente' | 'nevera';

export interface ZonaRow {
  id: string;
  nombre: string;
  tipo: AreaAmbiental;
  temp_min: string | number;
  temp_max: string | number;
  humedad_min: string | number | null;
  humedad_max: string | number | null;
  activa: boolean;
  orden: number;
  creada_en?: string;
}

export const ZONA_FIELDS =
  'id nombre tipo temp_min temp_max humedad_min humedad_max activa orden creada_en';

export function zonaDto(z: ZonaRow) {
  return {
    id: z.id,
    nombre: z.nombre,
    tipo: z.tipo,
    tempMin: num(z.temp_min),
    tempMax: num(z.temp_max),
    humedadMin: z.humedad_min === null ? null : num(z.humedad_min),
    humedadMax: z.humedad_max === null ? null : num(z.humedad_max),
    activa: z.activa,
    orden: z.orden,
    creadaEn: z.creada_en ?? null,
  };
}

interface RegistroRow {
  id: string;
  fecha: string;
  area: AreaAmbiental;
  zona_id?: string | null;
  zona?: { nombre: string } | null;
  registrado_en?: string;
  tardio?: boolean;
  motivo_tardio?: string | null;
  temperatura: string | number;
  humedad: string | number | null;
  fuera_rango: boolean;
  accion_correctiva: string | null;
  usuario_id: string;
  usuario?: { nombre: string } | null;
}

export const REGISTRO_FIELDS = `
  id fecha registrado_en tardio motivo_tardio area zona_id temperatura humedad fuera_rango accion_correctiva usuario_id
  zona { nombre }
  usuario { nombre }
`;

export function registroDto(r: RegistroRow) {
  return {
    id: r.id,
    fecha: r.fecha,
    area: r.area,
    registradoEn: r.registrado_en ?? r.fecha,
    tardio: r.tardio ?? false,
    motivoTardio: r.motivo_tardio ?? null,
    zonaId: r.zona_id ?? null,
    zona: r.zona?.nombre ?? null,
    temperatura: num(r.temperatura),
    humedad: r.humedad === null ? null : num(r.humedad),
    fueraRango: r.fuera_rango,
    accionCorrectiva: r.accion_correctiva,
    usuarioId: r.usuario_id,
    responsable: r.usuario?.nombre ?? null,
  };
}

/** Qué quedó fuera del rango de la zona (vacío si todo está bien). */
export function fueraDeRango(
  z: ZonaRow,
  temperatura: number,
  humedad: number | null,
): string[] {
  const fuera: string[] = [];
  const tMin = num(z.temp_min);
  const tMax = num(z.temp_max);
  if (temperatura < tMin || temperatura > tMax) {
    fuera.push(`temperatura ${temperatura} °C (rango ${tMin}–${tMax} °C)`);
  }
  if (z.tipo === 'ambiente' && humedad !== null) {
    const hMin = num(z.humedad_min ?? 0);
    const hMax = num(z.humedad_max ?? 100);
    if (humedad < hMin || humedad > hMax) {
      fuera.push(`humedad ${humedad} % (rango ${hMin}–${hMax} %)`);
    }
  }
  return fuera;
}

export type Jornada = 'manana' | 'tarde' | 'noche';

/** Hora (Colombia) desde la que corresponde cada jornada y hora tipo con la que se guarda. */
const INICIO_JORNADA = { manana: 5, tarde: 12, noche: 20 } as const;
const HORA_TIPO = { manana: 9, tarde: 15, noche: 21 } as const;

/** Misma regla que la de la app: sin 24 h, mañana antes de las 12 y tarde desde las 12. */
export function jornadaDeHora(hora: number, opera24h: boolean): Jornada {
  if (!opera24h) return hora < 12 ? 'manana' : 'tarde';
  if (hora >= 5 && hora < 12) return 'manana';
  if (hora >= 12 && hora < 20) return 'tarde';
  return 'noche';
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

  /** Solo se elimina una zona sin lecturas: las lecturas son un registro oficial y no se pueden borrar. */
  async eliminarZona(id: string) {
    const zonas = await this.listarZonas(true);
    const zona = zonas.find((z) => z.id === id);
    if (!zona)
      throw new ApiError(404, 'ZONA_NO_ENCONTRADA', 'La zona no existe.');
    if (
      zonas.filter((z) => z.activa && z.id !== id).length === 0 &&
      zona.activa
    ) {
      throw new ApiError(
        409,
        'ZONA_ULTIMA',
        'Debe quedar al menos una zona activa.',
      );
    }
    const lect = await this.hasura.query<{
      registro_ambiental_aggregate: { aggregate: { count: number } };
    }>(
      `query Lecturas($id: uuid!) {
        registro_ambiental_aggregate(where: { zona_id: { _eq: $id } }) { aggregate { count } }
      }`,
      { id },
    );
    if (lect.registro_ambiental_aggregate.aggregate.count > 0) {
      throw new ApiError(
        409,
        'ZONA_CON_LECTURAS',
        'Esta zona ya tiene lecturas registradas y no se puede eliminar, porque los registros no se borran. Desactívala para dejar de usarla; sus lecturas se conservan en la planilla.',
      );
    }
    await this.hasura.mutate(
      `mutation Eliminar($id: uuid!) { delete_zona_ambiental_by_pk(id: $id) { id } }`,
      { id },
    );
    return { ok: true };
  }

  // ───────────── Temperatura y humedad ─────────────

  // ───────────── Zonas (neveras y áreas con nombre) ─────────────

  async listarZonas(incluirInactivas = false): Promise<ZonaRow[]> {
    const data = await this.hasura.query<{ zona_ambiental: ZonaRow[] }>(
      `query Zonas($where: zona_ambiental_bool_exp!) {
        zona_ambiental(where: $where, order_by: [{ orden: asc }, { creada_en: asc }]) { ${ZONA_FIELDS} }
      }`,
      { where: incluirInactivas ? {} : { activa: { _eq: true } } },
    );
    return data.zona_ambiental;
  }

  async zonasDto(incluirInactivas = false) {
    return { zonas: (await this.listarZonas(incluirInactivas)).map(zonaDto) };
  }

  private validarZona(
    dto: {
      nombre?: unknown;
      tipo?: unknown;
      tempMin?: unknown;
      tempMax?: unknown;
      humedadMin?: unknown;
      humedadMax?: unknown;
    },
    actual?: ZonaRow,
  ) {
    const nombre =
      dto.nombre === undefined
        ? actual?.nombre
        : (typeof dto.nombre === 'string' ? dto.nombre : '')
            .trim()
            .replace(/\s+/g, ' ');
    if (!nombre || nombre.length > 60) {
      throw new ApiError(
        422,
        'ZONA_NOMBRE_INVALIDO',
        'Escribe el nombre de la zona (hasta 60 letras).',
      );
    }
    const tipo = (dto.tipo ?? actual?.tipo) as AreaAmbiental;
    if (tipo !== 'ambiente' && tipo !== 'nevera') {
      throw new ApiError(
        422,
        'ZONA_TIPO_INVALIDO',
        'Indica si es un área (con humedad) o una nevera.',
      );
    }
    const pick = (
      nuevo: unknown,
      previo: string | number | null | undefined,
    ) =>
      nuevo === undefined
        ? previo === null || previo === undefined
          ? null
          : num(previo)
        : decimal(nuevo);
    const tempMin = pick(dto.tempMin, actual?.temp_min);
    const tempMax = pick(dto.tempMax, actual?.temp_max);
    if (
      tempMin === null ||
      tempMax === null ||
      Number.isNaN(tempMin) ||
      Number.isNaN(tempMax) ||
      tempMin < -30 ||
      tempMax > 60 ||
      tempMin >= tempMax
    ) {
      throw new ApiError(
        422,
        'ZONA_RANGO_INVALIDO',
        'La temperatura mínima debe ser menor que la máxima (entre −30 y 60 °C).',
      );
    }
    let humedadMin: number | null = null;
    let humedadMax: number | null = null;
    if (tipo === 'ambiente') {
      humedadMin = pick(dto.humedadMin, actual?.humedad_min);
      humedadMax = pick(dto.humedadMax, actual?.humedad_max);
      if (
        humedadMin === null ||
        humedadMax === null ||
        Number.isNaN(humedadMin) ||
        Number.isNaN(humedadMax) ||
        humedadMin < 0 ||
        humedadMax > 100 ||
        humedadMin >= humedadMax
      ) {
        throw new ApiError(
          422,
          'ZONA_RANGO_INVALIDO',
          'La humedad mínima debe ser menor que la máxima (entre 0 y 100 %).',
        );
      }
    }
    return {
      nombre,
      tipo,
      temp_min: tempMin,
      temp_max: tempMax,
      humedad_min: humedadMin,
      humedad_max: humedadMax,
    };
  }

  private errorNombreRepetido(e: unknown): never {
    if (
      e instanceof Error &&
      /zona_ambiental_nombre_unico|unique/i.test(e.message)
    ) {
      throw new ApiError(
        409,
        'ZONA_REPETIDA',
        'Ya existe una zona con ese nombre.',
      );
    }
    throw e;
  }

  async crearZona(dto: Record<string, unknown>) {
    const campos = this.validarZona(dto);
    const zonas = await this.listarZonas(true);
    try {
      const data = await this.hasura.mutate<{
        insert_zona_ambiental_one: ZonaRow;
      }>(
        `mutation Zona($obj: zona_ambiental_insert_input!) {
          insert_zona_ambiental_one(object: $obj) { ${ZONA_FIELDS} }
        }`,
        { obj: { ...campos, orden: zonas.length } },
      );
      return zonaDto(data.insert_zona_ambiental_one);
    } catch (e) {
      return this.errorNombreRepetido(e);
    }
  }

  async actualizarZona(id: string, dto: Record<string, unknown>) {
    const zonas = await this.listarZonas(true);
    const actual = zonas.find((z) => z.id === id);
    if (!actual)
      throw new ApiError(404, 'ZONA_NO_ENCONTRADA', 'La zona no existe.');
    if (dto.tipo !== undefined && dto.tipo !== actual.tipo) {
      throw new ApiError(
        422,
        'ZONA_TIPO_FIJO',
        'No se puede cambiar el tipo de una zona; crea una nueva.',
      );
    }
    const campos = this.validarZona(dto, actual);
    const set: Record<string, unknown> = { ...campos };
    if (typeof dto.activa === 'boolean') {
      if (
        !dto.activa &&
        zonas.filter((z) => z.activa && z.id !== id).length === 0
      ) {
        throw new ApiError(
          409,
          'ZONA_ULTIMA',
          'Debe quedar al menos una zona activa.',
        );
      }
      set.activa = dto.activa;
    }
    try {
      const data = await this.hasura.mutate<{
        update_zona_ambiental_by_pk: ZonaRow;
      }>(
        `mutation Zona($id: uuid!, $set: zona_ambiental_set_input!) {
          update_zona_ambiental_by_pk(pk_columns: { id: $id }, _set: $set) { ${ZONA_FIELDS} }
        }`,
        { id, set },
      );
      return zonaDto(data.update_zona_ambiental_by_pk);
    } catch (e) {
      return this.errorNombreRepetido(e);
    }
  }

  // ───────────── Temperatura y humedad ─────────────

  async registrarAmbiental(
    dto: {
      zonaId?: string;
      temperatura?: unknown;
      humedad?: unknown;
      accionCorrectiva?: string;
      /** Lectura tardía: día (YYYY-MM-DD) y jornada que se olvidó tomar */
      fecha?: string;
      jornada?: string;
      motivoTardio?: string;
    },
    usuarioId: string,
  ) {
    const zonas = await this.listarZonas(true);
    const zona = zonas.find((z) => z.id === dto.zonaId);
    if (!zona) {
      throw new ApiError(
        422,
        'ZONA_INVALIDA',
        'Elige la zona donde tomaste la lectura.',
      );
    }
    if (!zona.activa) {
      throw new ApiError(
        409,
        'ZONA_INACTIVA',
        `La zona «${zona.nombre}» está desactivada.`,
      );
    }
    const area = zona.tipo;

    // Lectura tardía (se olvidó tomar en su momento): se guarda en su día y jornada, pero queda
    // marcada y con el momento real en que se registró.
    let fechaLectura: string | undefined;
    let motivoTardio: string | null = null;
    if (dto.fecha !== undefined || dto.jornada !== undefined) {
      const config = await this.datos.configuracion();
      const jornada = dto.jornada as Jornada;
      if (!fechaValida(dto.fecha) || !(jornada in INICIO_JORNADA)) {
        throw new ApiError(
          422,
          'TARDIA_INVALIDA',
          'Indica el día y la jornada de la lectura que olvidaste.',
        );
      }
      if (jornada === 'noche' && !config.opera_24h) {
        throw new ApiError(
          422,
          'JORNADA_INVALIDA',
          'La droguería no toma la lectura de la noche.',
        );
      }
      const hoy = hoyISO();
      if (dto.fecha! > hoy || dto.fecha! < sumarDias(hoy, -90)) {
        throw new ApiError(
          422,
          'FECHA_FUERA_DE_PLAZO',
          'Solo se pueden registrar lecturas de hoy y de los últimos 90 días.',
        );
      }
      const inicio =
        config.opera_24h || jornada !== 'manana' ? INICIO_JORNADA[jornada] : 0;
      if (dto.fecha === hoy && horaColombia() < inicio) {
        throw new ApiError(
          422,
          'JORNADA_FUTURA',
          'Esa jornada todavía no empieza.',
        );
      }
      motivoTardio = dto.motivoTardio?.trim().slice(0, 300) || null;
      if (!motivoTardio || motivoTardio.length < 5) {
        throw new ApiError(
          422,
          'MOTIVO_REQUERIDO',
          'Escribe por qué no se tomó a tiempo (por ejemplo: se olvidó, no había personal).',
        );
      }
      const dia = await this.hasura.query<{
        registro_ambiental: { fecha: string }[];
      }>(
        `query Dia($zona: uuid!, $desde: timestamptz!, $hasta: timestamptz!) {
          registro_ambiental(where: { zona_id: { _eq: $zona }, fecha: { _gte: $desde, _lt: $hasta } }) { fecha }
        }`,
        {
          zona: zona.id,
          desde: inicioDia(dto.fecha!),
          hasta: inicioDia(sumarDias(dto.fecha!, 1)),
        },
      );
      if (
        dia.registro_ambiental.some(
          (r) =>
            jornadaDeHora(horaColombia(new Date(r.fecha)), config.opera_24h) ===
            jornada,
        )
      ) {
        throw new ApiError(
          409,
          'LECTURA_YA_REGISTRADA',
          'Esa jornada ya tiene una lectura registrada.',
        );
      }
      fechaLectura = `${dto.fecha}T${String(HORA_TIPO[jornada]).padStart(2, '0')}:00:00${ZONA_COLOMBIA}`;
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

    const fuera = fueraDeRango(zona, temperatura, humedad);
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
          zona_id: zona.id,
          ...(fechaLectura
            ? { fecha: fechaLectura, tardio: true, motivo_tardio: motivoTardio }
            : {}),
          temperatura,
          humedad,
          fuera_rango: fuera.length > 0,
          accion_correctiva: accion,
          usuario_id: usuarioId,
        },
      },
    );

    if (fuera.length) {
      const lugar = zona.nombre;
      await this.hasura.mutate(
        `mutation Aviso($objects: [notificacion_insert_input!]!) {
          insert_notificacion(objects: $objects) { affected_rows }
        }`,
        {
          objects: (['regente', 'administrador'] as const).map((rol) => ({
            tipo: 'ambiente_fuera_rango',
            rol_destino: rol,
            titulo: `${lugar} fuera de rango`,
            detalle:
              `${fechaLectura ? `Lectura tardía del ${dto.fecha}. ` : ''}${fuera.join(' y ')}. Acción: ${accion}`.slice(
                0,
                500,
              ),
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
