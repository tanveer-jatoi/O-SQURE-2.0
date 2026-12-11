const { z } = require('zod');
const { STUDENT_STATUSES, DISCOUNT_TYPES } = require('../config/constants');

const discountSchema = z
  .object({
    type: z.enum(DISCOUNT_TYPES).default('none'),
    value: z.number().int().min(0).default(0),
    reason: z.string().trim().max(200).default(''),
  })
  .strict();

const createStudentSchema = z
  .object({
    rollNo: z.string().trim().min(1).optional(),
    fullName: z.string().trim().min(2, 'Full name is required'),
    parentName: z.string().trim().min(2, 'Parent name is required'),
    parentPhone: z.string().trim().max(20).optional().default(''),
    phone: z.string().trim().min(7, 'Phone is required').max(20),
    email: z.string().trim().email().optional().or(z.literal('')),
    dob: z.string().trim().optional().nullable(),
    gender: z.enum(['male', 'female', 'other']).default('male'),
    address: z.string().trim().max(300).optional(),
    status: z.enum(STUDENT_STATUSES).default('active'),
    discount: discountSchema.optional(),
    courseId: z.string().trim().optional(),
    batchId: z.string().trim().optional(),
    monthlyFee: z.number().int().min(0).optional(),
    registrationFee: z.number().int().min(0).default(0),
    openingBalance: z.number().int().min(0).default(0),
    feeStartMonth: z.string().trim().regex(/^\d{4}-\d{2}$/).optional().or(z.literal('')),
  })
  .strict();

const updateStudentSchema = z
  .object({
    rollNo: z.string().trim().min(1).optional(),
    fullName: z.string().trim().min(2).optional(),
    parentName: z.string().trim().min(2).optional(),
    parentPhone: z.string().trim().max(20).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
    dob: z.string().trim().optional().nullable(),
    gender: z.enum(['male', 'female', 'other']).optional(),
    address: z.string().trim().max(300).optional(),
    status: z.enum(STUDENT_STATUSES).optional(),
    discount: discountSchema.optional(),
    registrationFee: z.number().int().min(0).optional(),
    openingBalance: z.number().int().min(0).optional(),
    feeStartMonth: z.string().trim().regex(/^\d{4}-\d{2}$/).optional().or(z.literal('')),
  })
  .strict();

const listStudentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().optional(),
    status: z.enum(STUDENT_STATUSES).optional(),
    batchId: z.string().trim().optional(),
  })
  .strict();

module.exports = {
  createStudentSchema,
  updateStudentSchema,
  listStudentsQuerySchema,
};
