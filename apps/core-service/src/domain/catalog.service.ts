import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { itemCatalogoDto, productoDto } from '../common/mappers';
import type { ItemCatalogoRow, MotivoApagado } from '../common/types';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';

const UNIDADES = ['mg', 'g', 'mcg', 'ml', 'mg/5 ml', 'UI', '%'];
const MOTIVOS: MotivoApagado[] = [
  'retiro_laboratorio',
  'alerta_sanitaria',
  'revision_calidad',
  'otro',
];

export interface PrincipioInput {
  principioActivoId?: string;
  nombre: string;
  concentracion: number;
  unidad: string;
}

export interface ProductoInput {
  nombreComercial: string;
  formaFarmaceuticaId: string;
  presentacionId: string;
  contenido: number;
  contenidoUnidad?: 'und' | 'ml' | 'g';
  laboratorio: string;
  registroInvima: string;
  invimaVigente: boolean;
  ean: string;
  /** Otros códigos de barras del mismo producto */
  eansExtra?: string[];
  stockMinimo?: number;
  precioVenta: number;
  aLaVenta?: boolean;
  motivoApagado?: MotivoApagado | null;
  imagenUrl?: string | null;
  /** Venta bajo fórmula médica */
  requiereFormula?: boolean;
  /** Control especial (FNE): implica venta con fórmula */
  controlEspecial?: boolean;
  principios: PrincipioInput[];
}

/** Foto incrustada (lo que genera la app) o enlace https; nada más, y con tamaño acotado. */
const IMAGEN_VALIDA =
  /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*|https:\/\/\S+)$/;
const MAX_IMAGEN = 900_000;

/** Códigos adicionales sin vacíos, repetidos ni el principal. */
function extrasDe(dto: { ean: string; eansExtra?: string[] }) {
  return [
    ...new Set((dto.eansExtra ?? []).map((e) => String(e).trim())),
  ].filter((e) => e && e !== dto.ean);
}

