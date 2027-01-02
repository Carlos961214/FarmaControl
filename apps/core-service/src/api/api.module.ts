import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module';
import { AdminController } from './admin.controller';
import { CatalogController } from './catalog.controller';
import { ConteosController } from './conteos.controller';
import { CuarentenaController } from './cuarentena.controller';
import { EntradasController } from './entradas.controller';
import { EstantesController } from './estantes.controller';
import { InicioController } from './inicio.controller';
import { InventoryController } from './inventory.controller';
import { RegulatorioController } from './regulatorio.controller';
import { SyncController } from './sync.controller';
import { VentasController } from './ventas.controller';

@Module({
  imports: [DomainModule],
  controllers: [
    CatalogController,
    InventoryController,
    EntradasController,
    EstantesController,
    VentasController,
    ConteosController,
    CuarentenaController,
    InicioController,
    AdminController,
    RegulatorioController,
    SyncController,
  ],
})
export class ApiModule {}
