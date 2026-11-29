import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guards';
import { CatalogService } from '../domain/catalog.service';
import type { ProductoInput } from '../domain/catalog.service';

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('productos')
  @Roles('auxiliar', 'regente', 'administrador')
  listar(
    @Query('q') q?: string,
    @Query('ean') ean?: string,
    @Query('filtro') filtro?: 'activos' | 'apagados' | 'todos',
  ) {
    return this.catalog.listar(q, ean, filtro ?? 'activos');
  }

  @Post('productos')
  @Roles('regente', 'administrador')
  crear(@Body() body: ProductoInput) {
    return this.catalog.crear(body);
  }

  @Get('productos/:id')
  @Roles('auxiliar', 'regente', 'administrador')
  obtener(@Param('id') id: string) {
    return this.catalog.obtener(id);
  }

  @Patch('productos/:id')
  @Roles('regente', 'administrador')
  editar(
    @Param('id') id: string,
    @Body() body: Partial<ProductoInput> & { activo?: boolean },
  ) {
    return this.catalog.editar(id, body);
  }

  @Get('formas-farmaceuticas')
  @Roles('auxiliar', 'regente', 'administrador')
  listarFormas(@Query('incluirInactivas') incluir?: string) {
    return this.catalog.listarFormas(incluir === 'true');
  }

  @Post('formas-farmaceuticas')
  @Roles('regente', 'administrador')
  crearForma(@Body() body: { nombre?: string }) {
    return this.catalog.crearForma(body?.nombre ?? '');
  }

  @Patch('formas-farmaceuticas/:id')
  @Roles('regente', 'administrador')
  editarForma(
    @Param('id') id: string,
    @Body() body: { nombre?: string; activo?: boolean },
  ) {
    return this.catalog.editarForma(id, body);
  }

  @Get('presentaciones')
  @Roles('auxiliar', 'regente', 'administrador')
  listarPresentaciones(@Query('incluirInactivas') incluir?: string) {
    return this.catalog.listarPresentaciones(incluir === 'true');
  }

  @Post('presentaciones')
  @Roles('regente', 'administrador')
  crearPresentacion(@Body() body: { nombre?: string }) {
    return this.catalog.crearPresentacion(body?.nombre ?? '');
  }

  @Patch('presentaciones/:id')
  @Roles('regente', 'administrador')
  editarPresentacion(
    @Param('id') id: string,
    @Body() body: { nombre?: string; activo?: boolean },
  ) {
    return this.catalog.editarPresentacion(id, body);
  }

  @Get('principios-activos')
  @Roles('regente', 'administrador')
  listarPrincipios(@Query('q') q?: string) {
    return this.catalog.listarPrincipios(q);
  }
}
