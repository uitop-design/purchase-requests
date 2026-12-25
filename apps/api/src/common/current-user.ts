import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@purchase-requests/shared';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export interface Actor {
  id: string;
  name: string;
  role: UserRole;
  departmentId: string;
}

type RequestWithActor = Request & { actor?: Actor };

const PUBLIC_ROUTE = 'publicRoute';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

/** There is no login: the web app sends the id of the person picked in the user switcher. */
@Injectable()
export class CurrentUserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) return true;

    const request = context.switchToHttp().getRequest<RequestWithActor>();
    const id = request.header('x-user-id');
    const actor = id
      ? await this.prisma.user.findUnique({
          where: { id },
          select: { id: true, name: true, role: true, departmentId: true },
        })
      : null;
    if (!actor) {
      throw new UnauthorizedException({
        error: 'unknown_user',
        message: 'Send the id of an existing user in the X-User-Id header',
      });
    }
    request.actor = actor;
    return true;
  }
}

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext): Actor => {
  const { actor } = context.switchToHttp().getRequest<RequestWithActor>();
  if (!actor) throw new Error('CurrentUser used on a public route');
  return actor;
});
