const { z } = require('zod');
const { ATTENDANCE_PERSON_TYPES, ATTENDANCE_STATUSES } = require('../config/constants');

const scanAttendanceSchema = z
  .object({
    code: z.string().trim().min(1, 'Scan code is required'),
  })
  .strict();

const listAttendanceQuerySchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
      .optional(),
    type: z.enum(ATTENDANCE_PERSON_TYPES).default('student'),
  })
  .strict();

const weekAttendanceQuerySchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
      .optional(),
    type: z.enum(ATTENDANCE_PERSON_TYPES).default('student'),
  })
  .strict();

const correctAttendanceSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUSES),
    correctionReason: z.string().trim().min(3, 'Correction reason is required (min 3 characters)'),
  })
  .strict();

const manualAttendanceSchema = z
  .object({
    personType: z.enum(ATTENDANCE_PERSON_TYPES),
    personId: z.string().trim().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
    status: z.enum(ATTENDANCE_STATUSES),
    correctionReason: z.string().trim().min(3, 'Reason is required (min 3 characters)'),
  })
  .strict();

module.exports = {
  scanAttendanceSchema,
  listAttendanceQuerySchema,
  weekAttendanceQuerySchema,
  correctAttendanceSchema,
  manualAttendanceSchema,
};
