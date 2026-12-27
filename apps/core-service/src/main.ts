import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { cabecerasSeguras, opcionesCors } from './common/http';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.disable('x-powered-by');
  // La foto del producto viaja dentro del JSON: el límite por defecto (100 kB) se queda corto
  app.useBodyParser('json', { limit: '1mb' });
  app.use(cabecerasSeguras);
  app.enableCors(opcionesCors(process.env.CORS_ORIGIN));
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
