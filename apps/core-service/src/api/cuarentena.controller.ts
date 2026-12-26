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
import { CuarentenaService } from '../domain/cuarentena.service';
import { exigirId } from '../common/validar';

@Controller()
export class CuarentenaController {
  constructor(private readonly cuarentena: CuarentenaService) {}

  @Get('cuarentena')
  @Roles('auxiliar', 'regente', 'administrador')
  listar() {
    return this.cuarentena.listar();
  }

  @Post('lotes/:id/separacion')
  @HttpCode(204)
  @Roles('auxiliar', 'regente')
  async separar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() sesion: SesionJwt,
  ) {
    await this.cuarentena.confirmarSeparacion(id, sesion.sub);
  }

  @Get('devoluciones')
  @Roles('regente', 'administrador')
  listarDevoluciones() {
    return this.cuarentena.listarDevoluciones();
  }

  @Post('devoluciones')
  @Roles('regente', 'administrador')
  registrarDevolucion(
    @Body()
    body: {
      loteId?: string;
      destino?: string;
      documentoSoporte?: string;
      cajas?: number;
    },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    exigirId(body?.loteId);
    return this.cuarentena.registrarDevolucion(body, sesion.sub);
  }

  @Post('incidentes/:id/cierre')
  @HttpCode(204)
  @Roles('administrador')
  async cerrar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { acta?: string },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    await this.cuarentena.cerrarIncidente(id, body?.acta ?? '', sesion.sub);
  }
}
