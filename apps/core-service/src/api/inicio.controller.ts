import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { InicioService } from '../domain/inicio.service';

@Controller()
export class InicioController {
  constructor(private readonly inicio: InicioService) {}

  @Get('inicio')
  @Roles('auxiliar', 'regente', 'administrador')
  resumen(@UsuarioActual() sesion: SesionJwt) {
    return this.inicio.resumen(sesion);
  }

  @Get('notificaciones')
  @Roles('auxiliar', 'regente', 'administrador')
  notificaciones(@UsuarioActual() sesion: SesionJwt) {
    return this.inicio.notificaciones(sesion);
  }

  @Post('notificaciones/leidas')
  @HttpCode(204)
  @Roles('auxiliar', 'regente', 'administrador')
  async todas(@UsuarioActual() sesion: SesionJwt) {
    await this.inicio.marcarTodas(sesion);
  }

  @Post('notificaciones/descartar-leidas')
  @HttpCode(204)
  @Roles('auxiliar', 'regente', 'administrador')
  async descartarLeidas(@UsuarioActual() sesion: SesionJwt) {
    await this.inicio.descartarLeidas(sesion.sub);
  }

  @Post('notificaciones/:id/descartar')
  @HttpCode(204)
  @Roles('auxiliar', 'regente', 'administrador')
  async descartar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() sesion: SesionJwt,
  ) {
    await this.inicio.descartar([id], sesion.sub);
  }

  @Post('notificaciones/:id/leida')
  @HttpCode(204)
  @Roles('auxiliar', 'regente', 'administrador')
  async leida(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() sesion: SesionJwt,
  ) {
    await this.inicio.marcarLeida(id, sesion.sub);
  }
}
