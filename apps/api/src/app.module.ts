import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CurrentUserGuard } from './common/current-user';
import { DirectoryModule } from './directory/directory.module';
import { HealthController } from './health/health.controller';
import { LimitsModule } from './limits/limits.module';
import { PrismaModule } from './prisma/prisma.module';
import { SuppliersModule } from './suppliers/suppliers.module';

@Module({
  imports: [PrismaModule, DirectoryModule, LimitsModule, SuppliersModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: CurrentUserGuard }],
})
export class AppModule {}
