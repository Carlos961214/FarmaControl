import { DatosService } from './datos.service';
import type { HasuraService } from '../hasura/hasura.service';
import type { SesionJwt } from '../auth/auth.guards';

describe('DatosService', () => {
  it('comparte mantenimiento y snapshot entre usuarios concurrentes del mismo rol', async () => {
    const query = jest.fn(async (graphql: string) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (graphql.includes('query LotesParaEstado')) return { lote: [] };
      if (graphql.includes('query Stock')) {
        return { producto: [], notificacion: [] };
      }
      if (graphql.includes('query Sync')) {
        return {
          producto: [],
          lote: [],
          movimiento: [],
          venta: [],
          devolucion: [],
          faltante: [],
          incidente: [],
          notificacion: [],
          usuario: [],
          configuracion: [
            {
              id: 1,
              nombre_drogueria: 'FarmaControl',
              dias_aviso_vencimiento: 90,
              dias_cuarentena: 30,
              dias_plazo_separacion: 1,
              dias_escalar_admin: 15,
              stock_minimo_defecto: 10,
            },
          ],
          forma_farmaceutica: [],
          presentacion: [],
        };
      }
      throw new Error('Consulta inesperada');
    });
    const hasura = { query, mutate: jest.fn() } as unknown as HasuraService;
    const datos = new DatosService(hasura);
    const usuario = {
      sub: 'usuario-1',
      usuario: 'auxiliar',
      nombre: 'Auxiliar',
      rol: 'auxiliar',
    } as SesionJwt;

    await Promise.all(Array.from({ length: 8 }, () => datos.snapshot(usuario)));

    expect(query).toHaveBeenCalledTimes(3);
  });
});
