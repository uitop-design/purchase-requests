import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { type SaveSupplierInput, saveSupplierSchema } from '@purchase-requests/shared';
import { type Actor, CurrentUser } from '../common/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { type SupplierItem, SuppliersService } from './suppliers.service';

@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list(): Promise<SupplierItem[]> {
    return this.suppliers.list();
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(saveSupplierSchema)) body: SaveSupplierInput,
    @CurrentUser() actor: Actor,
  ): Promise<{ id: string }> {
    return this.suppliers.create(body, actor);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(saveSupplierSchema)) body: SaveSupplierInput,
    @CurrentUser() actor: Actor,
  ): Promise<{ id: string }> {
    return this.suppliers.update(id, body, actor);
  }
}
