import { Controller, Get } from '@nestjs/common';
import type { UserRole } from '@purchase-requests/shared';
import { currentQuarter, todayIso } from '../common/clock';
import { Public } from '../common/current-user';
import { PrismaService } from '../prisma/prisma.service';

export interface Directory {
  today: string;
  quarter: string;
  users: {
    id: string;
    name: string;
    title: string;
    role: UserRole;
    department: { id: string; name: string };
  }[];
  departments: { id: string; name: string; managerId: string | null }[];
}

@Public()
@Controller('directory')
export class DirectoryController {
  constructor(private readonly prisma: PrismaService) {}

  /** Everything the web app needs before a user is picked. */
  @Get()
  async get(): Promise<Directory> {
    const [users, departments] = await Promise.all([
      this.prisma.user.findMany({
        select: {
          id: true,
          name: true,
          title: true,
          role: true,
          department: { select: { id: true, name: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.department.findMany({
        select: { id: true, name: true, managerId: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { today: todayIso(), quarter: currentQuarter(), users, departments };
  }
}
