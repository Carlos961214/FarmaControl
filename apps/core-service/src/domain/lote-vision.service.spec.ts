import { ConfigService } from '@nestjs/config';
import { GeminiOcrService, normalizarLote } from './gemini-ocr.service';
import type { HasuraService } from '../hasura/hasura.service';
import { LoteVisionService, MAX_LECTURAS_LOTE } from './lote-vision.service';

const jpeg = () => ({ buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });

function respuestaGemini(data: unknown) {
  return {
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue({
      candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }],
    }),
  } as unknown as Response;
}

function servicio() {
  const gemini = new GeminiOcrService(
    new ConfigService({ GEMINI_API_KEY: 'k' }),
  );
  // Cupo compartido simulado: cuenta por (usuario, bucket) como la función de la base
  const cuentas = new Map<string, number>();
  const hasura = {
    mutate: jest.fn((_q: string, v: { u: string; b: string; l: number }) => {
      const k = `${v.u}|${v.b}`;
      const n = (cuentas.get(k) ?? 0) + 1;
      cuentas.set(k, n);
      return Promise.resolve({ consume_rate_limit: [{ allowed: n <= v.l }] });
    }),
  };
  return new LoteVisionService(gemini, hasura as unknown as HasuraService);
}

describe('normalizarLote', () => {
  it('quita rótulos y espacios y pasa a mayúsculas', () => {
    expect(normalizarLote('Lote: ab 123')).toBe('AB123');
    expect(normalizarLote('LOT 4F9K2')).toBe('4F9K2');
    expect(normalizarLote('L: 23A45')).toBe('23A45');
    expect(normalizarLote('Lote No. 778-B')).toBe('778-B');
  });

  it('no recorta una L que es parte del lote', () => {
    expect(normalizarLote('L23A45')).toBe('L23A45');
    expect(normalizarLote('LA2345')).toBe('LA2345');
  });
});

describe('LoteVisionService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('devuelve lotes y vencimientos validados; mes y año = último día del mes', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuestaGemini({
        transcripcion: 'LOTE: B23K45\nVENCE: 02/2028',
        lotes: [
          { valor: 'LOTE: B23K45', confianza: 'alta' },
          { valor: '823K45', confianza: 'baja' },
          { valor: 'B23K45', confianza: 'media' },
        ],
        vencimientos: [
          {
            texto: 'VENCE: 02/2028',
            anio: 2028,
            mes: 2,
            dia: null,
            confianza: 'alta',
          },
          { texto: '31/02/28', anio: 28, mes: 2, dia: 31, confianza: 'baja' },
          { texto: '15 MAR 27', anio: 27, mes: 3, dia: 15, confianza: 'media' },
        ],
      }),
    );
    jest.spyOn(console, 'info').mockImplementation(() => {});

    const r = await servicio().leer('u1', jpeg());

    expect(r.lotes).toEqual([
      { valor: 'B23K45', confianza: 'alta' },
      { valor: '823K45', confianza: 'baja' },
    ]);
    expect(r.vencimientos).toEqual([
      {
        texto: 'VENCE: 02/2028',
        fecha: '2028-02-29',
        solo_mes: true,
        confianza: 'alta',
      },
      {
        texto: '15 MAR 27',
        fecha: '2027-03-15',
        solo_mes: false,
        confianza: 'media',
      },
    ]);
    const cuerpo = JSON.parse(
      (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string,
    ) as { contents: { parts: { text?: string }[] }[] };
    expect(cuerpo.contents[0].parts[0].text).toContain(
      'NUNCA devuelvas la fecha de fabricación',
    );
  });

  it('rechaza archivos que no son imagen sin llamar a Gemini', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    await expect(
      servicio().leer('u1', { buffer: Buffer.from('hola mundo') }),
    ).rejects.toMatchObject({ codigo: 'FORMATO_NO_SOPORTADO' });
    await expect(servicio().leer('u1', undefined)).rejects.toMatchObject({
      codigo: 'FOTO_INVALIDA',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('limita las lecturas seguidas por usuario', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(
          respuestaGemini({ transcripcion: '', lotes: [], vencimientos: [] }),
        ),
      );
    jest.spyOn(console, 'info').mockImplementation(() => {});
    const s = servicio();
    for (let i = 0; i < MAX_LECTURAS_LOTE; i++) await s.leer('u1', jpeg());
    await expect(s.leer('u1', jpeg())).rejects.toMatchObject({
      codigo: 'LIMITE_LECTURAS_LOTE',
    });
    await expect(s.leer('u2', jpeg())).resolves.toBeDefined();
  });

  it('si el cupo compartido no responde, no llama a la IA', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const gemini = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'k' }),
    );
    const hasura = { mutate: jest.fn().mockResolvedValue({}) };
    const s = new LoteVisionService(gemini, hasura as unknown as HasuraService);
    await expect(s.leer('u1', jpeg())).rejects.toMatchObject({
      codigo: 'LIMITE_ANALISIS_NO_DISPONIBLE',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('una respuesta con forma inválida da un error claro', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaGemini({ lotes: 'x' }));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(servicio().leer('u1', jpeg())).rejects.toMatchObject({
      codigo: 'RESPUESTA_IA_INVALIDA',
    });
  });
});
