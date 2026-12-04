import type { ConfiguracionRow } from '../common/types';
import { fueraDeRango, RegulatorioService } from './regulatorio.service';
import type { DatosService } from './datos.service';
import type { HasuraService } from '../hasura/hasura.service';

const config = {
  temp_ambiente_min: 15,
  temp_ambiente_max: 30,
  humedad_min: 35,
  humedad_max: 70,
  usa_nevera: true,
  temp_nevera_min: 2,
  temp_nevera_max: 8,
} as unknown as ConfiguracionRow;

describe('fueraDeRango', () => {
  it('detecta temperatura y humedad fuera de rango', () => {
    expect(fueraDeRango(config, 'ambiente', 24, 55)).toEqual([]);
    expect(fueraDeRango(config, 'ambiente', 30, 70)).toEqual([]);
    expect(fueraDeRango(config, 'ambiente', 31.5, 75)).toHaveLength(2);
    expect(fueraDeRango(config, 'nevera', 9, null)[0]).toContain('2–8');
    expect(fueraDeRango(config, 'nevera', 5, null)).toEqual([]);
  });
});

describe('RegulatorioService.registrarAmbiental', () => {
  function servicio() {
    const mutate = jest.fn((q: string, v: { obj?: Record<string, unknown> }) =>
      Promise.resolve(
        q.includes('insert_registro_ambiental_one')
          ? {
              insert_registro_ambiental_one: {
                id: 'r1',
                fecha: '2026-12-04T13:00:00Z',
                usuario_id: 'u1',
                ...v.obj,
              },
            }
          : { insert_notificacion: { affected_rows: 2 } },
      ),
    );
    const hasura = { mutate } as unknown as HasuraService;
    const datos = {
      configuracion: () => Promise.resolve(config),
    } as unknown as DatosService;
    return { s: new RegulatorioService(hasura, datos), mutate };
  }

  it('en rango: guarda sin avisar', async () => {
    const { s, mutate } = servicio();
    const r = await s.registrarAmbiental(
      { area: 'ambiente', temperatura: '24,5', humedad: 50 },
      'u1',
    );
    expect(r).toMatchObject({
      temperatura: 24.5,
      humedad: 50,
      fueraRango: false,
    });
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('fuera de rango exige acción correctiva y avisa a regente y administrador', async () => {
    const { s, mutate } = servicio();
    await expect(
      s.registrarAmbiental({ area: 'nevera', temperatura: 11 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'ACCION_CORRECTIVA_REQUERIDA' });
    expect(mutate).not.toHaveBeenCalled();

    const r = await s.registrarAmbiental(
      {
        area: 'nevera',
        temperatura: 11,
        accionCorrectiva: 'Se pasó a otra nevera',
      },
      'u1',
    );
    expect(r.fueraRango).toBe(true);
    const aviso = mutate.mock.calls[1][1] as unknown as {
      objects: { rol_destino: string; tipo: string }[];
    };
    expect(aviso.objects.map((o) => o.rol_destino)).toEqual([
      'regente',
      'administrador',
    ]);
    expect(aviso.objects[0].tipo).toBe('ambiente_fuera_rango');
  });

  it('el ambiente exige humedad y valida valores', async () => {
    const { s } = servicio();
    await expect(
      s.registrarAmbiental({ area: 'ambiente', temperatura: 22 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'HUMEDAD_INVALIDA' });
    await expect(
      s.registrarAmbiental(
        { area: 'ambiente', temperatura: 'abc', humedad: 50 },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'TEMPERATURA_INVALIDA' });
    await expect(
      s.registrarAmbiental({ area: 'sotano', temperatura: 20 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'AREA_INVALIDA' });
  });
});
