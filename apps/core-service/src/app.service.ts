import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  health() {
    return {
      status: 'ok',
      service: 'farmacontrol-core',
      time: new Date().toISOString(),
    };
  }
}
