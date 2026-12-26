import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { InventoryService } from '../domain/inventory.service';
import { exigirFecha, exigirId } from '../common/validar';

@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('inventario')
  @Roles('auxiliar', 'regente', 'administrador')
  inventario(
    @Query('q') q?: string,
    @Query('filtro') filtro?: 'todos' | 'con_aviso' | 'en_cuarentena',
  ) {
    return this.inventory.inventario(q, filtro ?? 'todos');
  }

  @Get('productos/:id/kardex')
  @Roles('auxiliar', 'regente', 'administrador')
  kardex(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('loteId') loteId?: string,
  ) {
    exigirFecha(desde);
    exigirFecha(hasta);
    exigirId(loteId);
    return this.inventory.kardex(id, desde ?? '', hasta ?? '', loteId);
  }

  @Get('movimientos')
  @Roles('auxiliar', 'regente', 'administrador')
  historial(
    @Query('productoId') productoId?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('tipo') tipo?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('pagina') pagina?: string,
  ) {
    exigirId(productoId);
    exigirId(usuarioId);
    exigirFecha(desde);
    exigirFecha(hasta);
    return this.inventory.historial({
      productoId,
      usuarioId,
      tipo: tipo as never,
      desde,
      hasta,
      pagina: pagina ? Number(pagina) : 1,
    });
  }

  @Get('conteo')
  @Roles('regente', 'administrador')
  conteo() {
    return this.inventory.hojaConteo();
  }

  @Get('ajustes')
  @Roles('regente', 'administrador')
  listarAjustes() {
    return this.inventory.listarAjustes();
  }

  @Post('ajustes')
  @Roles('regente', 'administrador')
  registrarAjuste(
    @Body()
    body: {
      loteId?: string;
      cantidad?: number;
      motivo?: string;
      soporte?: string;
    },
    @UsuarioActual() sesion: SesionJwt,
  ) {
    exigirId(body?.loteId);
    return this.inventory.registrarAjuste(body, sesion.sub);
  }
}
