import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { BoxVisionService } from './box-vision.service';
import { CatalogService } from './catalog.service';
import { GeminiOcrService } from './gemini-ocr.service';
import { OcrRateLimitService } from './ocr-rate-limit.service';
import { ConteosService } from './conteos.service';
import { CuarentenaService } from './cuarentena.service';
import { SedesService } from './sedes.service';
import { DatosService } from './datos.service';
import { EntradasService } from './entradas.service';
import { InicioService } from './inicio.service';
import { InventoryService } from './inventory.service';
import { LoteVisionService } from './lote-vision.service';
import { RegulatorioService } from './regulatorio.service';
import { VentasService } from './ventas.service';

@Module({
  providers: [
    DatosService,
    CatalogService,
    BoxVisionService,
    GeminiOcrService,
    OcrRateLimitService,
    InventoryService,
    LoteVisionService,
    RegulatorioService,
    EntradasService,
    VentasService,
    ConteosService,
    CuarentenaService,
    InicioService,
    AdminService,
    SedesService,
  ],
  exports: [
    DatosService,
    CatalogService,
    BoxVisionService,
    GeminiOcrService,
    OcrRateLimitService,
    InventoryService,
    LoteVisionService,
    RegulatorioService,
    EntradasService,
    VentasService,
    ConteosService,
    CuarentenaService,
    InicioService,
    AdminService,
    SedesService,
  ],
})
export class DomainModule {}
