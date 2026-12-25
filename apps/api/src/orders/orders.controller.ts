import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  type CloseOrderInput,
  type CreateOrderInput,
  closeOrderSchema,
  createOrderSchema,
  type OrderFilters,
  orderFiltersSchema,
  type ReceiptInput,
  receiptSchema,
} from '@purchase-requests/shared';
import { type Actor, CurrentUser } from '../common/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { type OrderDetail, type OrderSummary, OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  list(
    @Query(new ZodValidationPipe(orderFiltersSchema)) filters: OrderFilters,
  ): Promise<OrderSummary[]> {
    return this.orders.list(filters);
  }

  @Get('orders/:id')
  get(@Param('id') id: string, @CurrentUser() actor: Actor): Promise<OrderDetail> {
    return this.orders.get(id, actor);
  }

  @Post('requests/:id/order')
  create(
    @Param('id') requestId: string,
    @Body(new ZodValidationPipe(createOrderSchema)) body: CreateOrderInput,
    @CurrentUser() actor: Actor,
  ): Promise<OrderDetail> {
    return this.orders.create(requestId, body, actor);
  }

  @Post('orders/:id/receipts')
  receive(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(receiptSchema)) body: ReceiptInput,
    @CurrentUser() actor: Actor,
  ): Promise<OrderDetail> {
    return this.orders.receive(id, body, actor);
  }

  @Post('orders/:id/close')
  @HttpCode(200)
  close(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(closeOrderSchema)) body: CloseOrderInput,
    @CurrentUser() actor: Actor,
  ): Promise<OrderDetail> {
    return this.orders.close(id, body, actor);
  }
}
