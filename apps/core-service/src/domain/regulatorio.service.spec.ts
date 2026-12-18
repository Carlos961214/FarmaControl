import {
  fueraDeRango,
  RegulatorioService,
  type ZonaRow,
} from './regulatorio.service';
import type { DatosService } from './datos.service';
import type { HasuraService } from '../hasura/hasura.service';

const ambiente: ZonaRow = {
  id: 'z-amb',
  nombre: 'Área de almacenamiento',
  tipo: 'ambiente',
  temp_min: 15,
  temp_max: 30,
  humedad_min: 35,
  humedad_max: 70,
  activa: true,
  orden: 0,
};
const nevera: ZonaRow = {
  id: 'z-nev',
  nombre: 'Nevera 1',
  tipo: 'nevera',
  temp_min: 2,
  temp_max: 8,
  humedad_min: null,
  humedad_max: null,
  activa: true,
  orden: 1,
};
const apagada: ZonaRow = {
  ...nevera,
  id: 'z-off',
  nombre: 'Nevera vieja',
  activa: false,
};

describe('fueraDeRango', () => {
  it('detecta temperatura y humedad fuera de rango', () => {
    expect(fueraDeRango(ambiente, 24, 55)).toEqual([]);
    expect(fueraDeRango(ambiente, 30, 70)).toEqual([]);
    expect(fueraDeRango(ambiente, 31.5, 75)).toHaveLength(2);
    expect(fueraDeRango(nevera, 9, null)[0]).toContain('2–8');
    expect(fueraDeRango(nevera, 5, null)).toEqual([]);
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
    const query = jest.fn((q: string) =>
      Promise.resolve(
        q.includes('registro_ambiental')
          ? { registro_ambiental: [{ fecha: '2026-12-03T14:00:00Z' }] } // 9 a. m. en Colombia
          : { zona_ambiental: [ambiente, nevera, apagada] },
      ),
    );
    const hasura = { mutate, query } as unknown as HasuraService;
    const datos = {
      configuracion: () => Promise.resolve({ opera_24h: false }),
    } as unknown as DatosService;
    return { s: new RegulatorioService(hasura, datos), mutate };
  }

  it('en rango: guarda sin avisar', async () => {
    const { s, mutate } = servicio();
    const r = await s.registrarAmbiental(
      { zonaId: 'z-amb', temperatura: '24,5', humedad: 50 },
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
      s.registrarAmbiental({ zonaId: 'z-nev', temperatura: 11 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'ACCION_CORRECTIVA_REQUERIDA' });
    expect(mutate).not.toHaveBeenCalled();

    const r = await s.registrarAmbiental(
      {
        zonaId: 'z-nev',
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
    expect((aviso.objects[0] as unknown as { titulo: string }).titulo).toBe(
      'Nevera 1 fuera de rango',
    );
  });

  it('el ambiente exige humedad y valida valores', async () => {
    const { s } = servicio();
    await expect(
      s.registrarAmbiental({ zonaId: 'z-amb', temperatura: 22 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'HUMEDAD_INVALIDA' });
    await expect(
      s.registrarAmbiental(
        { zonaId: 'z-amb', temperatura: 'abc', humedad: 50 },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'TEMPERATURA_INVALIDA' });
    await expect(
      s.registrarAmbiental({ zonaId: 'otra', temperatura: 20 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'ZONA_INVALIDA' });
    await expect(
      s.registrarAmbiental({ zonaId: 'z-off', temperatura: 5 }, 'u1'),
    ).rejects.toMatchObject({ codigo: 'ZONA_INACTIVA' });
  });

  it('lectura tardía: exige motivo, evita duplicados y queda marcada', async () => {
    const { s: srv, mutate } = servicio();
    const base = { zonaId: 'z-amb', temperatura: 22, humedad: 55 };
    await expect(
      srv.registrarAmbiental(
        { ...base, fecha: '2026-12-02', jornada: 'tarde' },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'MOTIVO_REQUERIDO' });
    await expect(
      srv.registrarAmbiental(
        {
          ...base,
          fecha: '2026-12-03',
          jornada: 'manana',
          motivoTardio: 'Se olvidó',
        },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'LECTURA_YA_REGISTRADA' });
    await expect(
      srv.registrarAmbiental(
        {
          ...base,
          fecha: '2026-12-03',
          jornada: 'noche',
          motivoTardio: 'Se olvidó',
        },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'JORNADA_INVALIDA' });
    await expect(
      srv.registrarAmbiental(
        {
          ...base,
          fecha: '2099-01-01',
          jornada: 'tarde',
          motivoTardio: 'Se olvidó',
        },
        'u1',
      ),
    ).rejects.toMatchObject({ codigo: 'FECHA_FUERA_DE_PLAZO' });
    const r = await srv.registrarAmbiental(
      {
        ...base,
        fecha: '2026-12-03',
        jornada: 'tarde',
        motivoTardio: 'Se olvidó tomarla',
      },
      'u1',
    );
    expect(r.tardio).toBe(true);
    const obj = (
      mutate.mock.calls[0][1] as unknown as { obj: Record<string, unknown> }
    ).obj;
    expect(obj.fecha).toBe('2026-12-03T15:00:00-05:00');
    expect(obj.motivo_tardio).toBe('Se olvidó tomarla');
  });
});

describe('RegulatorioService.eliminarZona', () => {
  function servicio(lecturas: number) {
    const mutate = jest.fn(() =>
      Promise.resolve({ delete_zona_ambiental_by_pk: { id: 'z-nev' } }),
    );
    const query = jest.fn((q: string) =>
      Promise.resolve(
        q.includes('registro_ambiental_aggregate')
          ? { registro_ambiental_aggregate: { aggregate: { count: lecturas } } }
          : { zona_ambiental: [ambiente, nevera, apagada] },
      ),
    );
    const hasura = { mutate, query } as unknown as HasuraService;
    const datos = {} as unknown as DatosService;
    return { s: new RegulatorioService(hasura, datos), mutate };
  }

  it('elimina una zona sin lecturas', async () => {
    const { s, mutate } = servicio(0);
    await expect(s.eliminarZona('z-nev')).resolves.toEqual({ ok: true });
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('no elimina una zona con lecturas: los registros no se borran', async () => {
    const { s, mutate } = servicio(3);
    await expect(s.eliminarZona('z-nev')).rejects.toMatchObject({
      codigo: 'ZONA_CON_LECTURAS',
    });
    expect(mutate).not.toHaveBeenCalled();
  });
});
