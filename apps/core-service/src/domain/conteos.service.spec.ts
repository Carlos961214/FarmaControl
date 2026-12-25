import { ConteosService, rotaciones } from './conteos.service';

const fila = (estado: string, extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  tipo: 'ciclico',
  lote_id: 'l1',
  estado,
  contado: null,
  sistema: null,
  contado_por: null,
  ...extra,
});

function armar(conteo: Record<string, unknown>) {
  const hasura = {
    query: jest
      .fn()
      .mockImplementation((q: string) =>
        Promise.resolve(
          q.includes('Aprobadores')
            ? { conteo_aprobador: [{ usuario_id: 'jefe2' }] }
            : { conteo: [conteo] },
        ),
      ),
    mutate: jest
      .fn()
      .mockResolvedValue({ update_conteo: { affected_rows: 1 } }),
  };
  const datos = {
    lotePorId: jest.fn().mockResolvedValue({
      id: 'l1',
      producto_id: 'p1',
      cantidad: 10,
      retenido: false,
    }),
    productoPorId: jest.fn().mockResolvedValue({ ean: '7701234567890' }),
  };
  const inventario = { registrarAjuste: jest.fn().mockResolvedValue({}) };
  const s = new ConteosService(
    hasura as never,
    datos as never,
    inventario as never,
  );
  return { s, hasura, inventario };
}

describe('conteos de inventario', () => {
  const ean = '7701234567890';

  it('si cuadra queda correcto y no revela cifras', async () => {
    const { s } = armar(fila('pendiente'));
    await expect(s.contar('c1', { cantidad: 10, ean }, 'u1')).resolves.toEqual({
      resultado: 'correcto',
    });
  });

  it('la primera diferencia pide recontar y la segunda va a aprobación', async () => {
    await expect(
      armar(fila('pendiente')).s.contar('c1', { cantidad: 8, ean }, 'u1'),
    ).resolves.toEqual({ resultado: 'recontar' });
    await expect(
      armar(fila('recontar')).s.contar('c1', { cantidad: 8, ean }, 'u1'),
    ).resolves.toEqual({ resultado: 'por_aprobar' });
  });

  it('rechaza un EAN de otro producto', async () => {
    await expect(
      armar(fila('pendiente')).s.contar(
        'c1',
        { cantidad: 10, ean: '7700000000000' },
        'u1',
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('quien contó no puede aprobar lo suyo', async () => {
    const { s, inventario } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'u1' }),
    );
    await expect(
      s.resolver('c1', 'aprobar', 'u1', 'administrador'),
    ).rejects.toMatchObject({ status: 403 });
    expect(inventario.registrarAjuste).not.toHaveBeenCalled();
  });

  it('la persona asignada aprueba y se ajusta la diferencia', async () => {
    const { s, inventario } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'u1' }),
    );
    await s.resolver('c1', 'aprobar', 'jefe2', 'auxiliar');
    expect(inventario.registrarAjuste).toHaveBeenCalledWith(
      expect.objectContaining({ cantidad: -2, motivo: 'faltante_conteo' }),
      'jefe2',
    );
  });

  it('quien no está asignado no puede aprobar', async () => {
    const { s } = armar(fila('por_aprobar', { contado_por: 'u1' }));
    await expect(
      s.resolver('c1', 'aprobar', 'u9', 'regente'),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('clasifica la rotación por ventas', () => {
    const r = rotaciones(
      ['a', 'b', 'c', 'd', 'e', 'f'],
      new Map([
        ['a', 50],
        ['b', 20],
        ['c', 10],
        ['d', 5],
        ['e', 1],
      ]),
    );
    expect([
      r.get('a'),
      r.get('b'),
      r.get('c'),
      r.get('d'),
      r.get('f'),
    ]).toEqual(['alta', 'media', 'media', 'baja', 'baja']);
  });
});
