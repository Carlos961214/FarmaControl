import { CatalogService, type ProductoInput } from './catalog.service';
import { HasuraService } from '../hasura/hasura.service';
import { DatosService } from './datos.service';
import type { ProductoRow } from '../common/types';

describe('CatalogService product INVIMA status', () => {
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
