import { limpiarFicha } from './ficha';

describe('limpiarFicha', () => {
  it('recorta, descarta lo vacío y lo desconocido', () => {
    expect(
      limpiarFicha({ cedula: ' 123 ', rh: 'O+', eps: '  ', otro: 'x' }),
    ).toEqual({ cedula: '123', rh: 'O+' });
  });

  it('sin datos devuelve null', () => {
    expect(limpiarFicha({ celular: '' })).toBeNull();
  });

  it('rechaza sangre, fechas y tipos inválidos', () => {
    expect(() => limpiarFicha({ rh: 'Z' })).toThrow();
    expect(() => limpiarFicha({ nacimiento: '2001-02-30' })).toThrow();
    expect(() => limpiarFicha({ ingreso: '2/3/2020' })).toThrow();
    expect(() => limpiarFicha({ cedula: 5 })).toThrow();
    expect(() => limpiarFicha('x')).toThrow();
  });
});
