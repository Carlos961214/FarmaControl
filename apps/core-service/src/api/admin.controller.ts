import type { Ficha } from '../common/ficha';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import type { Rol } from '../common/types';
import { AdminService } from '../domain/admin.service';

@Controller()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('usuarios')
  @Roles('administrador')
  listarUsuarios() {
    return this.admin.listarUsuarios();
  }

  @Post('usuarios')
  @Roles('administrador')
  crearUsuario(
    @Body()
    body: {
      nombre?: string;
      usuario?: string;
      rol?: Rol;
      passwordTemporal?: string;
    },
  ) {
    return this.admin.crearUsuario(body);
  }

  @Patch('usuarios/:id')
  @Roles('administrador')
  editarUsuario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      activo?: boolean;
      rol?: Rol;
      passwordTemporal?: string;
      correo?: string;
      foto?: string;
      ficha?: Ficha;
    },
  ) {
    return this.admin.editarUsuario(id, body);
  }

  @Get('configuracion')
  @Roles('auxiliar', 'regente', 'administrador')
  obtenerConfiguracion() {
    return this.admin.obtenerConfiguracion();
  }

  @Put('configuracion')
  @Roles('administrador')
  guardarConfiguracion(
    @Body()
    body: {
      nombreDrogueria?: string;
      diasAvisoVencimiento?: number;
      diasPlazoSeparacion?: number;
      diasEscalarAdmin?: number;
      stockMinimoDefecto?: number;
      opera24h?: boolean;
    },
  ) {
    return this.admin.guardarConfiguracion(body);
  }
}
