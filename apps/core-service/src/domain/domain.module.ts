import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { CatalogService } from './catalog.service';
import { CuarentenaService } from './cuarentena.service';
import { DatosService } from './datos.service';
import { EntradasService } from './entradas.service';
import { InicioService } from './inicio.service';
import { InventoryService } from './inventory.service';
import { VentasService } from './ventas.service';

@Module({
  providers: [
    DatosService,
    CatalogService,
    InventoryService,
    EntradasService,
    VentasService,
    CuarentenaService,
    InicioService,
    AdminService,
  ],
  exports: [
    DatosService,
    CatalogService,
    InventoryService,
    EntradasService,
    VentasService,
    CuarentenaService,
    InicioService,
    AdminService,
  ],
})
export class DomainModule {}
