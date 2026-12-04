const mongoose = require('mongoose');

const receiptSchema = new mongoose.Schema(
  {
    receiptNo: {
      type: String,
      required: true,
      trim: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
    },
    voucherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FeeVoucher',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'amount must be a whole PKR integer.',
      },
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'receipts',
  }
);

receiptSchema.index({ receiptNo: 1 }, { unique: true });
receiptSchema.index({ paymentId: 1 }, { unique: true });

module.exports = mongoose.model('Receipt', receiptSchema);
