import { IsInt, IsPositive, Min } from 'class-validator';

export class CreateOrderDto {
  @IsInt()
  @IsPositive()
  readonly productId: number;

  @IsInt()
  @IsPositive()
  @Min(1)
  readonly quantity: number;
}
