import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { RegulatorioService } from '../domain/regulatorio.service';

@Controller()
export class RegulatorioController {
  constructor(private readonly regulatorio: RegulatorioService) {}

  /** Lectura del termohigrómetro (ambiente) o del termómetro de la nevera. */
  @Post('ambiente')
  @Roles('auxiliar', 'regente', 'administrador')
  registrar(
    @Body()
    body: {
      area?: string;
      temperatura?: unknown;
      humedad?: unknown;
      accionCorrectiva?: string;
    },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    return this.regulatorio.registrarAmbiental(body ?? {}, sesion.sub);
  }

  @Get('ambiente')
  @Roles('auxiliar', 'regente', 'administrador')
  listar(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.regulatorio.listarAmbiental(desde, hasta);
  }

  /** Libro oficial de medicamentos de control especial (por rango y, opcional, producto). */
  @Get('control-especial/libro')
  @Roles('regente', 'administrador')
  libro(
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('productoId') productoId?: string,
  ) {
    return this.regulatorio.libroControl(desde, hasta, productoId);
  }
}
