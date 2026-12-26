import {
  Body,
  Controller,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/auth.guards';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import type { SesionJwt } from '../auth/auth.guards';
import { ApiError } from '../common/api-error';
import type { FotoSubida } from '../domain/box-vision.service';
import { EntradasService } from '../domain/entradas.service';
import type { EntradaInput } from '../domain/entradas.service';
import {
  LoteVisionService,
  MAX_FOTO_LOTE_BYTES,
} from '../domain/lote-vision.service';
import { exigirId } from '../common/validar';

@Controller('entradas')
export class EntradasController {
  constructor(
    private readonly entradas: EntradasService,
    private readonly loteVision: LoteVisionService,
  ) {}

  @Post()
  @Roles('auxiliar', 'regente', 'administrador')
  registrar(@Body() body: EntradaInput, @UsuarioActual() sesion: SesionJwt) {
    exigirId(body?.id);
    exigirId(body?.productoId);
    return this.entradas.registrar(body, sesion.sub);
  }

  /** Lee lote y vencimiento de una foto recortada de la caja. */
  @Post('leer-lote')
  @Roles('auxiliar', 'regente', 'administrador')
  @UseInterceptors(
    FileInterceptor('foto', {
      limits: { files: 1, fileSize: MAX_FOTO_LOTE_BYTES },
    }),
  )
  leerLote(
    @UploadedFile() foto: FotoSubida | undefined,
    @UsuarioActual() sesion: SesionJwt,
  ) {
    if (!sesion?.sub) {
      throw new ApiError(
        HttpStatus.UNAUTHORIZED,
        'NO_AUTENTICADO',
        'Falta el token de sesión.',
      );
    }
    return this.loteVision.leer(sesion.sub, foto);
  }
}
