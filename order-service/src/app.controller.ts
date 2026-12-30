import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { ProductClientService } from './product-client/product-client.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly productClientService: ProductClientService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async health() {
    const productServiceAvailable = await this.productClientService.ping();
    return {
      status: productServiceAvailable ? 'ok' : 'degraded',
      service: 'order-service',
      dependencies: {
        productService: productServiceAvailable ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
