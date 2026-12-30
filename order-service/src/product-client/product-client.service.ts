import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface ProductData {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  createdBy: number;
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
export class ProductClientService {
  private readonly logger = new Logger(ProductClientService.name);
  private readonly productServiceUrl = 'http://localhost:3002';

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
        'Gagal berkomunikasi dengan Product Service',
        HttpStatus.BAD_GATEWAY,
      );
    }

    if (
      error.code === 'ECONNREFUSED' ||
      error.code === 'ENOTFOUND' ||
      error.code === 'EAI_AGAIN'
    ) {
      this.logger.error(`Product Service tidak dapat dihubungi (${url})`);
      return new HttpException(
        'Product Service sedang tidak tersedia',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      this.logger.error(`Request ke Product Service timeout (${url})`);
      return new HttpException(
        'Product Service timeout',
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }

    this.logger.error(
      `Error saat memanggil Product Service (${url}): ${error.message}`,
    );
    return new HttpException(
      'Gagal berkomunikasi dengan Product Service',
      HttpStatus.BAD_GATEWAY,
    );
  }

  private async request<T>(
    url: string,
    action: () => Promise<{ status: number; data: T | ApiEnvelope<T> }>,
  ): Promise<T | null> {
    let lastError: AxiosError | undefined;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      const startedAt = Date.now();
      try {
        this.logger.log(
          `Memanggil Product Service ${url} (percobaan ${attempt}/${MAX_RETRIES})`,
        );

        const response = await action();
        this.logger.log(
          `Product Service merespons ${url} dengan status ${response.status} dalam ${Date.now() - startedAt}ms`,
        );

        return this.unwrap(response.data);
      } catch (error) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;

        this.logger.error(
          `Panggilan ${url} gagal dalam ${Date.now() - startedAt}ms: ${status ?? axiosError.code ?? axiosError.message}`,
        );

        if (status === 404) {
          this.logger.warn(`Resource tidak ditemukan pada Product Service (${url})`);
          return null;
        }

        lastError = axiosError;

        if (!this.isRetryable(axiosError) || attempt === MAX_RETRIES) {
          break;
        }

        await this.delay(RETRY_DELAY_MS);
      }
    }

    throw this.mapError(lastError, url);
  }

  async getProductById(productId: number): Promise<ProductData | null> {
    return this.request<ProductData>(
      `${this.productServiceUrl}/products/${productId}`,
      () => firstValueFrom(this.httpService.get<ProductData | ApiEnvelope<ProductData>>(`/products/${productId}`)),
    );
  }

  async updateStock(productId: number, stock: number): Promise<ProductData | null> {
    return this.request<ProductData>(
      `${this.productServiceUrl}/products/${productId}`,
      () =>
        firstValueFrom(
          this.httpService.put<ProductData | ApiEnvelope<ProductData>>(
            `/products/${productId}`,
            { stock },
          ),
        ),
    );
  }

  async ping(): Promise<boolean> {
    const url = `${this.productServiceUrl}/products`;
    const startedAt = Date.now();

    try {
      const response = await firstValueFrom(
        this.httpService.get('/products', { timeout: 3000 }),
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
