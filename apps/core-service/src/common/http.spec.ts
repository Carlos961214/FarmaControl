import { origenPermitido } from './http';

describe('origenPermitido', () => {
  const lista = 'https://farmacontrol.vercel.app/, http://localhost:5173';

  it('acepta los orígenes configurados y las vistas previas propias', () => {
    expect(origenPermitido(undefined, lista)).toBe(true);
    expect(origenPermitido('https://farmacontrol.vercel.app', lista)).toBe(
      true,
    );
    expect(
      origenPermitido(
        'https://farmacontrol-abc123-carlos961214s-projects.vercel.app',
        lista,
      ),
    ).toBe(true);
  });

  it('rechaza cualquier otro', () => {
    expect(origenPermitido('https://otro.vercel.app', lista)).toBe(false);
    expect(
      origenPermitido('https://farmacontrol.vercel.app.otro.com', lista),
    ).toBe(false);
  });
});
