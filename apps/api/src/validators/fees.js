const { z } = require('zod');
const { VOUCHER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES } = require('../config/constants');

const listVouchersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
    status: z.enum(VOUCHER_STATUSES).optional(),
    batchId: z.string().trim().optional(),
    overdue: z.enum(['true', 'false']).optional(),
    q: z.string().trim().optional(),
  })
  .strict();

const generateVouchersSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
  })
  .strict();

const recordPaymentSchema = z
  .object({
    voucherId: z.string().trim().min(1, 'voucherId is required'),
    amount: z.number().int().min(1, 'Amount must be at least 1 PKR'),
    method: z.enum(PAYMENT_METHODS),
    transactionId: z.string().trim().max(100).optional(),
  })
  .strict();

const listPaymentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(PAYMENT_STATUSES).optional(),
  })
  .strict();

const rejectPaymentSchema = z
  .object({
    rejectReason: z.string().trim().min(3, 'Rejection reason is required (min 3 characters)'),
  })
  .strict();

module.exports = {
  listVouchersQuerySchema,
  generateVouchersSchema,
  recordPaymentSchema,
  listPaymentsQuerySchema,
  rejectPaymentSchema,
};
