import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { PermiteTemporal, Public, Roles } from './auth.guards';
import { AuthService } from './auth.service';
import { UsuarioActual } from './usuario-actual.decorator';
import type { SesionJwt } from './auth.guards';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(
    @Body() body: { usuario?: string; password?: string; recordar?: boolean },
  ) {
    return this.auth.login(
      body?.usuario ?? '',
      body?.password ?? '',
      body?.recordar === true,
    );
  }

  @Get('me')
  @PermiteTemporal()
  @Roles('auxiliar', 'regente', 'administrador')
  me(@UsuarioActual() sesion: SesionJwt) {
    return this.auth.me(sesion.sub);
  }

  @Post('cambiar-password')
  @PermiteTemporal()
  @HttpCode(204)
  @Roles('auxiliar', 'regente', 'administrador')
  async cambiarPassword(
    @UsuarioActual() sesion: SesionJwt,
    @Body() body: { actual?: string; nueva?: string },
  ) {
    await this.auth.cambiarPassword(
      sesion.sub,
      body?.actual ?? '',
      body?.nueva ?? '',
    );
  }
}
