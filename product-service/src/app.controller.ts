import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { UserClientService } from './user-client/user-client.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly userClientService: UserClientService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async health() {
    const userServiceAvailable = await this.userClientService.ping();
    return {
      status: userServiceAvailable ? 'ok' : 'degraded',
      service: 'product-service',
      dependencies: {
        userService: userServiceAvailable ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
