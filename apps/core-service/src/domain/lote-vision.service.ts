import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { GeminiOcrService, type LecturaLoteGemini } from './gemini-ocr.service';
import type { FotoSubida } from './box-vision.service';

/** Un recorte del lote pesa ~150-400 KB; 2 MB deja margen para cámaras grandes. */
export const MAX_FOTO_LOTE_BYTES = 2 * 1024 * 1024;
/** Al recibir un pedido se leen muchos lotes seguidos: cupo propio, aparte del de cajas. */
export const MAX_LECTURAS_LOTE = 150;
const VENTANA_MS = 15 * 60 * 1000;

function esImagen(buffer: Buffer): boolean {
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const png = buffer[0] === 0x89 && buffer.subarray(1, 4).toString() === 'PNG';
  return buffer.length >= 4 && (jpeg || png);
}

@Injectable()
export class LoteVisionService {
  /**
   * Cupo en memoria por instancia: frena abusos sin tocar la base de datos.
   * El límite real del proveedor (429) se informa al usuario igual que en el análisis de cajas.
   */
  private readonly usos = new Map<string, number[]>();

  constructor(private readonly gemini: GeminiOcrService) {}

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
    this.consumir(usuarioId);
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

  private consumir(usuarioId: string, ahora = Date.now()): void {
    const recientes = (this.usos.get(usuarioId) ?? []).filter(
      (t) => ahora - t < VENTANA_MS,
    );
    if (recientes.length >= MAX_LECTURAS_LOTE) {
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'LIMITE_LECTURAS_LOTE',
        'Hiciste muchas lecturas seguidas. Espera unos minutos o escribe el lote.',
      );
    }
    recientes.push(ahora);
    this.usos.set(usuarioId, recientes);
  }
}
