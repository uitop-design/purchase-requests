import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CurrentUserGuard } from './common/current-user';
import { DirectoryModule } from './directory/directory.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, DirectoryModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: CurrentUserGuard }],
})
export class AppModule {}
