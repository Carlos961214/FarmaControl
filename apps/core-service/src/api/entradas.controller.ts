import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { EntradasService } from '../domain/entradas.service';
import type { EntradaInput } from '../domain/entradas.service';

@Controller('entradas')
export class EntradasController {
  constructor(private readonly entradas: EntradasService) {}

  @Post()
  @Roles('auxiliar', 'regente', 'administrador')
  registrar(@Body() body: EntradaInput, @UsuarioActual() sesion: SesionJwt) {
    return this.entradas.registrar(body, sesion.sub);
  }
}
