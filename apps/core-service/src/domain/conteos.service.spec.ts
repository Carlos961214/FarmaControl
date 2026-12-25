import {
  ConteosService,
  periodos,
  planMetas,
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

  it('las metas arrancan el lunes, cada dos lunes y el primero del mes', () => {
    expect(periodos('2026-12-25')).toEqual({
      semanal: '2026-12-21',
      bisemanal: '2026-12-21',
      mensual: '2026-12-01',
    });
    expect(periodos('2026-12-20').semanal).toBe('2026-12-14');
  });

  it('sortea el 10 % y el 20 % de los productos, y el mes los lleva todos', () => {
    const lotes = Array.from({ length: 50 }, (_, i) => ({
      id: `l${i}`,
      producto_id: `p${i}`,
    }));
    const hechos = [{ lote_id: 'l1', contado_en: '2026-12-02T10:00:00Z' }];
    const plan = planMetas(lotes, hechos, '2026-12-25');
    expect(plan.semanal.miembros.size).toBe(5);
    expect(plan.bisemanal.miembros.size).toBe(10);
    expect(plan.mensual.miembros.size).toBe(50);
    expect([...plan.mensual.hechos]).toEqual(['l1']);
    // Lo contado antes de que empezara la semana no cuenta para la semanal
    expect(plan.semanal.hechos.size).toBe(0);
    // El sorteo no cambia mientras dure el periodo
    expect(planMetas(lotes, [], '2026-12-27').semanal.miembros).toEqual(
      plan.semanal.miembros,
    );
  });

  it('un faltante es una misión aunque el lote ya estuviera en una meta', async () => {
    const { s, hasura } = armar(fila('pendiente'));
    hasura.query.mockResolvedValueOnce({
      salidas: [],
      hechos: [],
      faltante: [{ lote_id: 'l1' }, { lote_id: 'l2' }],
    });
    await s['asignarMisiones']([fila('pendiente') as never]);
    const variables = hasura.mutate.mock.calls.map((c) => (c as unknown[])[1]);
    expect(variables[0]).toEqual({ ids: ['c1'], tipo: 'libre' });
    expect(variables[1]).toMatchObject({
      filas: [{ lote_id: 'l2', tipo: 'libre' }],
    });
  });
});
