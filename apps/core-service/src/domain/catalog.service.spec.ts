import { ConfigService } from '@nestjs/config';
import { CatalogService, type ProductoInput } from './catalog.service';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';
import type { ProductoRow } from '../common/types';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('CatalogService product INVIMA status', () => {
  it('pasa timeout como opción HTTP y no como variable GraphQL', async () => {
    const signal = new AbortController().signal;
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            forma_farmaceutica: [],
            presentacion: [],
            principio_activo: [],
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    const hasura = new HasuraService(
      new ConfigService({
        HASURA_GRAPHQL_URL: 'https://hasura.invalid/v1/graphql',
        HASURA_ADMIN_SECRET: 'test-secret',
      }),
    );
    const service = new CatalogService(hasura, {} as DatosService);

    await expect(service.catalogosParaAsistencia(1800)).resolves.toEqual({
      formas: [],
      presentaciones: [],
      principios: [],
    });

    const request = fetch.mock.calls[0]?.[1];
    const serializedBody = request?.body;
    if (typeof serializedBody !== 'string') {
      throw new Error('Expected Hasura request body to be serialized JSON.');
    }
    const body = JSON.parse(serializedBody) as {
      query: string;
      variables: Record<string, unknown>;
    };
    expect(body.query).toContain('query CatalogosAsistencia');
    expect(body.variables).toEqual({});
    expect(body.variables).not.toHaveProperty('timeoutMs');
    expect(timeout).toHaveBeenCalledWith(1800);
    expect(request?.signal).toBe(signal);
  });

  it('rejects product creation when invimaVigente is omitted', async () => {
    const mutate = jest.fn();
    const hasura = {
      query: jest.fn(),
      mutate,
    } as unknown as HasuraService;
    const datos = {
      configuracion: jest.fn(),
    } as unknown as DatosService;
    const service = new CatalogService(hasura, datos);
    const input: ProductoInput = {
      nombreComercial: 'Producto de prueba',
      formaFarmaceuticaId: 'forma-id',
      presentacionId: 'presentacion-id',
      contenido: 10,
      laboratorio: 'Laboratorio de prueba',
      registroInvima: '2020M-123456',
      invimaVigente: true,
      ean: '4006381333931',
      precioVenta: 1000,
      principios: [
        { nombre: 'Compuesto de prueba', concentracion: 10, unidad: 'mg' },
      ],
    };
    delete (input as Partial<ProductoInput>).invimaVigente;

    await expect(service.crear(input)).rejects.toMatchObject({
      statusCode: 422,
      codigo: 'INVIMA_VIGENCIA_REQUERIDA',
    });
    expect(mutate).not.toHaveBeenCalled();
  });

  it('requires an explicit INVIMA decision when editing the registration number', async () => {
    const mutate = jest.fn();
    const hasura = {
      query: jest.fn(),
      mutate,
    } as unknown as HasuraService;
    const actual = {
      registro_invima: '2020M-123456',
    } as ProductoRow;
    const datos = {
      productoPorId: jest.fn().mockResolvedValue(actual),
    } as unknown as DatosService;
    const service = new CatalogService(hasura, datos);

    await expect(
      service.editar('producto-id', { registroInvima: '2022M-654321' }),
    ).rejects.toMatchObject({
      statusCode: 422,
      codigo: 'INVIMA_VIGENCIA_REQUERIDA',
    });
    expect(mutate).not.toHaveBeenCalled();
  });
});
