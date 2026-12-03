import { hoyISO, sumarDias } from '../common/fechas';
import { VentasService } from './ventas.service';

const hoy = hoyISO();

function loteRow(
  id: string,
  diasParaVencer: number,
  cantidad: number,
  extra = {},
) {
  return {
    id,
    producto_id: 'p1',
    codigo: id,
    fecha_vencimiento: sumarDias(hoy, diasParaVencer),
    cantidad,
    estado: 'disponible',
    cuarentena_desde: null,
    separado_en: null,
    separado_por: null,
    retenido: false,
    ...extra,
  };
}

function servicio(lotes: ReturnType<typeof loteRow>[]) {
  const producto = {
    id: 'p1',
    nombre_comercial: 'Analgesil',
    ean: '7701234567897',
    activo: true,
    a_la_venta: true,
    invima_vigente: true,
    precio_venta: 1000,
    lotes,
  };
  const mutate = jest.fn().mockResolvedValue({});
  const hasura = {
    mutate,
    query: jest.fn().mockResolvedValue({ venta: [{ numero: 1 }] }),
  };
  const datos = {
    prepararMantenimiento: jest.fn().mockResolvedValue(undefined),
    productos: jest.fn().mockResolvedValue([producto]),
    configuracion: jest.fn().mockResolvedValue({
      id: 1,
      dias_cuarentena: 30,
      dias_aviso_vencimiento: 90,
    }),
    sincronizarAvisosStock: jest.fn().mockResolvedValue(undefined),
  };
  const service = new VentasService(hasura as never, datos as never);
  jest.spyOn(service, 'obtener').mockResolvedValue({ id: 'v' } as never);
  jest
    .spyOn(
      service as unknown as { siguienteNumero: () => Promise<number> },
      'siguienteNumero',
    )
    .mockResolvedValue(7);
  return { service, mutate, datos };
}

type Variables = {
  detalles: { lote_id: string; cantidad: number }[];
  lotes: {
    where: { id: { _eq: string } };
    _inc: { cantidad: number };
    _set: { estado: string };
  }[];
};

describe('VentasService.crear (FEFO)', () => {
  it('saca las cajas primero del lote que vence antes y descuenta con _inc', async () => {
    const { service, mutate, datos } = servicio([
      loteRow('NUEVO', 400, 10),
      loteRow('VIEJO', 60, 2),
      loteRow('MEDIO', 120, 5),
    ]);

    await service.crear([{ productoId: 'p1', cantidad: 4 }], 'efectivo', 'u1');

    expect(datos.prepararMantenimiento).toHaveBeenCalled();
    const vars = (mutate.mock.calls[0] as [string, Variables])[1];
    expect(vars.detalles.map((d) => [d.lote_id, d.cantidad])).toEqual([
      ['VIEJO', 2],
      ['MEDIO', 2],
    ]);
    expect(vars.lotes).toEqual([
      {
        where: { id: { _eq: 'VIEJO' } },
        _inc: { cantidad: -2 },
        _set: { estado: 'agotado' },
      },
      {
        where: { id: { _eq: 'MEDIO' } },
        _inc: { cantidad: -2 },
        _set: { estado: 'disponible' },
      },
    ]);
  });

  it('nunca vende un lote retenido ni uno que ya entró en la ventana de cuarentena', async () => {
    const { service, mutate } = servicio([
      loteRow('VENTANA', 20, 10),
      loteRow('RETENIDO', 50, 10, { retenido: true }),
      loteRow('BUENO', 200, 10),
    ]);

    await service.crear([{ productoId: 'p1', cantidad: 3 }], 'tarjeta', 'u1');

    const vars = (mutate.mock.calls[0] as [string, Variables])[1];
    expect(vars.detalles.map((d) => d.lote_id)).toEqual(['BUENO']);
  });

  it('rechaza la venta si no alcanzan las cajas vendibles', async () => {
    const { service, mutate } = servicio([
      loteRow('VENTANA', 10, 50),
      loteRow('BUENO', 200, 2),
    ]);

    await expect(
      service.crear([{ productoId: 'p1', cantidad: 3 }], 'efectivo', 'u1'),
    ).rejects.toMatchObject({ codigo: 'STOCK_INSUFICIENTE' });
    expect(mutate).not.toHaveBeenCalled();
  });
});