/** Un medicamento de control especial siempre se vende con fórmula. */
function marcasFormula(dto: {
  requiereFormula?: boolean;
  controlEspecial?: boolean;
}) {
  const control = dto.controlEspecial === true;
  return {
    control_especial: control,
    requiere_formula: control || dto.requiereFormula === true,
  };
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly hasura: HasuraService,
    private readonly datos: DatosService,
  ) {}

  async listar(
    q?: string,
    ean?: string,
    filtro: 'activos' | 'apagados' | 'todos' = 'activos',
  ) {
    const where: Record<string, unknown> = {};
    if (filtro === 'activos' || filtro === 'apagados') {
      where.activo = { _eq: true };
    }
    if (filtro === 'apagados') {
      where._or = [
        { a_la_venta: { _eq: false } },
        { invima_vigente: { _eq: false } },
      ];
    }
    if (ean?.trim()) {
      where._and = [
        {
          _or: [
            { ean: { _eq: ean.trim() } },
            { eans_extra: { _contains: ean.trim() } },
          ],
        },
      ];
    }
    if (q?.trim()) {
      const texto = `%${q.trim()}%`;
      const busqueda = [
        { nombre_comercial: { _ilike: texto } },
        { ean: { _ilike: texto } },
        { eans_extra: { _contains: q.trim() } },
        { principios: { principio_activo: { nombre: { _ilike: texto } } } },
        { lotes: { codigo: { _ilike: texto } } },
      ];
      where._and = [
        ...((where._and as object[] | undefined) ?? []),
        { _or: busqueda },
      ];
    }

    const [productos, config] = await Promise.all([
      this.datos.productos(where),
      this.datos.configuracion(),
    ]);
    return productos.map((p) => productoDto(p, config));
  }

  async obtener(id: string) {
    const [p, config] = await Promise.all([
      this.datos.productoPorId(id),
      this.datos.configuracion(),
    ]);
    if (!p) {
      throw new ApiError(
        404,
        'PRODUCTO_NO_ENCONTRADO',
        'El producto no existe.',
      );
    }
    return productoDto(p, config);
  }

  async crear(dto: ProductoInput) {
    await this.validar(dto);
    const principios = await this.resolverPrincipios(dto.principios);
    const config = await this.datos.configuracion();

    const object = {
      nombre_comercial: dto.nombreComercial.trim(),
      forma_farmaceutica_id: dto.formaFarmaceuticaId,
      presentacion_id: dto.presentacionId,
      contenido: Number(dto.contenido),
      contenido_unidad: dto.contenidoUnidad ?? 'und',
      laboratorio: dto.laboratorio.trim(),
      registro_invima: dto.registroInvima.trim().toUpperCase(),
      invima_vigente: dto.invimaVigente,
      ean: dto.ean,
      eans_extra: extrasDe(dto),
      stock_minimo: Number(dto.stockMinimo ?? config.stock_minimo_defecto),
      precio_venta: Number(dto.precioVenta),
      a_la_venta: dto.aLaVenta ?? true,
      motivo_apagado: (dto.aLaVenta ?? true) ? null : dto.motivoApagado,
      motivo_apagado_detalle: null,
      imagen_url: dto.imagenUrl || null,
      ...marcasFormula(dto),
      principios: { data: principios },
    };

    const res = await this.hasura.mutate<{
      insert_producto_one: { id: string };
    }>(
      `mutation CrearProducto($object: producto_insert_input!) {
        insert_producto_one(object: $object) { id }
      }`,
      { object },
    );
    return this.obtener(res.insert_producto_one.id);
  }

  async editar(id: string, dto: Partial<ProductoInput> & { activo?: boolean }) {
    const actual = await this.datos.productoPorId(id);
    if (!actual) {
      throw new ApiError(
        404,
        'PRODUCTO_NO_ENCONTRADO',
        'El producto no existe.',
      );
    }
    if (
      dto.registroInvima !== undefined &&
      typeof dto.registroInvima !== 'string'
    ) {
      throw new ApiError(
        422,
        'REGISTRO_INVALIDO',
        'El registro INVIMA debe ser texto.',
      );
    }
    if (
      dto.registroInvima !== undefined &&
      dto.registroInvima.trim().toUpperCase() !==
        actual.registro_invima.trim().toUpperCase() &&
      typeof dto.invimaVigente !== 'boolean'
    ) {
      throw new ApiError(
        422,
        'INVIMA_VIGENCIA_REQUERIDA',
        'Al cambiar el registro INVIMA debes confirmar explícitamente su vigencia.',
      );
    }
    const merged: ProductoInput = {
      nombreComercial: dto.nombreComercial ?? actual.nombre_comercial,
      formaFarmaceuticaId:
        dto.formaFarmaceuticaId ?? actual.forma_farmaceutica.id,
      presentacionId: dto.presentacionId ?? actual.presentacion.id,
      contenido: dto.contenido ?? actual.contenido,
      contenidoUnidad: dto.contenidoUnidad ?? actual.contenido_unidad,
      laboratorio: dto.laboratorio ?? actual.laboratorio,
      registroInvima: dto.registroInvima ?? actual.registro_invima,
      invimaVigente: dto.invimaVigente ?? actual.invima_vigente,
      ean: dto.ean ?? actual.ean,
      eansExtra: dto.eansExtra ?? actual.eans_extra ?? [],
      stockMinimo: dto.stockMinimo ?? actual.stock_minimo,
      precioVenta: dto.precioVenta ?? Number(actual.precio_venta),
      aLaVenta: dto.aLaVenta ?? actual.a_la_venta,
      motivoApagado:
        dto.motivoApagado !== undefined
          ? dto.motivoApagado
          : actual.motivo_apagado,
      imagenUrl:
        dto.imagenUrl !== undefined ? dto.imagenUrl : actual.imagen_url,
      requiereFormula: dto.requiereFormula ?? actual.requiere_formula,
      controlEspecial: dto.controlEspecial ?? actual.control_especial,
      principios:
        dto.principios ??
        actual.principios.map((p) => ({
          principioActivoId: p.principio_activo.id,
          nombre: p.principio_activo.nombre,
          concentracion: Number(p.concentracion),
          unidad: p.unidad,
        })),
    };
    await this.validar({ ...merged, imagenUrl: dto.imagenUrl ?? null }, id);

    const set: Record<string, unknown> = {
      nombre_comercial: merged.nombreComercial.trim(),
      forma_farmaceutica_id: merged.formaFarmaceuticaId,
      presentacion_id: merged.presentacionId,
      contenido: Number(merged.contenido),
      contenido_unidad: merged.contenidoUnidad,
      laboratorio: merged.laboratorio.trim(),
      registro_invima: merged.registroInvima.trim().toUpperCase(),
      invima_vigente: merged.invimaVigente,
      ean: merged.ean,
      eans_extra: extrasDe(merged),
      stock_minimo: Number(merged.stockMinimo ?? 0),
      precio_venta: Number(merged.precioVenta),
      a_la_venta: merged.aLaVenta,
      motivo_apagado: merged.aLaVenta ? null : merged.motivoApagado,
      imagen_url: merged.imagenUrl || null,
      ...marcasFormula(merged),
    };
    if (dto.activo !== undefined) set.activo = dto.activo;

    if (dto.principios) {
      const principios = await this.resolverPrincipios(dto.principios);
      await this.hasura.mutate(
        `mutation EditarProducto($id: uuid!, $set: producto_set_input!, $principios: [producto_principio_insert_input!]!) {
          update_producto_by_pk(pk_columns: { id: $id }, _set: $set) { id }
          delete_producto_principio(where: { producto_id: { _eq: $id } }) { affected_rows }
          insert_producto_principio(objects: $principios) { affected_rows }
        }`,
        {
          id,
          set,
          principios: principios.map((p) => ({ ...p, producto_id: id })),
        },
      );
    } else {
      await this.hasura.mutate(
        `mutation EditarProducto($id: uuid!, $set: producto_set_input!) {
          update_producto_by_pk(pk_columns: { id: $id }, _set: $set) { id }
        }`,
        { id, set },
      );
    }
    return this.obtener(id);
  }

  async listarFormas(incluirInactivas = false) {
    const data = await this.hasura.query<{
      forma_farmaceutica: ItemCatalogoRow[];
    }>(
      `query Formas($where: forma_farmaceutica_bool_exp!) {
        forma_farmaceutica(where: $where, order_by: { nombre: asc }) { id nombre activo }
      }`,
      { where: incluirInactivas ? {} : { activo: { _eq: true } } },
    );
    return data.forma_farmaceutica.map(itemCatalogoDto);
  }

  async crearForma(nombre: string) {
    return this.crearItem('forma_farmaceutica', nombre, 'forma farmacéutica');
  }

  async editarForma(id: string, dto: { nombre?: string; activo?: boolean }) {
    return this.editarItem('forma_farmaceutica', id, dto, 'forma farmacéutica');
  }

  async listarPresentaciones(incluirInactivas = false) {
    const data = await this.hasura.query<{
      presentacion: ItemCatalogoRow[];
    }>(
      `query Presentaciones($where: presentacion_bool_exp!) {
        presentacion(where: $where, order_by: { nombre: asc }) { id nombre activo }
      }`,
      { where: incluirInactivas ? {} : { activo: { _eq: true } } },
    );
    return data.presentacion.map(itemCatalogoDto);
  }

  async crearPresentacion(nombre: string) {
    return this.crearItem('presentacion', nombre, 'presentación');
  }

  async editarPresentacion(
    id: string,
    dto: { nombre?: string; activo?: boolean },
  ) {
    return this.editarItem('presentacion', id, dto, 'presentación');
  }

  async listarPrincipios(q?: string) {
    const where = q?.trim() ? { nombre: { _ilike: `%${q.trim()}%` } } : {};
    const data = await this.hasura.query<{
      principio_activo: { id: string; nombre: string }[];
    }>(
      `query Principios($where: principio_activo_bool_exp!) {
        principio_activo(where: $where, order_by: { nombre: asc }, limit: 30) { id nombre }
      }`,
      { where },
    );
    return data.principio_activo;
  }

  async catalogosParaAsistencia(timeoutMs?: number) {
    const query = `query CatalogosAsistencia {
        forma_farmaceutica(where: { activo: { _eq: true } }, order_by: { nombre: asc }) { id nombre activo }
        presentacion(where: { activo: { _eq: true } }, order_by: { nombre: asc }) { id nombre activo }
        principio_activo(order_by: { nombre: asc }) { id nombre }
      }`;
    const data = await this.hasura.query<{
      forma_farmaceutica: ItemCatalogoRow[];
      presentacion: ItemCatalogoRow[];
      principio_activo: { id: string; nombre: string }[];
    }>(query, {}, timeoutMs === undefined ? undefined : { timeoutMs });
    return {
      formas: data.forma_farmaceutica.map(itemCatalogoDto),
      presentaciones: data.presentacion.map(itemCatalogoDto),
      principios: data.principio_activo,
    };
  }

  // ───────────── Apoyo ─────────────

  private async validar(dto: ProductoInput, excluirId?: string): Promise<void> {
    const detalles: string[] = [];
    if (typeof dto.invimaVigente !== 'boolean') {
      throw new ApiError(
        422,
        'INVIMA_VIGENCIA_REQUERIDA',
        'Indica la vigencia del registro INVIMA; no se asumirá por omisión.',
      );
    }
    if (!dto.nombreComercial?.trim()) {
      throw new ApiError(
        422,
        'NOMBRE_REQUERIDO',
        'Escribe el nombre comercial.',
      );
    }
    if (!/^[0-9]{8,14}$/.test(dto.ean ?? '')) {
      throw new ApiError(
        422,
        'EAN_INVALIDO',
        'El código de barras debe tener entre 8 y 14 dígitos.',
      );
    }
    if (!(Number(dto.precioVenta) > 0)) {
      throw new ApiError(
        422,
        'PRECIO_INVALIDO',
        'El precio debe ser mayor que cero.',
      );
    }
    if (
      !Number.isInteger(Number(dto.contenido)) ||
      Number(dto.contenido) <= 0
    ) {
      throw new ApiError(
        422,
        'CONTENIDO_INVALIDO',
        'Indica cuántas unidades trae la presentación.',
      );
    }
    if (!dto.laboratorio?.trim()) detalles.push('Escribe el laboratorio.');
    if (typeof dto.registroInvima !== 'string' || !dto.registroInvima.trim()) {
      detalles.push('Escribe el registro sanitario INVIMA.');
    }
    if (!dto.formaFarmaceuticaId) {
      detalles.push('Elige la forma farmacéutica.');
    }
    if (!dto.presentacionId) detalles.push('Elige la presentación.');
    if (!Array.isArray(dto.principios) || dto.principios.length === 0) {
      detalles.push('Agrega al menos un principio activo.');
    } else {
      for (const p of dto.principios) {
        if (!p.nombre?.trim() || !(Number(p.concentracion) > 0)) {
          detalles.push(
            'Cada principio activo necesita nombre y concentración mayor que cero.',
          );
          break;
        }
        if (!UNIDADES.includes(p.unidad)) {
          detalles.push(`Unidad inválida: ${p.unidad}.`);
          break;
        }
      }
    }
    if (dto.aLaVenta === false && !dto.motivoApagado) {
      throw new ApiError(
        422,
        'MOTIVO_REQUERIDO',
        'Indica el motivo del apagado.',
      );
    }
    if (dto.motivoApagado && !MOTIVOS.includes(dto.motivoApagado)) {
      throw new ApiError(422, 'MOTIVO_INVALIDO', 'El motivo no es válido.');
    }
    if (detalles.length) {
      throw new ApiError(
        422,
        'DATOS_INVALIDOS',
        'Revisa los datos del producto.',
        detalles,
      );
    }

    const imagen: unknown = dto.imagenUrl;
    if (
      imagen != null &&
      imagen !== '' &&
      (typeof imagen !== 'string' ||
        imagen.length > MAX_IMAGEN ||
        !IMAGEN_VALIDA.test(imagen))
    ) {
      throw new ApiError(
        422,
        'IMAGEN_INVALIDA',
        'La imagen no es válida o pesa demasiado. Toma la foto de nuevo.',
      );
    }

    if (extrasDe(dto).some((e) => !/^\d{8,14}$/.test(e))) {
      throw new ApiError(
        422,
        'EAN_INVALIDO',
        'Cada código de barras adicional debe tener de 8 a 14 dígitos.',
      );
    }

    const existentes = await this.hasura.query<{
      producto: { id: string; nombre_comercial: string }[];
      forma_farmaceutica: { id: string }[];
      presentacion: { id: string }[];
    }>(
      `query ValidarProducto($codigos: producto_bool_exp!, $forma: uuid!, $presentacion: uuid!) {
        producto(where: $codigos) { id nombre_comercial }
        forma_farmaceutica(where: { id: { _eq: $forma } }) { id }
        presentacion(where: { id: { _eq: $presentacion } }) { id }
      }`,
      {
        codigos: {
          _or: [dto.ean, ...extrasDe(dto)].flatMap((e) => [
            { ean: { _eq: e } },
            { eans_extra: { _contains: e } },
          ]),
        },
        forma: dto.formaFarmaceuticaId,
        presentacion: dto.presentacionId,
      },
    );
    const duplicado = existentes.producto.find((p) => p.id !== excluirId);
    if (duplicado) {
      throw new ApiError(
        409,
        'EAN_DUPLICADO',
        `Ya existe el producto «${duplicado.nombre_comercial}» con ese código de barras.`,
      );
    }
    if (!existentes.forma_farmaceutica.length) {
      throw new ApiError(
        422,
        'FORMA_REQUERIDA',
        'La forma farmacéutica no existe.',
      );
    }
    if (!existentes.presentacion.length) {
      throw new ApiError(
        422,
        'PRESENTACION_REQUERIDA',
        'La presentación no existe.',
      );
    }
  }

  private async resolverPrincipios(principios: PrincipioInput[]) {
    const res: {
      principio_activo_id: string;
      concentracion: number;
      unidad: string;
    }[] = [];
    for (const p of principios) {
      let id = p.principioActivoId;
      const nombre = p.nombre.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!id) {
        const data = await this.hasura.query<{
          principio_activo: { id: string }[];
        }>(
          `query Principio($nombre: String!) {
            principio_activo(where: { nombre: { _ilike: $nombre } }, limit: 1) { id }
          }`,
          { nombre },
        );
        id = data.principio_activo[0]?.id;
        if (!id) {
          const nuevo = await this.hasura.mutate<{
            insert_principio_activo_one: { id: string };
          }>(
            `mutation NuevoPrincipio($nombre: String!) {
              insert_principio_activo_one(object: { nombre: $nombre }) { id }
            }`,
            { nombre },
          );
          id = nuevo.insert_principio_activo_one.id;
        }
      }
      res.push({
        principio_activo_id: id,
        concentracion: Number(p.concentracion),
        unidad: p.unidad,
      });
    }
    return res;
  }

  private async crearItem(
    tabla: 'forma_farmaceutica' | 'presentacion',
    nombre: string,
    que: string,
  ) {
    const limpio = nombre?.trim().replace(/\s+/g, ' ');
    if (!limpio) {
      throw new ApiError(
        422,
        'NOMBRE_REQUERIDO',
        `Escribe el nombre de la ${que}.`,
      );
    }
    const nuevo =
      limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
    const data = await this.hasura.query<Record<string, ItemCatalogoRow[]>>(
      `query Existe($nombre: String!) {
        ${tabla}(where: { nombre: { _ilike: $nombre } }, limit: 1) { id nombre activo }
      }`,
      { nombre: nuevo },
    );
    const igual = data[tabla]?.[0];
    if (igual) {
      throw new ApiError(
        409,
        'YA_EXISTE',
        `Ya existe la ${que} «${igual.nombre}».`,
      );
    }
    const res = await this.hasura.mutate<Record<string, ItemCatalogoRow>>(
      `mutation Crear($nombre: String!) {
        insert_${tabla}_one(object: { nombre: $nombre }) { id nombre activo }
      }`,
      { nombre: nuevo },
    );
    return itemCatalogoDto(res[`insert_${tabla}_one`]);
  }

  private async editarItem(
    tabla: 'forma_farmaceutica' | 'presentacion',
    id: string,
    dto: { nombre?: string; activo?: boolean },
    que: string,
  ) {
    const actual = await this.hasura.query<Record<string, ItemCatalogoRow[]>>(
      `query Item($id: uuid!) {
        ${tabla}(where: { id: { _eq: $id } }, limit: 1) { id nombre activo }
      }`,
      { id },
    );
    const row = actual[tabla]?.[0];
    if (!row) {
      throw new ApiError(404, 'ITEM_NO_ENCONTRADO', `La ${que} no existe.`);
    }
    const set: Record<string, unknown> = {};
    if (dto.nombre !== undefined) {
      const limpio = dto.nombre.trim().replace(/\s+/g, ' ');
      if (!limpio) {
        throw new ApiError(
          422,
          'NOMBRE_REQUERIDO',
          `Escribe el nombre de la ${que}.`,
        );
      }
      const nuevo =
        limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
      const dup = await this.hasura.query<Record<string, ItemCatalogoRow[]>>(
        `query Dup($nombre: String!, $id: uuid!) {
          ${tabla}(where: { nombre: { _ilike: $nombre }, id: { _neq: $id } }, limit: 1) { id nombre }
        }`,
        { nombre: nuevo, id },
      );
      if (dup[tabla]?.[0]) {
        throw new ApiError(
          409,
          'YA_EXISTE',
          `Ya existe la ${que} «${dup[tabla][0].nombre}».`,
        );
      }
      set.nombre = nuevo;
    }
    if (dto.activo !== undefined) set.activo = dto.activo;
    if (!Object.keys(set).length) return itemCatalogoDto(row);

    const res = await this.hasura.mutate<Record<string, ItemCatalogoRow>>(
      `mutation Editar($id: uuid!, $set: ${tabla}_set_input!) {
        update_${tabla}_by_pk(pk_columns: { id: $id }, _set: $set) { id nombre activo }
      }`,
      { id, set },
    );
    return itemCatalogoDto(res[`update_${tabla}_by_pk`]);
  }
}
