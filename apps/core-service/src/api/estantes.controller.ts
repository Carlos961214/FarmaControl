import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { EstantesService } from '../domain/estantes.service';
import type {
  EstanteInput,
  UbicacionInput,
} from '../domain/estantes.service';

/** Ubicación de los productos. La lista de estantes viaja en la sincronización. */
@Controller()
export class EstantesController {
  constructor(private readonly estantes: EstantesService) {}

  @Post('estantes')
  @Roles('auxiliar', 'regente', 'administrador')
  crear(@Body() body: EstanteInput) {
    return this.estantes.crear(body);
  }

  @Delete('estantes/:id')
  @Roles('regente', 'administrador')
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.estantes.eliminar(id);
  }

  @Patch('productos/:id/ubicacion')
  @Roles('auxiliar', 'regente', 'administrador')
  ubicar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UbicacionInput,
  ) {
    return this.estantes.ubicar(id, body);
  }
}
