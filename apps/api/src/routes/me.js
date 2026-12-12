const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { paymentSubmitLimiter } = require('../middleware/rateLimit');
const AppError = require('../utils/appError');
const { PAYMENT_METHODS, TICKET_TYPES } = require('../config/constants');
const { getKarachiDateString, getKarachiTimeString } = require('../utils/dates');
const { serializeUser } = require('../services/auth');
const { streamVoucherPdf, streamReceiptPdf } = require('../services/pdf');
const { countWorkingDaysInMonth, computeSalaryBreakdown } = require('../services/salary');
const {
  Student,
  Teacher,
  Batch,
  Enrollment,
  Attendance,
  FeeVoucher,
  Payment,
  Receipt,
  Announcement,
  Mark,
  SalaryPayment,
  Setting,
  Ticket,
} = require('../models');

const router = express.Router();

const monthQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
  })
  .strict();

const submitPaymentSchema = z
  .object({
    voucherId: z.string().trim().min(1, 'voucherId is required'),
    amount: z.number().int().min(1, 'Amount must be at least 1 PKR'),
    method: z.enum(PAYMENT_METHODS),
    transactionId: z.string().trim().max(100).optional(),
  })
  .strict();

const listTicketsQuerySchema = z
  .object({
    type: z.enum(TICKET_TYPES).optional(),
  })
  .strict();

const createTicketSchema = z
  .object({
    type: z.enum(TICKET_TYPES),
    subject: z.string().trim().min(1, 'Subject is required').max(100),
    message: z.string().trim().min(1, 'Message is required').max(1000),
    category: z.string().trim().max(50).optional(),
    rating: z.number().int().min(1).max(5).optional(),
  })
  .strict()
  .refine((data) => data.rating === undefined || data.type === 'feedback', {
    message: 'Rating is only allowed for feedback tickets',
    path: ['rating'],
  });

const ticketReplySchema = z
  .object({
    message: z.string().trim().min(1, 'Reply message is required').max(1000),
  })
  .strict();

async function getStudentForUser(user) {
  let student = await Student.findOne({ userId: user._id }).lean();
  if (!student && user.loginId) {
    student = await Student.findOne({ rollNo: user.loginId })
      .collation({ locale: 'en', strength: 2 })
      .lean();
  }
  return student;
}

async function getTeacherForUser(user) {
  return Teacher.findOne({ userId: user._id }).lean();
}

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const user = serializeUser(req.user);
    if (req.user.role === 'student') {
      const student = await getStudentForUser(req.user);
      if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

      const enrollments = await Enrollment.find({ studentId: student._id, status: 'active' })
        .populate({ path: 'batchId', select: 'name courseId', populate: { path: 'courseId', select: 'name' } })
        .lean();

      return res.status(200).json({
        user,
        profile: {
          id: student._id,
          rollNo: student.rollNo,
          fullName: student.fullName,
          parentName: student.parentName,
          phone: student.phone,
          status: student.status,
          batches: enrollments.map((e) => ({
            id: e.batchId?._id,
            name: e.batchId?.name || '',
            courseName: e.batchId?.courseId?.name || '',
          })),
        },
      });
    }

    if (req.user.role === 'teacher') {
      const teacher = await getTeacherForUser(req.user);
      if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));
      return res.status(200).json({
        user,
        profile: {
          id: teacher._id,
          employeeId: teacher.employeeId,
          fullName: teacher.fullName,
          email: req.user.email,
          phone: teacher.phone,
          address: teacher.address || '',
          status: teacher.status,
        },
      });
    }

    return res.status(200).json({ user, profile: null });
  } catch (err) {
    return next(err);
  }
});

