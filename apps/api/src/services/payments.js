const mongoose = require('mongoose');
const AppError = require('../utils/appError');
const { getKarachiDateString } = require('../utils/dates');
const { getNextSequence, formatReceiptNo } = require('./counters');
const { FeeVoucher, Payment, Receipt } = require('../models');

async function settleVoucherPayment({ voucherId, amount, payment, session }) {
  const voucher = await FeeVoucher.findById(voucherId).session(session);
  if (!voucher) {
    throw new AppError('Fee voucher not found', 404, 'VOUCHER_NOT_FOUND');
  }
  if (voucher.status === 'cancelled' || voucher.status === 'paid') {
    throw new AppError(`Voucher is already ${voucher.status}`, 400, 'VOUCHER_NOT_PAYABLE');
  }

  const remaining = voucher.total - voucher.paidAmount;
  if (amount > remaining) {
    throw new AppError(
      `Payment amount exceeds remaining balance (${remaining} PKR)`,
      400,
      'PAYMENT_EXCEEDS_BALANCE'
    );
  }

  voucher.paidAmount += amount;
  voucher.status = voucher.paidAmount >= voucher.total ? 'paid' : 'partial';
  await voucher.save({ session });

  const year = Number(getKarachiDateString().slice(0, 4));
  const seq = await getNextSequence(`receipt-${year}`, { session });
  const receiptNo = formatReceiptNo(year, seq);

  const [receipt] = await Receipt.create(
    [
      {
        receiptNo,
        paymentId: payment._id,
        voucherId: voucher._id,
        amount,
        issuedAt: new Date(),
      },
    ],
    { session }
  );

  return { voucher, receipt };
}

async function recordDirectPayment({ voucherId, amount, method, transactionId, reviewerId }) {
  if (method !== 'cash' && !transactionId) {
    throw new AppError(
      'Transaction ID is required for Bank, JazzCash, and Easypaisa payments',
      400,
      'TRANSACTION_ID_REQUIRED'
    );
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const voucher = await FeeVoucher.findById(voucherId).session(session);
      if (!voucher) {
        throw new AppError('Fee voucher not found', 404, 'VOUCHER_NOT_FOUND');
      }

      const [payment] = await Payment.create(
        [
          {
            voucherId: voucher._id,
            studentId: voucher.studentId,
            amount,
            method,
            transactionId: transactionId || undefined,
            status: 'approved',
            reviewedBy: reviewerId,
            reviewedAt: new Date(),
          },
        ],
        { session }
      );

      const settled = await settleVoucherPayment({
        voucherId: voucher._id,
        amount,
        payment,
        session,
      });

      result = {
        payment,
        receipt: settled.receipt,
        voucher: settled.voucher,
      };
    });
  } finally {
    await session.endSession();
  }

  return result;
}

async function approvePendingPayment({ paymentId, reviewerId }) {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findById(paymentId).session(session);
      if (!payment) {
        throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
      }
      if (payment.status !== 'pending') {
        throw new AppError(`Payment is already ${payment.status}`, 400, 'PAYMENT_NOT_PENDING');
      }

      payment.status = 'approved';
      payment.reviewedBy = reviewerId;
      payment.reviewedAt = new Date();
      await payment.save({ session });

      const settled = await settleVoucherPayment({
        voucherId: payment.voucherId,
        amount: payment.amount,
        payment,
        session,
      });

      result = {
        payment,
        receipt: settled.receipt,
        voucher: settled.voucher,
      };
    });
  } finally {
    await session.endSession();
  }

  return result;
}

async function rejectPendingPayment({ paymentId, reviewerId, rejectReason }) {
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
  }
  if (payment.status !== 'pending') {
    throw new AppError(`Payment is already ${payment.status}`, 400, 'PAYMENT_NOT_PENDING');
  }

  payment.status = 'rejected';
  payment.reviewedBy = reviewerId;
  payment.reviewedAt = new Date();
  payment.rejectReason = rejectReason;
  await payment.save();
  return payment;
}

module.exports = {
  recordDirectPayment,
  approvePendingPayment,
  rejectPendingPayment,
};
