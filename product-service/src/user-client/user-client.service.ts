import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface UserData {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface ApiEnvelope<T> {
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 200;
const RETRYABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

@Injectable()
export class UserClientService {
  private readonly logger = new Logger(UserClientService.name);
  private readonly userServiceUrl = 'http://localhost:3001';
  private readonly userCache = new Map<number, UserData>();

  constructor(private readonly httpService: HttpService) {}

  private unwrap<T>(payload: T | ApiEnvelope<T>): T {
    if (
      payload &&
      typeof payload === 'object' &&
      'statusCode' in payload &&
      'data' in payload
    ) {
      return (payload as ApiEnvelope<T>).data;
    }
    return payload as T;
  }

  private isRetryable(error: AxiosError): boolean {
    if (!error.response) {
      return true;
    }
    return error.code !== undefined && RETRYABLE_CODES.has(error.code);
  }

  private async delay(ms: number): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, ms));
  }

  private mapError(error: AxiosError | undefined, url: string): HttpException {
    if (!error) {
      return new HttpException(
        'Gagal berkomunikasi dengan User Service',
        HttpStatus.BAD_GATEWAY,
      );
    }

    if (
      error.code === 'ECONNREFUSED' ||
      error.code === 'ENOTFOUND' ||
      error.code === 'EAI_AGAIN'
    ) {
      this.logger.error(`User Service tidak dapat dihubungi (${url})`);
      return new HttpException(
        'User Service sedang tidak tersedia',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      this.logger.error(`Request ke User Service timeout (${url})`);
      return new HttpException(
        'User Service timeout',
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }

    this.logger.error(`Error saat memanggil User Service (${url}): ${error.message}`);
    return new HttpException(
      'Gagal berkomunikasi dengan User Service',
      HttpStatus.BAD_GATEWAY,
    );
  }

  async findUserById(userId: number): Promise<UserData | null> {
    const url = `${this.userServiceUrl}/users/${userId}`;
    let lastError: AxiosError | undefined;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      const startedAt = Date.now();
      try {
        this.logger.log(
          `Memanggil User Service GET ${url} (percobaan ${attempt}/${MAX_RETRIES})`,
        );

        const response = await firstValueFrom(
          this.httpService.get<UserData | ApiEnvelope<UserData>>(`/users/${userId}`),
        );

        const user = this.unwrap(response.data);
        this.logger.log(
          `User Service merespons GET ${url} dengan status ${response.status} dalam ${Date.now() - startedAt}ms`,
        );

        this.userCache.set(userId, user);
        return user;
      } catch (error) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;

        this.logger.error(
          `Panggilan GET ${url} gagal dalam ${Date.now() - startedAt}ms: ${status ?? axiosError.code ?? axiosError.message}`,
        );

        if (status === 404) {
          this.logger.warn(`User dengan ID ${userId} tidak ditemukan`);
          return null;
        }

        lastError = axiosError;

        if (!this.isRetryable(axiosError) || attempt === MAX_RETRIES) {
          break;
        }

        await this.delay(RETRY_DELAY_MS);
      }
    }

    const cached = this.userCache.get(userId);
    if (cached) {
      this.logger.warn(
        `User Service tidak tersedia, menggunakan data cache untuk user ID ${userId}`,
      );
      return cached;
    }

    throw this.mapError(lastError, url);
  }

  async validateUserExists(userId: number): Promise<boolean> {
    const user = await this.findUserById(userId);
    return user !== null;
  }

  async ping(): Promise<boolean> {
    const url = `${this.userServiceUrl}/users`;
    const startedAt = Date.now();

    try {
      const response = await firstValueFrom(
        this.httpService.get('/users', { timeout: 3000 }),
      );
      this.logger.log(
        `Health check GET ${url} -> ${response.status} dalam ${Date.now() - startedAt}ms`,
      );
      return true;
    } catch (error) {
      const axiosError = error as AxiosError;
      this.logger.error(
        `Health check GET ${url} gagal: ${axiosError.code ?? axiosError.message}`,
      );
      return false;
    }
  }
}
