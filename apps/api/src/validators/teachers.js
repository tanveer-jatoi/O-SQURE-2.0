const { z } = require('zod');
const { PERMISSION_SECTIONS, TEACHER_STATUSES } = require('../config/constants');

const createTeacherSchema = z
  .object({
    employeeId: z.string().trim().min(1).optional(),
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    phone: z.string().trim().min(7, 'Phone is required').max(20),
    password: z.string().min(8, 'Password must be at least 8 characters').optional(),
    cnic: z.string().trim().min(13).max(15).optional(),
    joiningDate: z.string().trim().optional(),
    monthlySalary: z.number().int().min(0, 'Monthly salary must be a whole PKR integer'),
    permissions: z.array(z.enum(PERMISSION_SECTIONS)).optional(),
    status: z.enum(TEACHER_STATUSES).default('active'),
  })
  .strict();

const updateTeacherSchema = z
  .object({
    fullName: z.string().trim().min(2).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
    cnic: z.string().trim().min(13).max(15).optional(),
    joiningDate: z.string().trim().optional(),
    monthlySalary: z.number().int().min(0).optional(),
    status: z.enum(TEACHER_STATUSES).optional(),
  })
  .strict();

const listTeachersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().optional(),
    status: z.enum(TEACHER_STATUSES).optional(),
  })
  .strict();

module.exports = {
  createTeacherSchema,
  updateTeacherSchema,
  listTeachersQuerySchema,
};
