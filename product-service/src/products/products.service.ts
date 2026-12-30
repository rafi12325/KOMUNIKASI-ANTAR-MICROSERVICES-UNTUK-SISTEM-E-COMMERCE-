import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductResponseDto } from './dto/product-response.dto.js';
import { UserClientService, UserData } from '../user-client/user-client.service.js';
import { plainToInstance } from 'class-transformer';

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  createdBy: number;
  createdAt: Date;
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  private products: Product[] = [
    {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      description: 'Laptop gaming',
      createdBy: 1,
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  constructor(private readonly userClientService: UserClientService) {}

  private async resolveUser(createdBy: number): Promise<UserData | null> {
    try {
      return await this.userClientService.findUserById(createdBy);
    } catch (error) {
      this.logger.warn(
        `Gagal mengambil detail user ${createdBy}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private toResponse(product: Product, user: UserData | null): ProductResponseDto {
    return plainToInstance(
      ProductResponseDto,
      { ...product, user },
      { excludeExtraneousValues: true },
    );
  }

  async findAll(): Promise<ProductResponseDto[]> {
    return Promise.all(
      this.products.map(async product =>
        this.toResponse(product, await this.resolveUser(product.createdBy)),
      ),
    );
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    return this.toResponse(product, await this.resolveUser(product.createdBy));
  }

  async create(createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    this.logger.log(
      `Memvalidasi user ID ${createProductDto.createdBy} sebelum membuat produk`,
    );
    const user = await this.userClientService.findUserById(
      createProductDto.createdBy,
    );

    if (!user) {
      throw new BadRequestException(
        `User dengan ID ${createProductDto.createdBy} tidak ditemukan`,
      );
    }

    const product: Product = {
      id: this.nextId++,
      ...createProductDto,
      createdAt: new Date(),
    };

    this.products.push(product);
    this.logger.log(`Produk dengan ID ${product.id} berhasil dibuat`);
    return this.toResponse(product, user);
  }

  async update(id: number, updateProductDto: UpdateProductDto): Promise<ProductResponseDto> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }

    if (
      updateProductDto.stock !== undefined &&
      updateProductDto.stock < 0
    ) {
      throw new BadRequestException('Stok produk tidak boleh kurang dari 0');
    }

    this.products[index] = { ...this.products[index], ...updateProductDto };
    this.logger.log(`Produk dengan ID ${id} berhasil diperbarui`);

    return this.toResponse(
      this.products[index],
      await this.resolveUser(this.products[index].createdBy),
    );
  }

  async remove(id: number): Promise<void> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    this.products.splice(index, 1);
  }
}
