import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { DatosService } from '../domain/datos.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly datos: DatosService) {}

  /**
   * Datos para que la web-app pinte sus pantallas. Sin `desde`, carga completa;
   * con `desde` (el `cursor` de la respuesta anterior), solo lo que cambió.
   */
  @Get()
  @Roles('auxiliar', 'regente', 'administrador')
  snapshot(@UsuarioActual() sesion: SesionJwt, @Query('desde') desde?: string) {
    return this.datos.snapshot(sesion, desde);
  }
}
