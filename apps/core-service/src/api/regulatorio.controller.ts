import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { RegulatorioService } from '../domain/regulatorio.service';
import { exigirId } from '../common/validar';

@Controller()
export class RegulatorioController {
  constructor(private readonly regulatorio: RegulatorioService) {}

  /** Lectura del termohigrómetro (ambiente) o del termómetro de la nevera. */
  @Post('ambiente')
  @Roles('auxiliar', 'regente', 'administrador')
  registrar(
    @Body()
    body: {
      zonaId?: string;
      temperatura?: unknown;
      humedad?: unknown;
      accionCorrectiva?: string;
      fecha?: string;
      jornada?: string;
      motivoTardio?: string;
    },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    return this.regulatorio.registrarAmbiental(body ?? {}, sesion.sub);
  }

  /** Neveras y áreas con nombre y rango propio. */
  @Get('ambiente/zonas')
  @Roles('auxiliar', 'regente', 'administrador')
  zonas(@Query('todas') todas?: string) {
    return this.regulatorio.zonasDto(todas === '1');
  }

  @Post('ambiente/zonas')
  @Roles('regente', 'administrador')
  crearZona(@Body() body: Record<string, unknown>) {
    return this.regulatorio.crearZona(body ?? {});
  }

  @Patch('ambiente/zonas/:id')
  @Roles('regente', 'administrador')
  actualizarZona(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.regulatorio.actualizarZona(id, body ?? {});
  }

  /** Elimina una zona creada por error o que ya no existe; solo si nunca tuvo lecturas (los registros no se borran). */
  @Delete('ambiente/zonas/:id')
  @Roles('regente', 'administrador')
  eliminarZona(@Param('id', ParseUUIDPipe) id: string) {
    return this.regulatorio.eliminarZona(id);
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
    exigirId(productoId);
    return this.regulatorio.libroControl(desde, hasta, productoId);
  }
}
