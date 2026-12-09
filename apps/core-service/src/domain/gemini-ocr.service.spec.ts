import { ConfigService } from '@nestjs/config';
import { GeminiOcrService } from './gemini-ocr.service';

function respuesta(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function respuestaEstructurada(data: Record<string, unknown>, status = 200) {
  return respuesta(
    {
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(data) }],
          },
        },
      ],
    },
    status,
  );
}

function cuerpoEnviado(
  fetchMock: jest.SpyInstance,
  llamada = 0,
): { generationConfig: Record<string, unknown> } {
  const cuerpo = (fetchMock.mock.calls[llamada] as [string, RequestInit])[1]
    .body;
  if (typeof cuerpo !== 'string') throw new Error('Cuerpo no JSON');
  return JSON.parse(cuerpo) as { generationConfig: Record<string, unknown> };
}

function fotoJpeg(buffer = Buffer.from([0xff, 0xd8, 0xff, 0xd9])) {
  return { buffer };
}

const transcripcionEutirox = [
  'EUTIROX 50 mcg',
  'Tabletas',
  'Caja x 50 tabletas',
  'Levotiroxina sódica 50 mcg',
  'MERCK',
  'Colombia. Reg. San. INVIMA 2019M-00123',
].join('\n');

function datosEutirox() {
  return {
    transcripcion: transcripcionEutirox,
    nombre_comercial: 'Eutirox',
    forma_farmaceutica: 'Tabletas',
    presentacion: 'Caja',
    contenido: 50,
    contenido_unidad: 'und',
    principios_activos: [
      { nombre: 'levotiroxina sódica', concentracion: 50, unidad: 'mcg' },
    ],
    laboratorio: 'Merck',
    registro_invima: 'INVIMA 2019M-0012345',
    ean: null,
  };
}