router.get('/home', requireRole('student', 'teacher'), async (req, res, next) => {
  try {
    const todayStr = getKarachiDateString();

    if (req.user.role === 'student') {
      const student = await getStudentForUser(req.user);
      if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

      const [enrollments, todayAttendance, openVouchers, latestNotice] = await Promise.all([
        Enrollment.find({ studentId: student._id, status: 'active' })
          .populate('batchId', 'name')
          .lean(),
        Attendance.findOne({ personType: 'student', personId: student._id, date: todayStr }).lean(),
        FeeVoucher.find({
          studentId: student._id,
          status: mongoose.trusted({ $in: ['unpaid', 'partial'] }),
        })
          .select('total paidAmount')
          .lean(),
        Announcement.findOne({
          status: 'published',
          audience: mongoose.trusted({ $in: ['all', 'students'] }),
        })
          .sort({ createdAt: -1 })
          .select('createdAt')
          .lean(),
      ]);

      const totalFeeDue = openVouchers.reduce(
        (sum, v) => sum + Math.max(0, (v.total || 0) - (v.paidAmount || 0)),
        0
      );

      return res.status(200).json({
        role: 'student',
        name: student.fullName,
        rollNo: student.rollNo,
        batch: enrollments[0]?.batchId?.name || null,
        todayAttendanceStatus: todayAttendance?.status || 'not_marked',
        totalFeeDue,
        latestAnnouncementDate: latestNotice?.createdAt || null,
      });
    }

    const teacher = await getTeacherForUser(req.user);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const [todayAttendance, batchCount] = await Promise.all([
      Attendance.findOne({ personType: 'teacher', personId: teacher._id, date: todayStr }).lean(),
      Batch.countDocuments({ teacherId: teacher._id, status: 'active' }),
    ]);

    return res.status(200).json({
      role: 'teacher',
      name: teacher.fullName,
      employeeId: teacher.employeeId,
      todayCheckInTime: todayAttendance?.checkInAt
        ? getKarachiTimeString(new Date(todayAttendance.checkInAt))
        : null,
      todayAttendanceStatus: todayAttendance?.status || 'not_marked',
      batchCount,
    });
  } catch (err) {
    return next(err);
  }
});

