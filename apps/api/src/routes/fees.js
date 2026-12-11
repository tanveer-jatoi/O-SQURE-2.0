const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { FeeVoucher, Payment, Receipt, Student } = require('../models');
const { generateMonthlyVouchers } = require('../services/vouchers');
const {
  recordDirectPayment,
  approvePendingPayment,
  rejectPendingPayment,
} = require('../services/payments');
const { streamVoucherPdf, streamReceiptPdf } = require('../services/pdf');
const {
  listVouchersQuerySchema,
  generateVouchersSchema,
  recordPaymentSchema,
  listPaymentsQuerySchema,
  rejectPaymentSchema,
} = require('../validators/fees');

const router = express.Router();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(auth, requireRole('admin'), requirePermission('fees'));

router.get('/vouchers', validate(listVouchersQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, month, status, batchId, overdue, q } = req.query;
    const filter = {};
    if (month) filter.month = month;
    if (status) filter.status = status;
    if (batchId) filter['lines.batchId'] = batchId;

    const now = new Date();
    if (overdue === 'true') {
      filter.dueDate = mongoose.trusted({ $lt: now });
      filter.status = mongoose.trusted({ $in: ['unpaid', 'partial', 'overdue'] });
    }

    let studentIdsForSearch = null;
    if (q) {
      const regex = new RegExp(escapeRegex(q), 'i');
      const matchingStudents = await Student.find()
        .or([{ rollNo: regex }, { fullName: regex }])
        .select('_id')
        .lean();
      studentIdsForSearch = matchingStudents.map((s) => s._id);
    }

    const buildQuery = (baseQuery) => {
      if (!q) return baseQuery;
      const regex = new RegExp(escapeRegex(q), 'i');
      const orClauses = [{ voucherNo: regex }];
      if (studentIdsForSearch.length > 0) {
        orClauses.push({ studentId: mongoose.trusted({ $in: studentIdsForSearch }) });
      }
      return baseQuery.or(orClauses);
    };

    const skip = (page - 1) * limit;
    const sortOrder = overdue === 'true' ? { dueDate: 1 } : { createdAt: -1 };
    const [rawItems, total] = await Promise.all([
      buildQuery(FeeVoucher.find(filter))
        .populate('studentId', 'rollNo fullName phone parentName parentPhone')
        .sort(sortOrder)
        .skip(skip)
        .limit(limit)
        .lean(),
      buildQuery(FeeVoucher.countDocuments(filter)),
    ]);

    const items = rawItems.map((v) => {
      const balance = Math.max(0, (v.total || 0) - (v.paidAmount || 0));
      const daysOverdue =
        v.dueDate && v.dueDate < now && v.status !== 'paid' && v.status !== 'cancelled'
          ? Math.max(1, Math.floor((now.getTime() - new Date(v.dueDate).getTime()) / (24 * 60 * 60 * 1000)))
          : 0;
      return { ...v, balance, daysOverdue };
    });

    let totalOverdue = 0;
    if (overdue === 'true') {
      const allOverdue = await buildQuery(FeeVoucher.find(filter)).select('total paidAmount').lean();
      totalOverdue = allOverdue.reduce(
        (sum, v) => sum + Math.max(0, (v.total || 0) - (v.paidAmount || 0)),
        0
      );
    }

    return res.status(200).json({
      items,
      totalOverdue,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/vouchers/generate', validate(generateVouchersSchema), async (req, res, next) => {
  try {
    const summary = await generateMonthlyVouchers({ month: req.body.month });
    await req.audit({
      action: 'VOUCHERS_GENERATED',
      entityType: 'FeeVoucher',
      after: summary,
    });
    return res.status(200).json(summary);
  } catch (err) {
    return next(err);
  }
});

router.get('/vouchers/:id/pdf', async (req, res, next) => {
  try {
    const voucher = await FeeVoucher.findById(req.params.id)
      .populate('studentId', 'rollNo fullName parentName phone')
      .populate('lines.batchId', 'name')
      .lean();
    if (!voucher) {
      return next(new AppError('Fee voucher not found', 404, 'VOUCHER_NOT_FOUND'));
    }

    return streamVoucherPdf({ voucher, student: voucher.studentId, res });
  } catch (err) {
    return next(err);
  }
});

router.post('/payments', validate(recordPaymentSchema), async (req, res, next) => {
  try {
    const result = await recordDirectPayment({
      voucherId: req.body.voucherId,
      amount: req.body.amount,
      method: req.body.method,
      transactionId: req.body.transactionId,
      reviewerId: req.user._id,
    });

    await req.audit({
      action: 'PAYMENT_RECORDED',
      entityType: 'Payment',
      entityId: result.payment._id,
      after: {
        voucherNo: result.voucher.voucherNo,
        receiptNo: result.receipt.receiptNo,
        amount: result.payment.amount,
        method: result.payment.method,
      },
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

router.get('/payments', validate(listPaymentsQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Payment.find(filter)
        .populate('studentId', 'rollNo fullName')
        .populate('voucherId', 'voucherNo month total paidAmount status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter),
    ]);

    return res.status(200).json({
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/payments/:id/approve', async (req, res, next) => {
  try {
    const result = await approvePendingPayment({
      paymentId: req.params.id,
      reviewerId: req.user._id,
    });

    await req.audit({
      action: 'PAYMENT_APPROVED',
      entityType: 'Payment',
      entityId: result.payment._id,
      after: {
        receiptNo: result.receipt.receiptNo,
        voucherNo: result.voucher.voucherNo,
        amount: result.payment.amount,
      },
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/payments/:id/reject', validate(rejectPaymentSchema), async (req, res, next) => {
  try {
    const payment = await rejectPendingPayment({
      paymentId: req.params.id,
      reviewerId: req.user._id,
      rejectReason: req.body.rejectReason,
    });

    await req.audit({
      action: 'PAYMENT_REJECTED',
      entityType: 'Payment',
      entityId: payment._id,
      after: { rejectReason: payment.rejectReason },
    });

    return res.status(200).json({ payment });
  } catch (err) {
    return next(err);
  }
});

router.get('/receipts', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Receipt.find()
        .populate({
          path: 'voucherId',
          select: 'voucherNo month studentId',
          populate: { path: 'studentId', select: 'rollNo fullName' },
        })
        .populate('paymentId', 'method transactionId')
        .sort({ issuedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Receipt.countDocuments(),
    ]);

    return res.status(200).json({
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/receipts/:id/pdf', async (req, res, next) => {
  try {
    const receipt = await Receipt.findById(req.params.id).populate('paymentId').lean();
    if (!receipt) {
      return next(new AppError('Receipt not found', 404, 'RECEIPT_NOT_FOUND'));
    }

    const voucher = await FeeVoucher.findById(receipt.voucherId)
      .populate('studentId', 'rollNo fullName parentName')
      .lean();

    return streamReceiptPdf({
      receipt,
      payment: receipt.paymentId,
      voucher,
      student: voucher?.studentId || null,
      res,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
