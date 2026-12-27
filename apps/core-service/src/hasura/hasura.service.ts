import {
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error';

interface HasuraResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** Ninguna consulta espera para siempre: sin esto una base colgada deja la petición abierta. */
const ESPERA_BASE_MS = 20_000;

export interface HasuraRequestOptions {
  timeoutMs?: number;
}

/**
 * Lo que ve la persona es un mensaje claro; el detalle técnico queda solo en `message`
 * (para el registro y para reconocer choques, p. ej. «duplicate key»), no en la respuesta.
 */
function errorDeBase(detalle: string) {
  const error = /lote_cantidad_check/.test(detalle)
    ? new ApiError(
        HttpStatus.CONFLICT,
        'SALDO_CAMBIO',
        'Las existencias cambiaron mientras guardabas. Actualiza e intenta de nuevo.',
      )
    : new InternalServerErrorException(
        'No se pudo completar la operación. Intenta de nuevo.',
      );
  error.message = `Error de base de datos: ${detalle}`;
  return error;
}

/**
 * Único punto de acceso a Hasura. El HASURA_ADMIN_SECRET vive solo aquí (backend);
 * el frontend nunca habla con Hasura directamente.
 */
@Injectable()
export class HasuraService {
  private readonly logger = new Logger(HasuraService.name);

  constructor(private readonly config: ConfigService) {}

  async query<T>(
    query: string,
    variables: Record<string, unknown> = {},
    options?: HasuraRequestOptions,
  ): Promise<T> {
    const url = this.config.getOrThrow<string>('HASURA_GRAPHQL_URL');
    const secret = this.config.getOrThrow<string>('HASURA_ADMIN_SECRET');

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hasura-admin-secret': secret,
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(options?.timeoutMs ?? ESPERA_BASE_MS),
      });
    } catch (e) {
      this.logger.error(`No se pudo conectar con Hasura: ${String(e)}`);
      throw new InternalServerErrorException(
        'No se pudo conectar con la base de datos (Hasura).',
      );
    }

    let body: HasuraResponse<T>;
    try {
      body = (await res.json()) as HasuraResponse<T>;
    } catch {
      throw new InternalServerErrorException(
        `Hasura respondió ${res.status} sin JSON válido.`,
      );
    }

    if (body.errors?.length) {
      const mensaje = body.errors.map((e) => e.message).join('; ');
      this.logger.warn(`Hasura: ${mensaje}`);
      throw errorDeBase(mensaje);
    }
    if (!res.ok) {
      throw new InternalServerErrorException(`Hasura respondió ${res.status}.`);
    }
    return body.data as T;
  }

  /** Alias semántico para mutaciones; la API de Hasura es la misma. */
  mutate<T>(
    mutation: string,
    variables: Record<string, unknown> = {},
    options?: HasuraRequestOptions,
  ): Promise<T> {
    return this.query<T>(mutation, variables, options);
  }
}
