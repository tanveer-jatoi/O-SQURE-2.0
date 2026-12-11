const { z } = require('zod');
const { BATCH_STATUSES, LATE_FINE_TYPES } = require('../config/constants');

const createCourseSchema = z
  .object({
    name: z.string().trim().min(2, 'Course name is required'),
    category: z.string().trim().default(''),
    durationMonths: z.number().int().min(1).nullable().optional(),
    monthlyFee: z.number().int().min(0, 'monthlyFee must be a whole PKR integer'),
    registrationFee: z.number().int().min(0, 'registrationFee must be a whole PKR integer').default(0),
    schedule: z.string().trim().default(''),
    isActive: z.boolean().default(true),
  })
  .strict();

const updateCourseSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    category: z.string().trim().optional(),
    durationMonths: z.number().int().min(1).nullable().optional(),
    monthlyFee: z.number().int().min(0).optional(),
    registrationFee: z.number().int().min(0).optional(),
    schedule: z.string().trim().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const createBatchSchema = z
  .object({
    name: z.string().trim().min(2, 'Batch name is required'),
    courseId: z.string().trim().min(1, 'courseId is required'),
    teacherId: z.string().trim().optional().nullable(),
    days: z.array(z.string().trim()).default([]),
    startTime: z.string().trim().default(''),
    endTime: z.string().trim().default(''),
    room: z.string().trim().default(''),
    capacity: z.number().int().min(1).default(40),
    startDate: z.string().trim().optional(),
    status: z.enum(BATCH_STATUSES).default('active'),
  })
  .strict();

const updateBatchSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    courseId: z.string().trim().min(1).optional(),
    teacherId: z.string().trim().optional().nullable(),
    days: z.array(z.string().trim()).optional(),
    startTime: z.string().trim().optional(),
    endTime: z.string().trim().optional(),
    room: z.string().trim().optional(),
    capacity: z.number().int().min(1).optional(),
    status: z.enum(BATCH_STATUSES).optional(),
  })
  .strict();

const enrollStudentSchema = z
  .object({
    studentId: z.string().trim().min(1, 'studentId is required'),
    feeAmount: z.number().int().min(0).optional(),
    discount: z.number().int().min(0).default(0),
  })
  .strict();

const updateSettingsSchema = z
  .object({
    dueDay: z.number().int().min(1).max(28).optional(),
    lateFine: z
      .object({
        type: z.enum(LATE_FINE_TYPES),
        amount: z.number().int().min(0),
      })
      .strict()
      .optional(),
    officialCheckIn: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:MM').optional(),
    graceMinutes: z.number().int().min(0).max(120).optional(),
    offDays: z.array(z.string().trim()).optional(),
    rollNoPrefix: z.string().trim().min(1).max(20).optional(),
    nextRollNo: z.number().int().min(1).optional(),
    absentCutoff: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:MM').optional(),
  })
  .strict();

module.exports = {
  createCourseSchema,
  updateCourseSchema,
  createBatchSchema,
  updateBatchSchema,
  enrollStudentSchema,
  updateSettingsSchema,
};
