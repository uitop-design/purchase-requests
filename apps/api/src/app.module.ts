import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CurrentUserGuard } from './common/current-user';
import { DirectoryModule } from './directory/directory.module';
import { HealthController } from './health/health.controller';
import { LimitsModule } from './limits/limits.module';
import { OrdersModule } from './orders/orders.module';
import { OverviewModule } from './overview/overview.module';
import { PrismaModule } from './prisma/prisma.module';
import { RequestsModule } from './requests/requests.module';
import { SuppliersModule } from './suppliers/suppliers.module';

@Module({
  imports: [
    PrismaModule,
    DirectoryModule,
    LimitsModule,
    SuppliersModule,
    RequestsModule,
    OrdersModule,
    OverviewModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: CurrentUserGuard }],
})
export class AppModule {}
