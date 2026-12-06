const { z } = require('zod');

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    email: z.string().trim().email('Valid email is required').optional(),
    password: z.string().min(1, 'Password is required'),
    client: z.enum(['web', 'app']).default('web'),
  })
  .strict()
  .refine((data) => Boolean(data.identifier || data.email), {
    message: 'Identifier or email is required',
    path: ['identifier'],
  });

const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email('Valid email is required'),
  })
  .strict();

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, 'Reset token is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  })
  .strict();

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
  })
  .strict();

module.exports = {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
