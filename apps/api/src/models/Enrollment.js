const mongoose = require('mongoose');
const { ENROLLMENT_STATUSES } = require('../config/constants');

const enrollmentSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: true,
    },
    status: {
      type: String,
      enum: ENROLLMENT_STATUSES,
      default: 'active',
    },
    feeAmount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'feeAmount must be a whole PKR integer.',
      },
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
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'enrollments',
  }
);

enrollmentSchema.index(
  { studentId: 1, batchId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('Enrollment', enrollmentSchema);
