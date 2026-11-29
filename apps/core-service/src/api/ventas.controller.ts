import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { VentasService } from '../domain/ventas.service';

@Controller()
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @Post('ventas/escanear')
  @Roles('auxiliar', 'regente', 'administrador')
  escanear(
    @Body() body: { ean?: string; cantidadEnCarrito?: number },
  ) {
    return this.ventas.escanear(
      body?.ean ?? '',
      Number(body?.cantidadEnCarrito ?? 0),
    );
  }

  @Post('ventas')
  @Roles('auxiliar', 'regente', 'administrador')
  crear(
    @Body()
    body: {
      items?: { productoId: string; cantidad: number }[];
      medioPago?: string;
    },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    return this.ventas.crear(
      body?.items ?? [],
      body?.medioPago ?? '',
      sesion.sub,
    );
  }

  @Get('ventas')
  @Roles('regente', 'administrador')
  listar(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.ventas.listar(desde, hasta);
  }

  @Get('ventas/:id')
  @Roles('auxiliar', 'regente', 'administrador')
  obtener(@Param('id') id: string) {
    return this.ventas.obtener(id);
  }

  @Post('faltantes')
  @Roles('auxiliar', 'regente', 'administrador')
  reportarFaltante(
    @Body() body: { loteId?: string },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    return this.ventas.reportarFaltante(body?.loteId ?? '', {
      id: sesion.sub,
      nombre: sesion.nombre,
    });
  }
}
