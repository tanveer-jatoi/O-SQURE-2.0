const { z } = require('zod');
const { PERMISSION_SECTIONS, USER_STATUSES } = require('../config/constants');

const permissionEnum = z.enum(PERMISSION_SECTIONS);

const createUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    phone: z.string().trim().min(7).max(20).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    role: z.enum(['admin', 'teacher']),
    permissions: z.array(permissionEnum).optional(),
  })
  .strict();

const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
    role: z.enum(['admin', 'teacher']).optional(),
    status: z.enum(USER_STATUSES).optional(),
    permissions: z.array(z.union([z.literal('*'), permissionEnum])).optional(),
  })
  .strict();

const adminResetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  })
  .strict();

const listUsersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().optional(),
    role: z.enum(['admin', 'teacher', 'student']).optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .strict();

module.exports = {
  createUserSchema,
  updateUserSchema,
  adminResetPasswordSchema,
  listUsersQuerySchema,
};
