import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Error de negocio con un `codigo` estable, tal como lo documenta docs/openapi.yaml.
 * Nest lo serializa como { statusCode, codigo, mensaje, detalles? }.
 */
export class ApiError extends HttpException {
  constructor(
    public readonly statusCode: HttpStatus,
    public readonly codigo: string,
    mensaje: string,
    public readonly detalles?: string[],
  ) {
    super(
      {
        statusCode,
        codigo,
        mensaje,
        ...(detalles?.length ? { detalles } : {}),
      },
      statusCode,
    );
  }
}
