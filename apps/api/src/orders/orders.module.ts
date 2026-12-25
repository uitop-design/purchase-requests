import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/requests.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [RequestsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
