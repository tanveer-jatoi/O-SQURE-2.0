const mongoose = require('mongoose');
const { PAYMENT_METHODS } = require('../config/constants');

const salaryPaymentSchema = new mongoose.Schema(
  {
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      required: true,
    },
    month: {
      type: String, // YYYY-MM
      required: true,
    },
    workingDays: {
      type: Number,
      required: true,
      min: 0,
    },
    lateDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    absentDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    deductedDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    gross: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'gross must be a whole PKR integer.',
      },
    },
    deduction: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'deduction must be a whole PKR integer.',
      },
    },
    net: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'net must be a whole PKR integer.',
      },
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'cash',
    },
  },
  {
    timestamps: true,
    collection: 'salaryPayments',
  }
);

salaryPaymentSchema.index({ teacherId: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('SalaryPayment', salaryPaymentSchema);
