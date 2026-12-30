import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service.js';
import { ProductClientService } from '../product-client/product-client.service.js';

describe('OrdersService', () => {
  let service: OrdersService;
  const productClient = {
    getProductById: vi.fn(),
    updateStock: vi.fn(),
  };

  beforeEach(async () => {
    productClient.getProductById.mockReset();
    productClient.updateStock.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: ProductClientService, useValue: productClient },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  it('should create order and reduce stock', async () => {
    productClient.getProductById.mockResolvedValue({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 100,
      stock: 10,
      createdBy: 1,
    });
    productClient.updateStock.mockResolvedValue({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 100,
      stock: 8,
      createdBy: 1,
    });

    const order = await service.create({ productId: 1, quantity: 2 });

    expect(productClient.updateStock).toHaveBeenCalledWith(1, 8);
    expect(order).toMatchObject({ productId: 1, quantity: 2, totalPrice: 200, stockAfter: 8 });
  });

  it('should throw NotFoundException when product does not exist', async () => {
    productClient.getProductById.mockResolvedValue(null);

    await expect(service.create({ productId: 999, quantity: 1 })).rejects.toThrow(
      'tidak ditemukan',
    );
  });

  it('should throw BadRequestException when stock is insufficient', async () => {
    productClient.getProductById.mockResolvedValue({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 100,
      stock: 1,
      createdBy: 1,
    });

    await expect(service.create({ productId: 1, quantity: 5 })).rejects.toThrow(
      'tidak mencukupi',
    );
    expect(productClient.updateStock).not.toHaveBeenCalled();
  });
});
