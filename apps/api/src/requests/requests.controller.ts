import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  type CommentInput,
  commentSchema,
  type RequestFilters,
  requestFiltersSchema,
  type SaveRequestInput,
  saveRequestSchema,
} from '@purchase-requests/shared';
import { type Actor, CurrentUser } from '../common/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { type RequestPage, RequestsService } from './requests.service';
import type { RequestDetail } from './requests.views';

@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(requestFiltersSchema)) filters: RequestFilters,
    @CurrentUser() actor: Actor,
  ): Promise<RequestPage> {
    return this.requests.list(filters, actor);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() actor: Actor): Promise<RequestDetail> {
    return this.requests.get(id, actor);
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(saveRequestSchema)) body: SaveRequestInput,
    @CurrentUser() actor: Actor,
  ): Promise<RequestDetail> {
    return this.requests.create(body, actor);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(saveRequestSchema)) body: SaveRequestInput,
    @CurrentUser() actor: Actor,
  ): Promise<RequestDetail> {
    return this.requests.update(id, body, actor);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string, @CurrentUser() actor: Actor): Promise<void> {
    return this.requests.remove(id, actor);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@Param('id') id: string, @CurrentUser() actor: Actor): Promise<RequestDetail> {
    return this.requests.submit(id, actor);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id') id: string, @CurrentUser() actor: Actor): Promise<RequestDetail> {
    return this.requests.cancel(id, actor);
  }

  @Post(':id/comments')
  comment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(commentSchema)) body: CommentInput,
    @CurrentUser() actor: Actor,
  ): Promise<RequestDetail> {
    return this.requests.comment(id, body.comment, actor);
  }
}
