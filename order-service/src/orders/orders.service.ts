import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ProductClientService } from '../product-client/product-client.service.js';

export interface Order {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  stockAfter: number;
  createdAt: Date;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private orders: Order[] = [];
  private nextId = 1;

  constructor(private readonly productClientService: ProductClientService) {}

  async findAll(): Promise<Order[]> {
    return this.orders;
  }

  async findOne(id: number): Promise<Order> {
    const order = this.orders.find(o => o.id === id);
    if (!order) {
      throw new NotFoundException(`Order dengan ID ${id} tidak ditemukan`);
    }
    return order;
  }

  async create(createOrderDto: CreateOrderDto): Promise<Order> {
    const { productId, quantity } = createOrderDto;

    this.logger.log(`Memvalidasi produk ID ${productId} untuk order`);
    const product = await this.productClientService.getProductById(productId);

    if (!product) {
      throw new NotFoundException(
        `Produk dengan ID ${productId} tidak ditemukan`,
      );
    }

    if (product.stock < quantity) {
      throw new BadRequestException(
        `Stok produk "${product.name}" tidak mencukupi (tersedia ${product.stock}, diminta ${quantity})`,
      );
    }

    const newStock = product.stock - quantity;
    this.logger.log(
      `Mengurangi stok produk ID ${productId} dari ${product.stock} menjadi ${newStock}`,
    );
    const updatedProduct = await this.productClientService.updateStock(
      productId,
      newStock,
    );

    if (!updatedProduct) {
      throw new NotFoundException(
        `Produk dengan ID ${productId} tidak ditemukan`,
      );
    }

    const order: Order = {
      id: this.nextId++,
      productId,
      productName: updatedProduct.name,
      quantity,
      unitPrice: updatedProduct.price,
      totalPrice: updatedProduct.price * quantity,
      stockAfter: updatedProduct.stock,
      createdAt: new Date(),
    };

    this.orders.push(order);
    this.logger.log(`Order dengan ID ${order.id} berhasil dibuat`);
    return order;
  }
}
