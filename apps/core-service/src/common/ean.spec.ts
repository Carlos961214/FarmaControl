import { tieneEan } from './ean';

describe('tieneEan', () => {
  const p = { ean: '7701234567897', eans_extra: ['0012345678905'] };

  it('acepta el código principal y los adicionales, sin importar ceros a la izquierda', () => {
    expect(tieneEan(p, '7701234567897')).toBe(true);
    expect(tieneEan(p, '12345678905')).toBe(true);
  });

  it('rechaza un código ajeno', () => {
    expect(tieneEan(p, '7700000000000')).toBe(false);
    expect(tieneEan({ ean: '7701234567897' }, '12345678905')).toBe(false);
  });
});
