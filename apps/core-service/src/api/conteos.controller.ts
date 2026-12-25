import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import type { SesionJwt } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import { ConteosService } from '../domain/conteos.service';

@Controller('conteos')
@Roles('auxiliar', 'regente', 'administrador')
export class ConteosController {
  constructor(private readonly conteos: ConteosService) {}

  @Get()
  listar(@UsuarioActual() s: SesionJwt) {
    return this.conteos.listar(s.sub, s.rol);
  }

  @Post('general')
  @Roles('regente', 'administrador')
  general() {
    return this.conteos.iniciarGeneral();
  }

  @Post('libre')
  libre(@Body() body: { productoId?: string }) {
    return this.conteos.iniciarLibre(body.productoId);
  }

  @Get('aprobaciones')
  bandeja(@UsuarioActual() s: SesionJwt) {
    return this.conteos.bandeja(s.sub, s.rol);
  }

  @Get('diferencias')
  diferencias(@UsuarioActual() s: SesionJwt) {
    return this.conteos.diferencias(s.sub, s.rol);
  }

  @Get('aprobadores')
  @Roles('administrador')
  aprobadores() {
    return this.conteos.listarAprobadores();
  }

  @Post('aprobadores')
  @Roles('administrador')
  fijarAprobador(@Body() body: { usuarioId?: string; activo?: boolean }) {
    return this.conteos.fijarAprobador(body.usuarioId, body.activo === true);
  }

  @Post(':id/contar')
  contar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { cantidad?: number; ean?: string },
    @UsuarioActual() s: SesionJwt,
  ) {
    return this.conteos.contar(id, body, s.sub);
  }

  @Post(':id/resolver')
  resolver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { accion?: string; causa?: string; nota?: string },
    @UsuarioActual() s: SesionJwt,
  ) {
    return this.conteos.resolver(
      id,
      body.accion,
      s.sub,
      s.rol,
      body.causa,
      body.nota,
    );
  }
}
