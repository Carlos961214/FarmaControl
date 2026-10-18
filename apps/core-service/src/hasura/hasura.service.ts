import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Único punto de acceso a Hasura. El HASURA_ADMIN_SECRET vive solo aquí (backend);
 * el frontend nunca habla con Hasura directamente.
 */
@Injectable()
export class HasuraService {
  constructor(private readonly config: ConfigService) {}

  async query<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(this.config.getOrThrow<string>('HASURA_GRAPHQL_URL'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hasura-admin-secret': this.config.getOrThrow<string>('HASURA_ADMIN_SECRET'),
      },
      body: JSON.stringify({ query, variables }),
    });
    const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (body.errors?.length) {
      throw new InternalServerErrorException(body.errors.map((e) => e.message).join('; '));
    }
    return body.data as T;
  }
}
