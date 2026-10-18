import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HasuraModule } from './hasura/hasura.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), HasuraModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
