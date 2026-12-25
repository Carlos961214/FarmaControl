import {
  avance,
  ConteosService,
  rotaciones,
  porAgotarse,
} from './conteos.service';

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

  it('un lote con faltante abierto se pide contar de inmediato', async () => {
    const { s, hasura } = armar(fila('pendiente'));
    hasura.query.mockResolvedValueOnce({
      faltante: [{ lote_id: 'l1' }, { lote_id: 'l2' }],
    });
    await s['asignarFaltantes']([fila('pendiente') as never]);
    const [, variables] = hasura.mutate.mock.calls[0] as [
      string,
      { filas: { lote_id: string }[] },
    ];
    expect(variables.filas.map((f) => f.lote_id)).toEqual(['l2']);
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

  it('administrador y regente pueden aprobar lo que contaron', async () => {
    const { s, inventario } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'u1' }),
    );
    await s.resolver('c1', 'aprobar', 'u1', 'administrador', 'ingreso');
    expect(inventario.registrarAjuste).toHaveBeenCalled();
  });

  it('un auxiliar aprobador no puede aprobar lo suyo', async () => {
    const { s, inventario } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'jefe2' }),
    );
    await expect(
      s.resolver('c1', 'aprobar', 'jefe2', 'auxiliar'),
    ).rejects.toMatchObject({ status: 403 });
    expect(inventario.registrarAjuste).not.toHaveBeenCalled();
  });

  it('la persona asignada aprueba y se ajusta la diferencia', async () => {
    const { s, inventario } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'u1' }),
    );
    await s.resolver('c1', 'aprobar', 'jefe2', 'auxiliar', 'facturacion', 'x');
    expect(inventario.registrarAjuste).toHaveBeenCalledWith(
      expect.objectContaining({ cantidad: -2, motivo: 'error_facturacion' }),
      'jefe2',
    );
  });

  it('no se puede aprobar sin decir qué pasó', async () => {
    const { s, inventario, hasura } = armar(
      fila('por_aprobar', { contado: 8, sistema: 10, contado_por: 'u1' }),
    );
    await expect(
      s.resolver('c1', 'aprobar', 'jefe2', 'auxiliar'),
    ).rejects.toMatchObject({ status: 422 });
    expect(hasura.mutate).not.toHaveBeenCalled();
    expect(inventario.registrarAjuste).not.toHaveBeenCalled();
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

  it('pide verificar lo que está saliendo y le quedan menos de 3 cajas, una vez por cada salida', () => {
    const lotes = [
      { id: 'poco', producto_id: 'a', cantidad: 2 },
      { id: 'contado', producto_id: 'b', cantidad: 1 },
      { id: 'mucho', producto_id: 'c', cantidad: 2 },
      { id: 'otro', producto_id: 'c', cantidad: 5 },
      { id: 'agotado', producto_id: 'd', cantidad: 0 },
      { id: 'quieto', producto_id: 'e', cantidad: 1 },
    ];
    const salidas = ['poco', 'contado', 'mucho', 'agotado'].map((lote_id) => ({
      lote_id,
      fecha: '2026-12-20T10:00:00+00:00',
    }));
    const elegidos = porAgotarse(
      lotes,
      salidas,
      new Map([['contado', '2026-12-21T10:00:00+00:00']]),
      new Set(),
    );
    expect(elegidos.map((l) => l.id)).toEqual(['poco', 'agotado']);
  });

  it('calcula el avance de cada grupo según su plazo', () => {
    const lotes = [
      { id: 'l1', producto_id: 'a' },
      { id: 'l2', producto_id: 'a' },
    ];
    const hechos = [
      {
        lote_id: 'l1',
        tipo: 'ciclico' as const,
        contado_en: '2026-12-22T10:00:00Z',
      },
      {
        lote_id: 'l2',
        tipo: 'ciclico' as const,
        contado_en: '2026-12-01T10:00:00Z',
      },
    ];
    const r = avance(
      lotes,
      new Map([['a', 'alta' as const]]),
      hechos,
      [],
      '2026-12-25',
    );
    expect(r.alta).toEqual({ hechos: 1, total: 2 });
    expect(r.general).toEqual({ hechos: 0, total: 0 });
  });
});