router.get(
  '/attendance',
  requireRole('student', 'teacher'),
  validate(monthQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const month = req.query.month || getKarachiDateString().slice(0, 7);
      const person =
        req.user.role === 'student'
          ? await getStudentForUser(req.user)
          : await getTeacherForUser(req.user);
      if (!person) return next(new AppError('Profile not found', 404, 'NOT_FOUND'));

      const records = await Attendance.find({
        personType: req.user.role,
        personId: person._id,
        date: new RegExp(`^${month}-`),
      })
        .sort({ date: 1 })
        .lean();

      const presentOnly = records.filter((r) => r.status === 'present').length;
      const late = records.filter((r) => r.status === 'late').length;
      const absent = records.filter((r) => r.status === 'absent').length;
      const leave = records.filter((r) => r.status === 'leave').length;
      const present = presentOnly + late;
      const total = present + absent;

      return res.status(200).json({
        month,
        records,
        summary: {
          present,
          late,
          absent,
          leave,
          percentage: total > 0 ? Math.round((present / total) * 100) : 0,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/announcements', requireRole('student', 'teacher'), async (req, res, next) => {
  try {
    const roleAudience = req.user.role === 'student' ? 'students' : 'teachers';
    let myBatchIds = [];
    if (req.user.role === 'student') {
      const student = await getStudentForUser(req.user);
      if (student) {
        const enrs = await Enrollment.find({ studentId: student._id, status: 'active' })
          .select('batchId')
          .lean();
        myBatchIds = enrs.map((e) => e.batchId);
      }
    } else {
      const teacher = await getTeacherForUser(req.user);
      if (teacher) {
        const batches = await Batch.find({ teacherId: teacher._id, status: 'active' })
          .select('_id')
          .lean();
        myBatchIds = batches.map((b) => b._id);
      }
    }

    const orClauses = [{ audience: 'all' }, { audience: roleAudience }];
    if (myBatchIds.length > 0) {
      orClauses.push({
        audience: 'batches',
        batchIds: mongoose.trusted({ $in: myBatchIds }),
      });
    }

    const items = await Announcement.find({ status: 'published' })
      .or(orClauses)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

// Student-only endpoints
router.get('/vouchers', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const vouchers = await FeeVoucher.find({ studentId: student._id })
      .populate('lines.batchId', 'name')
      .sort({ month: -1, createdAt: -1 })
      .lean();

    const voucherIds = vouchers.map((v) => v._id);
    const payments = voucherIds.length
      ? await Payment.find({
        studentId: student._id,
        voucherId: mongoose.trusted({ $in: voucherIds }),
      })
        .sort({ createdAt: -1 })
        .lean()
      : [];

    const items = vouchers.map((v) => ({
      ...v,
      payments: payments.filter((p) => p.voucherId.toString() === v._id.toString()),
    }));

    // TEMPORARY: remove after the paid voucher problem is solved
    console.log(
      'MY VOUCHERS:',
      student.rollNo,
      items.map(
        (v) =>
          `${v.month} | ${v.status} | total ${v.total} | paid ${v.paidAmount} | payments: ${v.payments
            .map((p) => p.status)
            .join(',')}`
      )
    );

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.get('/vouchers/:id/pdf', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const voucher = await FeeVoucher.findOne({ _id: req.params.id, studentId: student._id })
      .populate('lines.batchId', 'name')
      .lean();
    if (!voucher) {
      return next(new AppError('Fee voucher not found', 404, 'VOUCHER_NOT_FOUND'));
    }

    return streamVoucherPdf({ voucher, student, res });
  } catch (err) {
    return next(err);
  }
});

router.get('/receipts', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const myVouchers = await FeeVoucher.find({ studentId: student._id }).select('_id').lean();
    const voucherIds = myVouchers.map((v) => v._id);

    const items = voucherIds.length
      ? await Receipt.find({ voucherId: mongoose.trusted({ $in: voucherIds }) })
        .populate('voucherId', 'voucherNo month')
        .populate('paymentId', 'method transactionId')
        .sort({ issuedAt: -1 })
        .lean()
      : [];

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.get('/receipts/:id/pdf', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const receipt = await Receipt.findById(req.params.id).populate('paymentId').lean();
    if (!receipt) {
      return next(new AppError('Receipt not found', 404, 'RECEIPT_NOT_FOUND'));
    }

    const voucher = await FeeVoucher.findOne({
      _id: receipt.voucherId,
      studentId: student._id,
    }).lean();
    if (!voucher) {
      return next(new AppError('Receipt not found', 404, 'RECEIPT_NOT_FOUND'));
    }

    return streamReceiptPdf({
      receipt,
      payment: receipt.paymentId,
      voucher,
      student,
      res,
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/payments',
  requireRole('student'),
  paymentSubmitLimiter,
  validate(submitPaymentSchema),
  async (req, res, next) => {
    try {
      const student = await getStudentForUser(req.user);
      if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

      const { voucherId, amount, method, transactionId } = req.body;
      const voucher = await FeeVoucher.findOne({ _id: voucherId, studentId: student._id }).lean();
      if (!voucher) {
        return next(new AppError('Fee voucher not found', 404, 'VOUCHER_NOT_FOUND'));
      }
      if (voucher.status === 'paid' || voucher.status === 'cancelled') {
        return next(new AppError(`Voucher is already ${voucher.status}`, 400, 'VOUCHER_NOT_PAYABLE'));
      }

      const balance = Math.max(0, (voucher.total || 0) - (voucher.paidAmount || 0));
      if (amount > balance) {
        return next(
          new AppError(
            `Payment amount exceeds remaining balance (${balance} PKR)`,
            400,
            'PAYMENT_EXCEEDS_BALANCE'
          )
        );
      }

      if (method !== 'cash' && !transactionId) {
        return next(
          new AppError('Transaction ID is required for Bank/JazzCash/Easypaisa', 400, 'TRANSACTION_ID_REQUIRED')
        );
      }

      if (transactionId) {
        const dup = await Payment.findOne({ transactionId }).select('_id').lean();
        if (dup) {
          return next(new AppError('Duplicate transaction ID', 409, 'DUPLICATE_TRANSACTION_ID'));
        }
      }

      const payment = await Payment.create({
        voucherId: voucher._id,
        studentId: student._id,
        amount,
        method,
        transactionId: transactionId || undefined,
        status: 'pending',
      });

      return res.status(201).json({ payment });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/marks', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const marks = await Mark.find({ studentId: student._id })
      .populate('batchId', 'name')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const items = marks.map((m) => ({
      _id: m._id,
      title: m.title,
      obtainedMarks: m.obtainedMarks,
      totalMarks: m.totalMarks,
      percentage: m.totalMarks > 0 ? Math.round((m.obtainedMarks / m.totalMarks) * 100) : 0,
      date: m.date,
      batch: m.batchId ? { _id: m.batchId._id, name: m.batchId.name } : null,
    }));

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.get('/tickets', requireRole('student'), validate(listTicketsQuerySchema, 'query'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const filter = { studentId: student._id };
    if (req.query.type) {
      filter.type = req.query.type;
    }

    const items = await Ticket.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.post('/tickets', requireRole('student'), validate(createTicketSchema), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const todayStr = getKarachiDateString();
    const startOfDay = new Date(`${todayStr}T00:00:00+05:00`);
    const todayCount = await Ticket.countDocuments({
      studentId: student._id,
      createdAt: mongoose.trusted({ $gte: startOfDay }),
    });
    if (todayCount >= 5) {
      return next(
        new AppError('Daily limit reached (5 tickets per day). Please try again tomorrow.', 429, 'RATE_LIMITED')
      );
    }

    const ticket = await Ticket.create({
      type: req.body.type,
      studentId: student._id,
      subject: req.body.subject,
      message: req.body.message,
      category: req.body.category || 'general',
      rating: req.body.type === 'feedback' ? (req.body.rating ?? null) : null,
      status: 'open',
      studentUnread: false,
    });

    return res.status(201).json({ ticket });
  } catch (err) {
    return next(err);
  }
});

router.get('/tickets/:id', requireRole('student'), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const ticket = await Ticket.findOne({ _id: req.params.id, studentId: student._id });
    if (!ticket) {
      return next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
    }

    if (ticket.studentUnread) {
      ticket.studentUnread = false;
      await ticket.save();
    }

    return res.status(200).json({ ticket });
  } catch (err) {
    return next(err);
  }
});

router.post('/tickets/:id/replies', requireRole('student'), validate(ticketReplySchema), async (req, res, next) => {
  try {
    const student = await getStudentForUser(req.user);
    if (!student) return next(new AppError('Student profile not found', 404, 'NOT_FOUND'));

    const ticket = await Ticket.findOne({ _id: req.params.id, studentId: student._id });
    if (!ticket) {
      return next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
    }

    if (ticket.status === 'closed') {
      return next(new AppError('Cannot reply to a closed ticket', 400, 'TICKET_CLOSED'));
    }

    ticket.replies.push({
      byUserId: req.user._id,
      role: req.user.role,
      message: req.body.message,
      at: new Date(),
    });
    await ticket.save();

    return res.status(201).json({ ticket });
  } catch (err) {
    return next(err);
  }
});

// Teacher-only salary endpoint
router.get(
  '/salary',
  requireRole('teacher'),
  validate(monthQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const teacher = await getTeacherForUser(req.user);
      if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

      const month = req.query.month || getKarachiDateString().slice(0, 7);
      const settings = await Setting.findOneAndUpdate(
        { key: 'default' },
        { $setOnInsert: { key: 'default' } },
        { upsert: true, new: true }
      ).lean();

      const workingDays = countWorkingDaysInMonth(month, settings.offDays || ['Sun']);
      const records = await Attendance.find({
        personType: 'teacher',
        personId: teacher._id,
        date: new RegExp(`^${month}-`),
      }).lean();

      const lateDays = records.filter((r) => r.status === 'late').length;
      const absentDays = records.filter((r) => r.status === 'absent').length;
      const calc = computeSalaryBreakdown({
        monthlySalary: teacher.monthlySalary,
        workingDays,
        lateDays,
        absentDays,
      });

      const paid = await SalaryPayment.findOne({ teacherId: teacher._id, month }).lean();

      return res.status(200).json({
        month,
        ...calc,
        isPaid: Boolean(paid),
        paidAt: paid?.paidAt || null,
        method: paid?.method || null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;