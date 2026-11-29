import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { HasuraService } from '../hasura/hasura.service';

const MAX_ANALISIS = 20;
const VENTANA_SEGUNDOS = 15 * 60;

@Injectable()
export class OcrRateLimitService {
  constructor(private readonly hasura: HasuraService) {}

  async consumir(usuarioId: string, timeoutMs?: number): Promise<void> {
    const mutation = `mutation ConsumirLimiteOcr($usuarioId: uuid!, $limite: Int!, $ventanaSegundos: Int!) {
      consume_ocr_request(args: {
        p_user_id: $usuarioId,
        p_limit: $limite,
        p_window_seconds: $ventanaSegundos
      }) { allowed }
    }`;
    const variables = {
      usuarioId,
      limite: MAX_ANALISIS,
      ventanaSegundos: VENTANA_SEGUNDOS,
    };
    const options = timeoutMs === undefined ? undefined : { timeoutMs };
    const response = await this.hasura.mutate<{
      consume_ocr_request: { allowed: boolean }[];
    }>(mutation, variables, options);
    const permitido = response.consume_ocr_request?.[0]?.allowed;
    if (typeof permitido !== 'boolean') {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'LIMITE_ANALISIS_NO_DISPONIBLE',
        'No se pudo validar el límite de análisis. Intenta de nuevo más tarde.',
      );
    }
    if (!permitido) {
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'LIMITE_ANALISIS',
        'Alcanzaste el límite de 20 análisis cada 15 minutos.',
      );
    }
  }
}
