import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { HasuraService } from '../hasura/hasura.service';
import { GeminiOcrService, type LecturaLoteGemini } from './gemini-ocr.service';
import type { FotoSubida } from './box-vision.service';

/** Un recorte del lote pesa ~150-400 KB; 2 MB deja margen para cámaras grandes. */
export const MAX_FOTO_LOTE_BYTES = 2 * 1024 * 1024;
/** Al recibir un pedido se leen muchos lotes seguidos: cupo propio, aparte del de cajas. */
export const MAX_LECTURAS_LOTE = 150;
const VENTANA_SEGUNDOS = 15 * 60;

function esImagen(buffer: Buffer): boolean {
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const png = buffer[0] === 0x89 && buffer.subarray(1, 4).toString() === 'PNG';
  return buffer.length >= 4 && (jpeg || png);
}

@Injectable()
export class LoteVisionService {
  constructor(
    private readonly gemini: GeminiOcrService,
    private readonly hasura: HasuraService,
  ) {}

  async leer(
    usuarioId: string,
    foto: FotoSubida | undefined,
  ): Promise<LecturaLoteGemini> {
    if (!foto || !Buffer.isBuffer(foto.buffer) || foto.buffer.length === 0) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        'FOTO_INVALIDA',
        'Envía una foto del lote o de la fecha de vencimiento.',
      );
    }
    if (foto.buffer.length > MAX_FOTO_LOTE_BYTES) {
      throw new ApiError(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FOTO_DEMASIADO_GRANDE',
        'La foto debe pesar máximo 2 MB.',
      );
    }
    if (!esImagen(foto.buffer)) {
      throw new ApiError(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'FORMATO_NO_SOPORTADO',
        'Formato no compatible. Usa la cámara de la app (JPEG) o una foto JPEG o PNG.',
      );
    }
    await this.consumir(usuarioId);
    const inicio = Date.now();
    const lectura = await this.gemini.leerLoteVencimiento(foto);
    // Solo tiempos y conteos, nunca el contenido leído
    console.info(
      'OcrLoteTiempos',
      JSON.stringify({
        bytes: foto.buffer.length,
        gemini_ms: Date.now() - inicio,
        lotes: lectura.lotes.length,
        vencimientos: lectura.vencimientos.length,
      }),
    );
    return lectura;
  }

  /**
   * Cupo compartido entre todas las instancias del servidor (tabla rate_limit en la base
   * de datos): el contador es exacto aunque Vercel levante varias copias en paralelo.
   */
  private async consumir(usuarioId: string): Promise<void> {
    const r = await this.hasura.mutate<{
      consume_rate_limit: { allowed: boolean }[];
    }>(
      `mutation CupoLote($u: uuid!, $b: String!, $l: Int!, $v: Int!) {
        consume_rate_limit(args: { p_user_id: $u, p_bucket: $b, p_limit: $l, p_window_seconds: $v }) {
          allowed
        }
      }`,
      { u: usuarioId, b: 'lote', l: MAX_LECTURAS_LOTE, v: VENTANA_SEGUNDOS },
    );
    const permitido = r.consume_rate_limit?.[0]?.allowed;
    if (typeof permitido !== 'boolean') {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'LIMITE_ANALISIS_NO_DISPONIBLE',
        'No se pudo validar el límite de lecturas. Intenta de nuevo o escribe el lote.',
      );
    }
    if (!permitido) {
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'LIMITE_LECTURAS_LOTE',
        'Hiciste muchas lecturas seguidas. Espera unos minutos o escribe el lote.',
      );
    }
  }
}
