import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error';
import { CatalogService } from './catalog.service';
import { GeminiOcrService } from './gemini-ocr.service';
import {
  codigoValido,
  interpretarProducto,
  type EvidenciaProducto,
} from './pharma-product-parser';
import { OcrRateLimitService } from './ocr-rate-limit.service';

export const MAX_FOTO_BYTES = 2 * 1024 * 1024;
// 4 MiB mantiene el multipart por debajo de 4,5 MB (límite de petición de Vercel)
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
export const MAX_FOTOS = 4;
const OCR_DB_TIMEOUT_DEFAULT_MS = 10_000;
const OCR_DB_TIMEOUT_MIN_MS = 1_000;
const OCR_DB_TIMEOUT_MAX_MS = 30_000;
const ERROR_FORMATO =
  'Formato no compatible. Toma la foto con la cámara de la app (JPEG) o elige una foto JPEG o PNG.';

export interface FotoSubida {
  buffer: Buffer;
}

type TipoImagen = 'image/jpeg' | 'image/png';

export interface PrincipioExtraido {
  nombre: string | null;
  concentracion: number | null;
  unidad: 'mg' | 'g' | 'mcg' | 'ml' | 'mg/5 ml' | 'UI' | '%' | null;
}

export interface DatosExtraidos {
  nombre_comercial: string | null;
  forma_farmaceutica: string | null;
  presentacion: string | null;
  contenido: number | null;
  contenido_unidad: 'und' | 'ml' | 'g' | null;
  principios_activos: PrincipioExtraido[];
  laboratorio: string | null;
  registro_invima: string | null;
  ean: string | null;
}

export interface CatalogoItem {
  id: string;
  nombre: string;
}

export interface RelacionCatalogo {
  coincidencias: CatalogoItem[];
  sugerencia: string | null;
}

export interface DatosAnalizados extends DatosExtraidos {
  relaciones_catalogo: {
    forma_farmaceutica: RelacionCatalogo;
    presentacion: RelacionCatalogo;
    principios_activos: RelacionCatalogo[];
  };
  evidencia_campos: EvidenciaProducto;
  ocr: {
    proveedor: 'gemini';
    fotos: {
      texto: string;
      anotacion?: unknown;
    }[];
  };
}

function tipoImagen(buffer: Buffer): TipoImagen | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    buffer.length >= png.length &&
    png.every((byte, index) => buffer[index] === byte)
  ) {
    return 'image/png';
  }
  return null;
}

@Injectable()
export class BoxVisionService {
  constructor(
    private readonly config: ConfigService,
    private readonly catalog: CatalogService,
    private readonly gemini: GeminiOcrService,
    private readonly rateLimit: OcrRateLimitService,
  ) {}

  async analizar(
    usuarioId: string,
    fotos: FotoSubida[],
    codigoBarras?: string,
  ): Promise<DatosAnalizados> {
    this.validarFotos(fotos);
    if (codigoBarras !== undefined && !codigoValido(codigoBarras)) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        'EAN_INVALIDO',
        'El código de barras debe tener entre 8 y 14 dígitos y un dígito de control válido.',
      );
    }

    if (!this.config.get<string>('GEMINI_API_KEY')?.trim()) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'GEMINI_NO_CONFIGURADA',
        'El análisis de fotos no está configurado. Puedes llenar el formulario manualmente.',
      );
    }

    const timeoutDbMs = this.obtenerTimeoutDbMs();
    const inicio = Date.now();
    await this.rateLimit.consumir(usuarioId, timeoutDbMs);
    const trasCupo = Date.now();
    // El catálogo se carga mientras Gemini lee la caja: son independientes
    let finCatalogo = trasCupo;
    let finGemini = trasCupo;
    const [catalogos, resultado] = await Promise.all([
      this.catalog.catalogosParaAsistencia(timeoutDbMs).finally(() => {
        finCatalogo = Date.now();
      }),
      this.gemini.reconocer(fotos).finally(() => {
        finGemini = Date.now();
      }),
    ]);
    const interpretacion = interpretarProducto(
      resultado.transcripcion,
      resultado.datos,
      catalogos,
      codigoBarras,
    );
    if (!resultado.transcripcion.trim() && !codigoBarras) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'FOTO_ILEGIBLE',
        'No se pudo leer texto en la foto. Toma otra foto o llena el formulario manualmente.',
      );
    }

    // Solo tiempos y conteos: nunca contenido de las fotos ni de la respuesta
    console.info(
      'OcrTiempos',
      JSON.stringify({
        fotos: fotos.length,
        bytes: fotos.reduce((total, foto) => total + foto.buffer.length, 0),
        cupo_ms: trasCupo - inicio,
        catalogo_ms: finCatalogo - trasCupo,
        gemini_ms: finGemini - trasCupo,
        total_ms: Date.now() - inicio,
      }),
    );

    return {
      ...interpretacion.datos,
      relaciones_catalogo: interpretacion.relaciones_catalogo,
      evidencia_campos: interpretacion.evidencia,
      ocr: {
        proveedor: 'gemini',
        fotos: [{ texto: resultado.transcripcion, anotacion: null }],
      },
    };
  }

  private validarFotos(fotos: FotoSubida[]): void {
    if (!Array.isArray(fotos) || fotos.length < 1 || fotos.length > MAX_FOTOS) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        'FOTOS_INVALIDAS',
        'Envía entre una y cuatro fotos de la caja.',
      );
    }
    let total = 0;
    for (const foto of fotos) {
      if (!Buffer.isBuffer(foto?.buffer) || foto.buffer.length === 0) {
        throw new ApiError(
          HttpStatus.BAD_REQUEST,
          'FOTO_INVALIDA',
          'No se pudo leer uno de los archivos.',
        );
      }
      if (foto.buffer.length > MAX_FOTO_BYTES) {
        throw new ApiError(
          HttpStatus.PAYLOAD_TOO_LARGE,
          'FOTO_DEMASIADO_GRANDE',
          'Cada foto debe pesar máximo 2 MB.',
        );
      }
      total += foto.buffer.length;
      if (!tipoImagen(foto.buffer)) {
        throw new ApiError(
          HttpStatus.UNSUPPORTED_MEDIA_TYPE,
          'FORMATO_NO_SOPORTADO',
          ERROR_FORMATO,
        );
      }
    }
    if (total > MAX_TOTAL_BYTES) {
      throw new ApiError(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FOTOS_DEMASIADO_GRANDES',
        'El total de las fotos no puede superar 4 MB.',
      );
    }
  }

  private obtenerTimeoutDbMs(): number {
    const configurado = this.config
      .get<string>('OCR_DATABASE_TIMEOUT_MS')
      ?.trim();
    if (!configurado) return OCR_DB_TIMEOUT_DEFAULT_MS;
    const timeoutMs = Number(configurado);
    if (
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < OCR_DB_TIMEOUT_MIN_MS ||
      timeoutMs > OCR_DB_TIMEOUT_MAX_MS
    ) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'OCR_DATABASE_TIMEOUT_INVALIDO',
        `OCR_DATABASE_TIMEOUT_MS debe ser un entero entre ${OCR_DB_TIMEOUT_MIN_MS} y ${OCR_DB_TIMEOUT_MAX_MS}.`,
      );
    }
    return timeoutMs;
  }
}
