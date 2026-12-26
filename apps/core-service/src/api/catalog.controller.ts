import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiError } from '../common/api-error';
import { Roles } from '../auth/auth.guards';
import type { RequestConUsuario } from '../auth/auth.guards';
import { CatalogService } from '../domain/catalog.service';
import type { ProductoInput } from '../domain/catalog.service';
import {
  BoxVisionService,
  MAX_FOTO_BYTES,
  MAX_FOTOS,
  type FotoSubida,
} from '../domain/box-vision.service';

@Controller()
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly vision: BoxVisionService,
  ) {}

  @Post('productos/analizar-fotos')
  @Roles('regente', 'administrador')
  @UseInterceptors(
    FilesInterceptor('fotos', MAX_FOTOS, {
      limits: { files: MAX_FOTOS, fileSize: MAX_FOTO_BYTES },
    }),
  )
  analizarFotos(
    @Body('codigoBarras') codigoBarras: string | undefined,
    @UploadedFiles() fotos: FotoSubida[] | undefined,
    @Req() request: RequestConUsuario,
  ) {
    const usuarioId = request.user?.sub;
    if (!usuarioId) {
      throw new ApiError(
        HttpStatus.UNAUTHORIZED,
        'NO_AUTENTICADO',
        'Falta el token de sesión.',
      );
    }
    return this.vision.analizar(usuarioId, fotos ?? [], codigoBarras);
  }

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
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.obtener(id);
  }

  @Patch('productos/:id')
  @Roles('regente', 'administrador')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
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
    @Param('id', ParseUUIDPipe) id: string,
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
    @Param('id', ParseUUIDPipe) id: string,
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
