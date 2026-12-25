import { z } from 'zod';
import { requestTotal } from './money';
import { ORDER_STATUSES } from './orders';
import { QUARTER_PATTERN } from './quarters';
import { REQUEST_STATUSES } from './status';

const id = z.string().min(1).max(40);
const isoDate = z.iso.date();
const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number) => text(max).min(1, 'Required');

export const MAX_REQUEST_TOTAL = 1_000_000_00;

export const requestItemSchema = z.object({
  description: requiredText(160),
  unit: requiredText(20),
  quantity: z.number().int().min(1).max(100_000),
  unitPrice: z.number().int().min(1).max(MAX_REQUEST_TOTAL),
});
export type RequestItemInput = z.infer<typeof requestItemSchema>;

export const saveRequestSchema = z
  .object({
    title: requiredText(120),
    justification: requiredText(2000),
    supplierId: id,
    neededBy: isoDate,
    items: z.array(requestItemSchema).min(1, 'Add at least one item').max(50),
  })
  .refine((request) => requestTotal(request.items) <= MAX_REQUEST_TOTAL, {
    path: ['items'],
    message: 'The request total is too large',
  });
export type SaveRequestInput = z.infer<typeof saveRequestSchema>;

export const decisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'RETURN']),
    comment: text(1000).default(''),
  })
  .refine((input) => input.decision === 'APPROVE' || input.comment.length > 0, {
    path: ['comment'],
    message: 'Explain why the request is rejected or returned',
  });
export type DecisionInput = z.infer<typeof decisionSchema>;

export const commentSchema = z.object({ comment: requiredText(1000) });
export type CommentInput = z.infer<typeof commentSchema>;

export const createOrderSchema = z.object({ expectedDate: isoDate });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const receiptSchema = z.object({
  note: text(500).default(''),
  lines: z
    .array(z.object({ itemId: id, quantity: z.number().int().min(1) }))
    .min(1, 'Enter a quantity for at least one item')
    .refine((lines) => new Set(lines.map((line) => line.itemId)).size === lines.length, {
      message: 'Each item can appear once per receipt',
    }),
});
export type ReceiptInput = z.infer<typeof receiptSchema>;

export const closeOrderSchema = z.object({ reason: requiredText(500) });
export type CloseOrderInput = z.infer<typeof closeOrderSchema>;

export const saveSupplierSchema = z.object({
  name: requiredText(120),
  category: requiredText(60),
  contactName: text(120),
  email: z.email().or(z.literal('')),
  paymentDays: z.number().int().min(0).max(180),
  active: z.boolean(),
});
export type SaveSupplierInput = z.infer<typeof saveSupplierSchema>;

export const quarterSchema = z.string().regex(QUARTER_PATTERN, 'Use the form 2026-Q4');
export const saveLimitSchema = z.object({
  quarter: quarterSchema,
  amount: z.number().int().min(0).max(1_000_000_000),
});
export type SaveLimitInput = z.infer<typeof saveLimitSchema>;

export const requestFiltersSchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  departmentId: id.optional(),
  supplierId: id.optional(),
  mine: z.stringbool().default(false),
  q: text(100).default(''),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
});
export type RequestFilters = z.infer<typeof requestFiltersSchema>;

export const orderFiltersSchema = z.object({ status: z.enum(ORDER_STATUSES).optional() });
export type OrderFilters = z.infer<typeof orderFiltersSchema>;

export const quarterQuerySchema = z.object({ quarter: quarterSchema.optional() });
export type QuarterQuery = z.infer<typeof quarterQuerySchema>;
