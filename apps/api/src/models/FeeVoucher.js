const mongoose = require('mongoose');
const { VOUCHER_STATUSES } = require('../config/constants');

const voucherLineSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ['monthly', 'registration', 'previous_dues'],
      default: 'monthly',
    },
    label: {
      type: String,
      trim: true,
      default: '',
    },
    enrollmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enrollment',
      required: false,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: false,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Line amount must be a whole PKR integer.',
      },
    },
  },
  { _id: false }
);

const feeVoucherSchema = new mongoose.Schema(
  {
    voucherNo: {
      type: String,
      required: true,
      trim: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    month: {
      type: String, // YYYY-MM
      required: true,
    },
    lines: {
      type: [voucherLineSchema],
      default: [],
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discount must be a whole PKR integer.',
      },
    },
    fine: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'fine must be a whole PKR integer.',
      },
    },
    total: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'total must be a whole PKR integer.',
      },
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'paidAmount must be a whole PKR integer.',
      },
    },
    dueDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: VOUCHER_STATUSES,
      default: 'unpaid',
    },
    cancelledReason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'feeVouchers',
  }
);

feeVoucherSchema.index({ voucherNo: 1 }, { unique: true });
feeVoucherSchema.index({ studentId: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('FeeVoucher', feeVoucherSchema);
