import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { UserClientService } from './user-client.service.js';

describe('UserClientService', () => {
  let service: UserClientService;
  const httpService = { get: vi.fn() };

  beforeEach(async () => {
    httpService.get.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserClientService,
        { provide: HttpService, useValue: httpService },
      ],
    }).compile();

    service = module.get<UserClientService>(UserClientService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should unwrap response envelope from User Service', async () => {
    httpService.get.mockReturnValue(
      of({
        status: 200,
        data: {
          statusCode: 200,
          message: 'Success',
          data: { id: 1, name: 'Admin', email: 'admin@example.com', role: 'admin' },
          timestamp: new Date().toISOString(),
        },
      }),
    );

    const user = await service.findUserById(1);
    expect(user).toEqual({
      id: 1,
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
    });
  });

  it('should return null when user is not found (404)', async () => {
    httpService.get.mockReturnValue(
      throwError(() => ({ response: { status: 404 } })),
    );

    await expect(service.findUserById(999)).resolves.toBeNull();
  });

  it('should fallback to cached user when service becomes unavailable', async () => {
    httpService.get.mockReturnValueOnce(
      of({ status: 200, data: { id: 1, name: 'Admin', email: 'a@b.c', role: 'admin' } }),
    );
    await service.findUserById(1);

    httpService.get.mockReturnValue(
      throwError(() => ({ code: 'ECONNREFUSED', message: 'refused' })),
    );

    await expect(service.findUserById(1)).resolves.toMatchObject({ id: 1 });
  });
});
