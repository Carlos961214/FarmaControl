import { asignarFefo, lotesVendiblesFefo } from './fefo';

const lote = (
  codigo: string,
  fecha_vencimiento: string,
  cantidad: number,
  extra: Partial<{ estado: string; retenido: boolean }> = {},
) => ({
  codigo,
  fecha_vencimiento,
  cantidad,
  estado: (extra.estado ?? 'disponible') as 'disponible',
  retenido: extra.retenido ?? false,
});

describe('FEFO', () => {
  const hoy = '2026-01-01';

  it('ordena del que vence primero al que vence después y desempata por código', () => {
    const orden = lotesVendiblesFefo(
      [
        lote('C', '2027-06-01', 5),
        lote('B', '2026-09-01', 5),
        lote('A2', '2026-05-01', 5),
        lote('A1', '2026-05-01', 5),
      ],
      30,
      hoy,
    );
    expect(orden.map((l) => l.codigo)).toEqual(['A1', 'A2', 'B', 'C']);
  });

  it('excluye lotes en cuarentena, vencidos, retenidos, agotados o dentro de los días de cuarentena', () => {
    const orden = lotesVendiblesFefo(
      [
        lote('CUA', '2026-03-01', 5, { estado: 'cuarentena' }),
        lote('VEN', '2025-12-01', 5, { estado: 'vencido' }),
        lote('RET', '2026-04-01', 5, { retenido: true }),
        lote('CERO', '2026-04-01', 0),
        // Sigue "disponible" porque el mantenimiento no ha corrido, pero vence en 31 días o menos
        lote('LIMITE', '2026-01-31', 5),
        lote('OK', '2026-02-01', 5),
      ],
      30,
      hoy,
    );
    expect(orden.map((l) => l.codigo)).toEqual(['OK']);
  });

  it('reparte las cajas empezando por el lote más próximo a vencer', () => {
    const vendibles = lotesVendiblesFefo(
      [lote('NUEVO', '2027-01-01', 10), lote('VIEJO', '2026-06-01', 3)],
      30,
      hoy,
    );
    expect(
      asignarFefo(vendibles, 5)?.map((a) => [a.lote.codigo, a.cantidad]),
    ).toEqual([
      ['VIEJO', 3],
      ['NUEVO', 2],
    ]);
    expect(
      asignarFefo(vendibles, 2)?.map((a) => [a.lote.codigo, a.cantidad]),
    ).toEqual([['VIEJO', 2]]);
    expect(asignarFefo(vendibles, 14)).toBeNull();
  });
});
