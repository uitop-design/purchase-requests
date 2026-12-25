import { Controller, Get } from '@nestjs/common';
import { type Overview, OverviewService } from './overview.service';

@Controller('overview')
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  @Get()
  get(): Promise<Overview> {
    return this.overview.get();
  }
}