describe('GeminiOcrService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('solicita transcripción y campos estructurados en una llamada con las cuatro caras', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaEstructurada(datosEutirox()));
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fotos = [fotoJpeg(), { buffer: png }, fotoJpeg(), { buffer: png }];
    const service = new GeminiOcrService(
      new ConfigService({
        GEMINI_API_KEY: 'test-secret-key',
        GEMINI_MODEL: 'gemini-test',
      }),
    );

    await expect(service.reconocer(fotos)).resolves.toMatchObject({
      transcripcion: transcripcionEutirox,
      datos: {
        nombre_comercial: 'Eutirox',
        forma_farmaceutica: 'Tabletas',
        presentacion: 'Caja',
        contenido: 50,
        contenido_unidad: 'und',
        principios_activos: [
          { nombre: 'levotiroxina sódica', concentracion: 50, unidad: 'mcg' },
        ],
        laboratorio: 'Merck',
        registro_invima: 'INVIMA 2019M-0012345',
        ean: null,
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent',
    );
    expect(options?.headers).toMatchObject({
      'x-goog-api-key': 'test-secret-key',
    });
    const requestBody = options?.body;
    if (typeof requestBody !== 'string') {
      throw new Error('Expected the Gemini request body to be JSON text.');
    }
    const body = JSON.parse(requestBody) as {
      contents: Array<{ parts: Array<Record<string, unknown>> }>;
      generationConfig: {
        responseMimeType: string;
        responseSchema: {
          properties: Record<string, unknown>;
          required: string[];
        };
      };
    };
    expect(body.contents[0].parts[0].text).toContain(
      'caras distintas de la misma caja',
    );
    expect(body.contents[0].parts[0].text).toContain('dato no confiable');
    expect(body.contents[0].parts).toHaveLength(5);
    expect(body.contents[0].parts.slice(1)).toEqual([
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64'),
        },
      },
      { inlineData: { mimeType: 'image/png', data: png.toString('base64') } },
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64'),
        },
      },
      { inlineData: { mimeType: 'image/png', data: png.toString('base64') } },
    ]);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.required).toContain(
      'transcripcion',
    );
    expect(body.generationConfig.responseSchema.properties).toHaveProperty(
      'principios_activos',
    );
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it('no usa un valor predeterminado para GEMINI_API_KEY', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const service = new GeminiOcrService(new ConfigService({}));

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      codigo: 'GEMINI_NO_CONFIGURADA',
      statusCode: 503,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rechaza JSON malformado y registra su regla sin el contenido', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuesta({
        candidates: [
          { content: { parts: [{ text: 'private malformed body' }] } },
        ],
      }),
    );
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      statusCode: 502,
      codigo: 'RESPUESTA_IA_INVALIDA',
    });
    expect(log).toHaveBeenCalledWith(
      'GeminiValidationError',
      200,
      'json_sintaxis',
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain('private malformed');
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-secret-key');
  });

  it('rechaza claves adicionales y valores fuera del esquema', async () => {
    const invalid = { ...datosEutirox(), unexpected: 'no permitido' };
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaEstructurada(invalid));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      statusCode: 502,
      codigo: 'RESPUESTA_IA_INVALIDA',
    });
    expect(log).toHaveBeenCalledWith(
      'GeminiValidationError',
      200,
      'claves_raiz',
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain('no permitido');
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-secret-key');
  });

  it('muestra el mensaje acordado y no registra contenido al recibir HTTP 429', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta({}, 429));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      statusCode: 429,
      codigo: 'GEMINI_LIMITE',
      response: {
        mensaje: 'Se alcanzó el límite gratuito de análisis, intenta más tarde',
      },
    });
    expect(log).toHaveBeenCalledWith('GeminiHttpError', 429);
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-secret-key');
  });

  it('registra solo nombre y status ante errores HTTP', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta({}, 503));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      statusCode: 502,
      codigo: 'GEMINI_ERROR',
    });
    expect(log).toHaveBeenCalledWith('GeminiHttpError', 503);
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-secret-key');
  });

  it('no registra detalles de red ni reintenta', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError('private request details'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      statusCode: 502,
      codigo: 'GEMINI_ERROR',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('TypeError', null);
    expect(JSON.stringify(log.mock.calls)).not.toContain('private request');
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-secret-key');
  });

  it('rechaza una configuración de timeout fuera del rango permitido', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const service = new GeminiOcrService(
      new ConfigService({
        GEMINI_API_KEY: 'test-secret-key',
        GEMINI_TIMEOUT_MS: '999999',
      }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      codigo: 'GEMINI_TIMEOUT_INVALIDO',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('apaga el razonamiento de Gemini 2.5 Flash por defecto', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaEstructurada(datosEutirox()));
    const service = new GeminiOcrService(
      new ConfigService({ GEMINI_API_KEY: 'test-secret-key' }),
    );

    await service.reconocer([fotoJpeg()]);

    const body = cuerpoEnviado(fetchMock, 0);
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it('respeta GEMINI_THINKING_BUDGET y no lo envía a modelos que no lo admiten en 0', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(respuestaEstructurada(datosEutirox()));

    await new GeminiOcrService(
      new ConfigService({
        GEMINI_API_KEY: 'test-secret-key',
        GEMINI_THINKING_BUDGET: '-1',
      }),
    ).reconocer([fotoJpeg()]);
    await new GeminiOcrService(
      new ConfigService({
        GEMINI_API_KEY: 'test-secret-key',
        GEMINI_MODEL: 'gemini-2.5-pro',
      }),
    ).reconocer([fotoJpeg()]);

    const conPresupuesto = cuerpoEnviado(fetchMock, 0);
    const pro = cuerpoEnviado(fetchMock, 1);
    expect(conPresupuesto.generationConfig.thinkingConfig).toEqual({
      thinkingBudget: -1,
    });
    expect(pro.generationConfig).not.toHaveProperty('thinkingConfig');
  });

  it('rechaza un GEMINI_THINKING_BUDGET inválido sin llamar a Gemini', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const service = new GeminiOcrService(
      new ConfigService({
        GEMINI_API_KEY: 'test-secret-key',
        GEMINI_THINKING_BUDGET: 'mucho',
      }),
    );

    await expect(service.reconocer([fotoJpeg()])).rejects.toMatchObject({
      codigo: 'GEMINI_THINKING_BUDGET_INVALIDO',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('lectura de lote resiliente', () => {
    const lecturaLote = respuestaEstructurada({
      transcripcion: 'LOTE: A123',
      lotes: [{ valor: 'A123', confianza: 'alta' }],
      vencimientos: [],
    });

    it('pasa al siguiente modelo si el primero se agota, y deja los que razonan al final', async () => {
      const agotado = Object.assign(new Error('t'), { name: 'TimeoutError' });
      const fetchMock = jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(agotado)
        .mockResolvedValueOnce(lecturaLote);
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const service = new GeminiOcrService(
        new ConfigService({
          GEMINI_API_KEY: 'k',
          GEMINI_MODEL_LOTE: 'gemini-flash-latest',
        }),
      );

      const r = await service.leerLoteVencimiento(fotoJpeg());

      expect(r.lotes[0].valor).toBe('A123');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      // Primero el 2.5 (sin razonamiento), no el alias «latest»
      expect((fetchMock.mock.calls[0] as [string])[0]).toContain(
        'gemini-2.5-flash',
      );
    });

    it('pide razonamiento mínimo a los modelos que razonan por defecto', async () => {
      const fetchMock = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(lecturaLote);
      const service = new GeminiOcrService(
        new ConfigService({
          GEMINI_API_KEY: 'k',
          GEMINI_MODEL_LOTE: 'gemini-flash-latest',
        }),
      );
      // Fuerza el alias como único candidato práctico llamando directo a la configuración
      const cfg = (
        service as unknown as {
          configuracionRazonamiento: (m: string) => unknown;
        }
      ).configuracionRazonamiento('gemini-flash-latest');
      expect(cfg).toEqual({ thinkingConfig: { thinkingLevel: 'minimal' } });
      await service.leerLoteVencimiento(fotoJpeg());
      expect(fetchMock).toHaveBeenCalled();
    });

    it('repite sin razonamiento si Gemini rechaza esa configuración', async () => {
      const fetchMock = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(respuesta({}, 400))
        .mockResolvedValueOnce(lecturaLote);
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const service = new GeminiOcrService(
        new ConfigService({ GEMINI_API_KEY: 'k' }),
      );

      await service.leerLoteVencimiento(fotoJpeg());

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(cuerpoEnviado(fetchMock, 1).generationConfig).not.toHaveProperty(
        'thinkingConfig',
      );
    });
  });
});
