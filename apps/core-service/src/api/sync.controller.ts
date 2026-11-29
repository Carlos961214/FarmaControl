import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { DatosService } from '../domain/datos.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly datos: DatosService) {}

  /** Foto completa de la base para que la web-app pinte sus pantallas. */
  @Get()
  @Roles('auxiliar', 'regente', 'administrador')
  snapshot(@UsuarioActual() sesion: SesionJwt) {
    return this.datos.snapshot(sesion);
  }
}
