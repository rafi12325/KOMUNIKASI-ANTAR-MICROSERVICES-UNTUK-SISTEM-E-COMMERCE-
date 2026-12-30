import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { UserClientService } from './user-client/user-client.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: UserClientService,
          useValue: { ping: vi.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('should report user service as up when ping succeeds', async () => {
      const result = await appController.health();
      expect(result.status).toBe('ok');
      expect(result.dependencies.userService).toBe('up');
    });
  });
});
