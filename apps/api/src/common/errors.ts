import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

export const notFound = (entity: string) =>
  new NotFoundException({ error: 'not_found', message: `${entity} not found` });

export const badRequest = (error: string, message: string) =>
  new BadRequestException({ error, message });

export const forbidden = (message: string) =>
  new ForbiddenException({ error: 'forbidden', message });

export const conflict = (error: string, message: string) =>
  new ConflictException({ error, message });
