import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  const permitidos = (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',');
  // Vistas previas de Vercel del proyecto web (una dirección distinta por cada despliegue)
  const vistaPrevia = /^https:\/\/farmacontrol-[a-z0-9]+-carlos961214s-projects\.vercel\.app$/;
  app.enableCors({
    origin: (origen: string | undefined, devolver: (e: Error | null, permitir?: boolean) => void) => devolver(null, !origen || permitidos.includes(origen) || vistaPrevia.test(origen)),
  });
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
